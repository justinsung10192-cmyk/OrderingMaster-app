/**
 * 投票、請假（核准自動退單）、推薦店家與行事曆路由（API_SPEC.md §6.3 `/social`）。
 */
import { Hono } from 'hono';
import {
  createVoteSchema,
  createLeaveSchema,
  reviewLeaveSchema,
  createRecommendationSchema,
  createCalendarEventSchema,
  updateCalendarEventSchema,
} from '@ordering-master/shared/schemas/social';
import { canSubmitLeave, getIsoWeekLabel } from '@ordering-master/shared/domain/datetime';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const socialRoutes = new Hono<AppEnv>();

function tenant(c: any) {
  return { schoolId: c.get('auth').schoolId, classId: c.get('auth').classId };
}

// GET /social/votes：下週店家投票結果
socialRoutes.get('/social/votes', authMiddleware, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const week = c.req.query('week');
  let q = supabase
    .from('store_votes')
    .select('store_id, store:stores(id, store_name)')
    .eq('class_id', classId);
  if (week) q = q.eq('week_label', week);

  const { data, error } = await q;
  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { votes: data ?? [] });
});

// POST /social/votes：投下週店家（每人每週 3 票）
socialRoutes.post('/social/votes', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = createVoteSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { count } = await supabase
    .from('store_votes')
    .select('*', { count: 'exact', head: true })
    .eq('class_id', classId)
    .eq('user_id', auth.id)
    .eq('week_label', nextWeekLabel());
  if ((count ?? 0) >= 3) return fail(c, 409, 'VOTE_LIMIT', '本週投票已達上限');

  const { data, error } = await supabase
    .from('store_votes')
    .insert({ school_id: schoolId, class_id: classId, week_label: nextWeekLabel(), user_id: auth.id, store_id: parsed.data.storeId })
    .select()
    .single();

  if (error) return fail(c, 409, 'DUPLICATE_VOTE', error.message);
  return ok(c, data, 201);
});

// DELETE /social/votes/:storeId：取消投票
socialRoutes.delete('/social/votes/:storeId', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const { error } = await supabase
    .from('store_votes')
    .delete()
    .eq('class_id', classId)
    .eq('user_id', auth.id)
    .eq('store_id', c.req.param('storeId'))
    .eq('week_label', nextWeekLabel());

  if (error) return fail(c, 404, 'VOTE_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});

// GET /social/leaves：請假紀錄
socialRoutes.get('/social/leaves', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const q = supabase.from('leave_requests').select('*').eq('class_id', classId);
  if (auth.role === 'user') q.eq('user_id', auth.id);
  q.order('leave_date', { ascending: false });

  const { data, error } = await q;
  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { leaves: data ?? [] });
});

// POST /social/leaves：送出請假（09:00 UTC+8 前）
socialRoutes.post('/social/leaves', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = createLeaveSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  if (!canSubmitLeave(parsed.data.leaveDate)) {
    return fail(c, 409, 'LEAVE_CUTOFF_PASSED', '請假須於當天 09:00 前送出');
  }

  const { data, error } = await supabase
    .from('leave_requests')
    .insert({ school_id: schoolId, class_id: classId, user_id: auth.id, ...parsed.data })
    .select()
    .single();

  if (error) return fail(c, 400, 'CREATE_FAILED', error.message);
  return ok(c, data, 201);
});

// PATCH /social/leaves/:id：審核請假（核准自動退單）
socialRoutes.patch('/social/leaves/:id', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = reviewLeaveSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data: leave } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('id', c.req.param('id'))
    .eq('class_id', classId)
    .single();
  if (!leave) return fail(c, 404, 'LEAVE_NOT_FOUND', '請假申請不存在');

  const { data, error } = await supabase
    .from('leave_requests')
    .update({ status: parsed.data.status, reviewed_by: auth.id, reviewed_at: new Date().toISOString() })
    .eq('id', leave.id)
    .select()
    .single();
  if (error) return fail(c, 400, 'UPDATE_FAILED', error.message);

  // 核准：原子退掉該生當日所有未刪除訂單
  if (parsed.data.status === 'Approved') {
    const { data: sessions } = await supabase
      .from('sessions')
      .select('id')
      .eq('class_id', classId)
      .eq('order_date', leave.leave_date);
    const sessionIds = (sessions ?? []).map((s: any) => s.id);

    if (sessionIds.length > 0) {
      const { data: orders } = await supabase
        .from('orders')
        .select('id')
        .eq('class_id', classId)
        .eq('user_id', leave.user_id)
        .eq('is_deleted', false)
        .in('session_id', sessionIds);
      for (const order of orders ?? []) {
        await supabase.rpc('fn_refund_order_atomic', {
          p_school_id: schoolId,
          p_class_id: classId,
          p_order_id: order.id,
          p_actor_id: auth.id,
        });
      }
    }
  }

  return ok(c, data);
});

// GET /social/recommendations：推薦店家牆
socialRoutes.get('/social/recommendations', authMiddleware, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const { data, error } = await supabase
    .from('store_recommendations')
    .select('*')
    .eq('class_id', classId)
    .order('created_at', { ascending: false });

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { recommendations: data ?? [] });
});

// POST /social/recommendations：推薦店家
socialRoutes.post('/social/recommendations', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = createRecommendationSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('store_recommendations')
    .insert({ school_id: schoolId, class_id: classId, user_id: auth.id, ...parsed.data })
    .select()
    .single();

  if (error) return fail(c, 400, 'CREATE_FAILED', error.message);
  return ok(c, data, 201);
});

// DELETE /social/recommendations/:id：刪除推薦（本人或管理者）
socialRoutes.delete('/social/recommendations/:id', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const q = supabase.from('store_recommendations').delete().eq('id', c.req.param('id')).eq('class_id', classId);
  if (auth.role === 'user') q.eq('user_id', auth.id);

  const { error } = await q;
  if (error) return fail(c, 404, 'RECOMMENDATION_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});

// GET /social/calendar：班級行事曆
socialRoutes.get('/social/calendar', authMiddleware, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const month = c.req.query('month');
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return fail(c, 422, 'VALIDATION_ERROR', 'month 須為 YYYY-MM');

  const { data, error } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('class_id', classId)
    .gte('event_date', `${month}-01`)
    .lt('event_date', nextMonthStart(month))
    .order('event_date', { ascending: true });

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { events: data ?? [] });
});

// POST /social/calendar：新增行事曆事件
socialRoutes.post('/social/calendar', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = createCalendarEventSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('calendar_events')
    .insert({ school_id: schoolId, class_id: classId, created_by: auth.id, ...parsed.data })
    .select()
    .single();
  if (error) return fail(c, 400, 'CREATE_FAILED', error.message);

  await supabase.from('calendar_event_logs').insert({
    school_id: schoolId, class_id: classId, event_id: data.id, actor_id: auth.id, action: 'create', snapshot: data,
  });

  return ok(c, data, 201);
});

// PATCH /social/calendar/:id：更新行事曆事件
socialRoutes.patch('/social/calendar/:id', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = updateCalendarEventSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('calendar_events')
    .update(parsed.data)
    .eq('id', c.req.param('id'))
    .eq('class_id', classId)
    .select()
    .single();
  if (error) return fail(c, 404, 'EVENT_NOT_FOUND', error.message);

  await supabase.from('calendar_event_logs').insert({
    school_id: auth.schoolId, class_id: classId, event_id: data.id, actor_id: auth.id, action: 'update', snapshot: data,
  });

  return ok(c, data);
});

// DELETE /social/calendar/:id：刪除行事曆事件
socialRoutes.delete('/social/calendar/:id', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const { error } = await supabase
    .from('calendar_events')
    .delete()
    .eq('id', c.req.param('id'))
    .eq('class_id', classId);
  if (error) return fail(c, 404, 'EVENT_NOT_FOUND', error.message);

  await supabase.from('calendar_event_logs').insert({
    school_id: auth.schoolId, class_id: classId, event_id: c.req.param('id'), actor_id: auth.id, action: 'delete', snapshot: {},
  });

  return ok(c, { deleted: true });
});

// GET /social/calendar/logs：行事曆異動稽核
socialRoutes.get('/social/calendar/logs', authMiddleware, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const { data, error } = await supabase
    .from('calendar_event_logs')
    .select('*')
    .eq('class_id', classId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { logs: data ?? [] });
});

function nextWeekLabel(): string {
  return getIsoWeekLabel(new Date(Date.now() + 7 * 86400000));
}

function nextMonthStart(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y as number, (m as number) - 1 + 1, 1));
  return d.toISOString().slice(0, 10);
}
