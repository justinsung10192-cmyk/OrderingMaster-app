/**
 * 場次瀏覽與原子下單 / 改單 / 退單 / 管理者代訂路由（API_SPEC.md §4）。
 * 金融完整性：伺服器端以菜單 options_schema 重新計算 priceDelta / unitPrice / subtotal。
 */
import { Hono } from 'hono';
import {
  createOrderSchema,
  updateOrderSchema,
  adminUpsertOrderSchema,
} from '@ordering-master/shared/schemas/order';
import {
  calculateUnitPrice,
  validateRequiredGroups,
  type MenuOptionSpec,
  type SelectedOptionInput,
} from '@ordering-master/shared/domain/pricing';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { sendPush } from '../lib/push.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const ordersRoutes = new Hono<AppEnv>();

/** 以菜單 options_schema 為權威來源，解析並驗證選項，回傳完整訂單明細 */
async function enrichOrderItems(
  items: { menuItemId: string; qty: number; selectedOptions: SelectedOptionInput[] }[],
): Promise<Record<string, unknown>[]> {
  if (items.length === 0) throw new Error('至少需點選 1 個品項');

  const ids = [...new Set(items.map((i) => i.menuItemId))];
  const { data: menuItems, error } = await supabase.from('menu_items').select('*').in('id', ids);
  if (error) throw new Error('MENU_QUERY_FAILED');

  const menuMap = new Map((menuItems ?? []).map((m: any) => [m.id, m]));

  return items.map((item) => {
    const menu = menuMap.get(item.menuItemId);
    if (!menu || !menu.is_active) throw new Error('MENU_ITEM_NOT_FOUND');

    const optionsSchema: MenuOptionSpec[] = menu.options_schema ?? [];
    const selectedOptions: SelectedOptionInput[] = item.selectedOptions.map((sel) => {
      const opt = optionsSchema.find((o) => o.name === sel.name && o.group === sel.group);
      if (!opt) throw new Error('INVALID_OPTION');
      return { name: opt.name, priceDelta: opt.priceDelta, group: opt.group };
    });

    const validation = validateRequiredGroups(optionsSchema, selectedOptions);
    if (!validation.valid) throw new Error('REQUIRED_GROUP_MISSING');

    const unitPrice = calculateUnitPrice(menu.base_price, selectedOptions);
    return {
      menuItemId: item.menuItemId,
      itemName: menu.item_name,
      qty: item.qty,
      unitPrice,
      selectedOptions,
      subtotal: unitPrice * item.qty,
    };
  });
}

// GET /sessions/bootstrap：一次取得訂餐上下文
ordersRoutes.get('/sessions/bootstrap', authMiddleware, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號無訂餐上下文');

  const week = c.req.query('week');

  const [classRow, holidays, duty, sessions] = await Promise.all([
    supabase.from('classes').select('class_name, pure_balance_mode').eq('id', auth.classId).single(),
    supabase.from('holidays').select('holiday_date').eq('class_id', auth.classId),
    supabase.from('duty_assignments').select('student_nos').eq('class_id', auth.classId).eq('duty_date', new Date().toISOString().slice(0, 10)).maybeSingle(),
    (() => {
      let q = supabase
        .from('sessions')
        .select('id, order_date, week_label, cutoff_time, is_open, is_treat, treat_cap, treat_used, store:stores(id, store_name, is_internal_merged)')
        .eq('class_id', auth.classId);
      if (week) q = q.eq('week_label', week);
      return q.order('order_date', { ascending: true });
    })(),
  ]);

  const sessionIds = (sessions.data ?? []).map((s: any) => s.id);
  const [menuItems, myOrders] = await Promise.all([
    sessionIds.length
      ? supabase
          .from('menu_items')
          .select('id, store_id, item_name, base_price, is_vegetarian, options_schema, sort_order')
          .eq('class_id', auth.classId)
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
      : Promise.resolve({ data: [] }),
    sessionIds.length
      ? supabase
          .from('orders')
          .select('*')
          .eq('class_id', auth.classId)
          .eq('user_id', auth.id)
          .eq('is_deleted', false)
          .in('session_id', sessionIds)
      : Promise.resolve({ data: [] }),
  ]);

  const myOrderBySession = new Map((myOrders.data ?? []).map((o: any) => [o.session_id, o]));

  const result = (sessions.data ?? []).map((s: any) => ({
    ...s,
    treatRemaining: Math.max(0, s.treat_cap - s.treat_used),
    menuItems: (menuItems.data ?? []).filter((m: any) => m.store_id === s.store.id),
    myOrder: myOrderBySession.get(s.id) ?? null,
  }));

  return ok(c, {
    user: {
      id: auth.id,
      studentNo: auth.studentNo,
      studentName: auth.studentName,
      role: auth.role,
      walletBalance: auth.walletBalance,
    },
    classConfig: {
      className: classRow.data?.class_name ?? '',
      pureBalanceMode: classRow.data?.pure_balance_mode ?? false,
    },
    holidays: (holidays.data ?? []).map((h: any) => h.holiday_date),
    dutyToday: duty.data?.student_nos ?? [],
    sessions: result,
  });
});

// POST /orders：新增個人訂單
ordersRoutes.post('/orders', authMiddleware, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號無法下單');

  const body = await c.req.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { sessionId, items, note, useWallet } = parsed.data;

  let enriched: Record<string, unknown>[];
  try {
    enriched = await enrichOrderItems(items);
  } catch (e) {
    return fail(c, 422, 'ORDER_ITEMS_INVALID', (e as Error).message);
  }

  const { data, error } = await supabase.rpc('fn_place_order_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_session_id: sessionId,
    p_user_id: auth.id,
    p_items: enriched,
    p_note: note,
    p_use_wallet: useWallet,
  });

  if (error) return fail(c, 409, mapRpcError(error.message), error.message);
  return ok(c, data, 201);
});

// PUT /orders/:orderId：截止前修改訂單
ordersRoutes.put('/orders/:orderId', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const orderId = c.req.param('orderId');

  const body = await c.req.json().catch(() => null);
  const parsed = updateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const { data: existing } = await supabase
    .from('orders')
    .select('session_id')
    .eq('id', orderId)
    .eq('user_id', auth.id)
    .maybeSingle();
  if (!existing) return fail(c, 404, 'ORDER_NOT_FOUND', '訂單不存在');

  let enriched: Record<string, unknown>[] | undefined;
  if (parsed.data.items) {
    try {
      enriched = await enrichOrderItems(parsed.data.items);
    } catch (e) {
      return fail(c, 422, 'ORDER_ITEMS_INVALID', (e as Error).message);
    }
  }

  const { data, error } = await supabase.rpc('fn_place_order_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_session_id: existing.session_id,
    p_user_id: auth.id,
    p_items: enriched ?? [],
    p_note: parsed.data.note ?? '',
    p_use_wallet: parsed.data.useWallet ?? true,
    p_order_id: orderId,
  });

  if (error) return fail(c, 409, mapRpcError(error.message), error.message);
  return ok(c, data);
});

// DELETE /orders/:orderId：截止前取消訂單
ordersRoutes.delete('/orders/:orderId', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const orderId = c.req.param('orderId');

  const { data, error } = await supabase.rpc('fn_refund_order_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_order_id: orderId,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 409, mapRpcError(error.message), error.message);
  return ok(c, data);
});

// POST /orders/admin-upsert：管理者代訂 / 改單（截止後）
ordersRoutes.post('/orders/admin-upsert', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = adminUpsertOrderSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { sessionId, studentNo, items, note, useWallet } = parsed.data;

  const { data: student } = await supabase
    .from('users')
    .select('id')
    .eq('class_id', auth.classId)
    .eq('student_no', studentNo)
    .maybeSingle();
  if (!student) return fail(c, 404, 'STUDENT_NOT_FOUND', '學生不存在');

  let enriched: Record<string, unknown>[];
  try {
    enriched = await enrichOrderItems(items);
  } catch (e) {
    return fail(c, 422, 'ORDER_ITEMS_INVALID', (e as Error).message);
  }

  const { data, error } = await supabase.rpc('fn_place_order_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_session_id: sessionId,
    p_user_id: student.id,
    p_items: enriched,
    p_note: note,
    p_use_wallet: useWallet,
  });

  if (error) return fail(c, 409, mapRpcError(error.message), error.message);
  return ok(c, data, 201);
});

// DELETE /orders/admin/:orderId：管理者強制取消並退費
ordersRoutes.delete('/orders/admin/:orderId', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  const orderId = c.req.param('orderId');

  const { data, error } = await supabase.rpc('fn_refund_order_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_order_id: orderId,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 409, mapRpcError(error.message), error.message);
  return ok(c, data);
});

// POST /orders/:orderId/pickup：標記已取餐並推播
ordersRoutes.post('/orders/:orderId/pickup', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  const orderId = c.req.param('orderId');

  const { data: order } = await supabase
    .from('orders')
    .select('user_id, session_id')
    .eq('id', orderId)
    .eq('class_id', auth.classId)
    .maybeSingle();
  if (!order) return fail(c, 404, 'ORDER_NOT_FOUND', '訂單不存在');

  const { error } = await supabase
    .from('orders')
    .update({ is_picked_up: true, picked_up_at: new Date().toISOString() })
    .eq('id', orderId);
  if (error) return fail(c, 400, 'UPDATE_FAILED', error.message);

  const { data: tokens } = await supabase
    .from('push_tokens')
    .select('expo_push_token')
    .eq('user_id', order.user_id);
  if (tokens && tokens.length > 0) {
    await sendPush(
      tokens.map((t: any) => ({ to: t.expo_push_token, title: '取餐通知', body: '您的餐點已可取用' })),
    );
  }

  return ok(c, { pickedUp: true });
});

function mapRpcError(msg: string): string {
  const map: Record<string, string> = {
    SESSION_NOT_OPEN: 'SESSION_NOT_OPEN',
    SESSION_CUTOFF_PASSED: 'SESSION_CUTOFF_PASSED',
    INSUFFICIENT_BALANCE: 'INSUFFICIENT_BALANCE',
    ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
    ORDER_ALREADY_DELETED: 'ORDER_ALREADY_DELETED',
    ORDER_ALREADY_PAID: 'ORDER_ALREADY_PAID',
  };
  return map[msg] ?? 'ORDER_OPERATION_FAILED';
}
