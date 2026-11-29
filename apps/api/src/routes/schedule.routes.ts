/**
 * 週排程、儀表板、放假日、固定店家與值日生路由（API_SPEC.md §6.1）。
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { getIsoWeekLabel, parseUtc8Date } from '@ordering-master/shared/domain/datetime';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { sendPushToClass } from '../lib/push.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const scheduleRoutes = new Hono<AppEnv>();
scheduleRoutes.use('*', authMiddleware, requireClassAdmin);

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

const createSessionSchema = z.object({
  orderDate: z.string().regex(dateRe, '日期須為 YYYY-MM-DD'),
  storeId: z.string().uuid(),
  cutoffTime: z.string().datetime({ offset: true }),
  isTreat: z.boolean().default(false),
  treatCap: z.number().int().min(0).default(0),
  isOpen: z.boolean().default(false),
});

const updateSessionSchema = z.object({
  cutoffTime: z.string().datetime({ offset: true }).optional(),
  isTreat: z.boolean().optional(),
  treatCap: z.number().int().min(0).optional(),
  isOpen: z.boolean().optional(),
  storeId: z.string().uuid().optional(),
});

function tenant(c: any) {
  return { schoolId: c.get('auth').schoolId, classId: c.get('auth').classId };
}

// GET /admin/dashboard：當日總覽
scheduleRoutes.get('/admin/dashboard', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const date = c.req.query('date') ?? new Date().toISOString().slice(0, 10);
  const dayStart = `${date}T00:00:00.000Z`;
  const dayEnd = `${date}T23:59:59.999Z`;

  const [orders, duty] = await Promise.all([
    supabase
      .from('orders')
      .select('id, user_id, student_no:users(student_no, student_name), total_amount, treat_discount, wallet_paid, cash_paid, payment_status, is_picked_up')
      .eq('class_id', classId)
      .eq('is_deleted', false)
      .gte('created_at', dayStart)
      .lte('created_at', dayEnd),
    supabase.from('duty_assignments').select('student_nos').eq('class_id', classId).eq('duty_date', date).maybeSingle(),
  ]);

  const list = orders.data ?? [];
  const totalAmount = list.reduce((s: number, o: any) => s + o.total_amount, 0);
  const unpaid = list.filter((o: any) => o.payment_status === 'UnpaidCash' || o.payment_status === 'PartiallyPaid');

  return ok(c, {
    date,
    orderCount: list.length,
    totalAmount,
    unpaidTotal: unpaid.reduce((s: number, o: any) => s + (o.total_amount - o.treat_discount - o.wallet_paid - o.cash_paid), 0),
    pickedUpCount: list.filter((o: any) => o.is_picked_up).length,
    notPickedUp: list.filter((o: any) => !o.is_picked_up),
    unpaidOrders: unpaid,
    dutyStudents: duty.data?.student_nos ?? [],
  });
});

// GET /admin/schedule：整週排程
scheduleRoutes.get('/admin/schedule', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const week = c.req.query('week');
  const q = supabase
    .from('sessions')
    .select('*, store:stores(id, store_name)')
    .eq('class_id', classId);
  if (week) q.eq('week_label', week);
  q.order('order_date', { ascending: true });

  const [sessions, holidays, recurring] = await Promise.all([
    q,
    supabase.from('holidays').select('*').eq('class_id', classId),
    supabase.from('recurring_schedules').select('*, store:stores(id, store_name)').eq('class_id', classId),
  ]);

  return ok(c, {
    sessions: sessions.data ?? [],
    holidays: holidays.data ?? [],
    recurring: recurring.data ?? [],
  });
});

// POST /admin/sessions：建立場次
scheduleRoutes.post('/admin/sessions', async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const weekLabel = getIsoWeekLabel(parseUtc8Date(parsed.data.orderDate));

  const { data, error } = await supabase
    .from('sessions')
    .insert({
      school_id: schoolId,
      class_id: classId,
      store_id: parsed.data.storeId,
      order_date: parsed.data.orderDate,
      week_label: weekLabel,
      cutoff_time: parsed.data.cutoffTime,
      is_treat: parsed.data.isTreat,
      treat_cap: parsed.data.treatCap,
      is_open: parsed.data.isOpen,
    })
    .select()
    .single();

  if (error) return fail(c, 400, 'CREATE_FAILED', error.message);
  return ok(c, data, 201);
});

// PATCH /admin/sessions/:id：更新場次
scheduleRoutes.patch('/admin/sessions/:id', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const sessionId = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = updateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.cutoffTime !== undefined) patch.cutoff_time = parsed.data.cutoffTime;
  if (parsed.data.isTreat !== undefined) patch.is_treat = parsed.data.isTreat;
  if (parsed.data.treatCap !== undefined) patch.treat_cap = parsed.data.treatCap;
  if (parsed.data.isOpen !== undefined) patch.is_open = parsed.data.isOpen;
  if (parsed.data.storeId !== undefined) patch.store_id = parsed.data.storeId;

  const { data, error } = await supabase
    .from('sessions')
    .update(patch)
    .eq('id', sessionId)
    .eq('class_id', classId)
    .select()
    .single();

  if (error) return fail(c, 404, 'SESSION_NOT_FOUND', error.message);
  return ok(c, data);
});

// DELETE /admin/sessions/:id：刪除場次並自動全額退款
scheduleRoutes.delete('/admin/sessions/:id', async (c) => {
  const auth = c.get('auth');
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const sessionId = c.req.param('id');
  const { data, error } = await supabase.rpc('fn_delete_session_and_refund_atomic', {
    p_school_id: schoolId,
    p_class_id: classId,
    p_session_id: sessionId,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 404, 'SESSION_NOT_FOUND', error.message);
  return ok(c, data);
});

// POST /admin/schedule/publish-week：一鍵公布整週並推播
scheduleRoutes.post('/admin/schedule/publish-week', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ weekLabel: z.string().min(1).max(10) }).safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', '缺少 weekLabel');

  const { error } = await supabase
    .from('sessions')
    .update({ is_open: true })
    .eq('class_id', classId)
    .eq('week_label', parsed.data.weekLabel);
  if (error) return fail(c, 400, 'PUBLISH_FAILED', error.message);

  await sendPushToClass(classId, '本週訂餐已公布', `週次 ${parsed.data.weekLabel} 開放訂餐`);
  return ok(c, { published: true });
});

// POST /admin/schedule/bulk-cutoff：統一設定整週截止時間
scheduleRoutes.post('/admin/schedule/bulk-cutoff', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ weekLabel: z.string().min(1).max(10), cutoffTime: z.string().regex(/^\d{2}:\d{2}$/) }).safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', '輸入格式錯誤');

  // 取得該週場次，逐筆依 order_date + HH:MM（UTC+8）計算截止時間
  const { data: sessions, error: fetchError } = await supabase
    .from('sessions')
    .select('id, order_date')
    .eq('class_id', classId)
    .eq('week_label', parsed.data.weekLabel);
  if (fetchError) return fail(c, 400, 'QUERY_FAILED', fetchError.message);

  const [hh, mm] = parsed.data.cutoffTime.split(':');
  for (const s of sessions ?? []) {
    const cutoff = new Date(`${s.order_date}T${hh}:${mm}:00+08:00`).toISOString();
    await supabase.from('sessions').update({ cutoff_time: cutoff }).eq('id', s.id);
  }

  return ok(c, { updated: (sessions ?? []).length });
});

const holidaySchema = z.object({ date: z.string().regex(dateRe), reason: z.string().max(80).default('') });

// POST /admin/holidays：新增放假日
scheduleRoutes.post('/admin/holidays', async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = holidaySchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('holidays')
    .insert({ school_id: schoolId, class_id: classId, holiday_date: parsed.data.date, reason: parsed.data.reason })
    .select()
    .single();

  if (error) return fail(c, 409, 'DUPLICATE_HOLIDAY', error.message);
  return ok(c, data, 201);
});

// DELETE /admin/holidays/:date：移除放假日
scheduleRoutes.delete('/admin/holidays/:date', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const { error } = await supabase.from('holidays').delete().eq('class_id', classId).eq('holiday_date', c.req.param('date'));
  if (error) return fail(c, 404, 'HOLIDAY_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});

const recurringSchema = z.object({ storeId: z.string().uuid(), cutoffHhmm: z.string().regex(/^\d{2}:\d{2}$/) });

// POST /admin/recurring：設定每日固定店家
scheduleRoutes.post('/admin/recurring', async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = recurringSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('recurring_schedules')
    .insert({ school_id: schoolId, class_id: classId, store_id: parsed.data.storeId, cutoff_hhmm: parsed.data.cutoffHhmm })
    .select()
    .single();

  if (error) return fail(c, 409, 'DUPLICATE_RECURRING', error.message);
  return ok(c, data, 201);
});

// DELETE /admin/recurring/:id：清除固定店家
scheduleRoutes.delete('/admin/recurring/:id', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const { error } = await supabase.from('recurring_schedules').delete().eq('id', c.req.param('id')).eq('class_id', classId);
  if (error) return fail(c, 404, 'RECURRING_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});

// PUT /admin/duty/:date：手動指定當日值日生
scheduleRoutes.put('/admin/duty/:date', async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ studentNos: z.array(z.string()).max(50) }).safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', '輸入格式錯誤');

  const { data, error } = await supabase
    .from('duty_assignments')
    .upsert(
      { school_id: schoolId, class_id: classId, duty_date: c.req.param('date'), student_nos: parsed.data.studentNos },
      { onConflict: 'class_id,duty_date' },
    )
    .select()
    .single();

  if (error) return fail(c, 400, 'UPSERT_FAILED', error.message);
  return ok(c, data);
});

// DELETE /admin/duty/:date：還原當日值日生（移除手動覆蓋）
scheduleRoutes.delete('/admin/duty/:date', async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const { error } = await supabase.from('duty_assignments').delete().eq('class_id', classId).eq('duty_date', c.req.param('date'));
  if (error) return fail(c, 404, 'DUTY_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});
