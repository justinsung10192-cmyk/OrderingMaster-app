/**
 * 錢包帳本、儲值、結清、部分繳費、手動調帳與同儕欠費路由（API_SPEC.md §5）。
 */
import { Hono } from 'hono';
import {
  topupSchema,
  settleCashSchema,
  partialPaySchema,
  manualAdjustSchema,
  createDebtSchema,
} from '@ordering-master/shared/schemas/wallet';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const walletRoutes = new Hono<AppEnv>();

// GET /wallet/ledger：個人錢包餘額、欠費與交易流水
walletRoutes.get('/wallet/ledger', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const limit = Math.min(100, Number(c.req.query('limit') ?? 30));
  const cursor = c.req.query('cursor');

  const [user, unpaidOrders, txQuery] = await Promise.all([
    supabase.from('users').select('wallet_balance').eq('id', auth.id).single(),
    supabase
      .from('orders')
      .select('id, session_id, total_amount, treat_discount, wallet_paid, cash_paid, payment_status, created_at')
      .eq('user_id', auth.id)
      .eq('is_deleted', false)
      .in('payment_status', ['UnpaidCash', 'PartiallyPaid'])
      .order('created_at', { ascending: true }),
    (() => {
      let q = supabase
        .from('transactions')
        .select('*')
        .eq('user_id', auth.id)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (cursor) q = q.lt('created_at', cursor);
      return q;
    })(),
  ]);

  const unpaid = unpaidOrders.data ?? [];
  const totalDebt = unpaid.reduce(
    (s: number, o: any) => s + (o.total_amount - o.treat_discount - o.wallet_paid - o.cash_paid),
    0,
  );

  return ok(c, {
    walletBalance: user.data?.wallet_balance ?? 0,
    unpaidOrders: unpaid,
    totalDebt,
    transactions: txQuery.data ?? [],
  });
});

// POST /wallet/topup：儲值（FIFO 自動抵欠）
walletRoutes.post('/wallet/topup', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = topupSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase.rpc('fn_topup_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_user_id: parsed.data.userId,
    p_amount: parsed.data.amount,
    p_memo: parsed.data.memo,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 400, 'TOPUP_FAILED', error.message);
  return ok(c, data);
});

// POST /wallet/settle-cash：現金結清指定訂單
walletRoutes.post('/wallet/settle-cash', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = settleCashSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase.rpc('fn_settle_cash_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_user_id: parsed.data.userId,
    p_order_ids: parsed.data.orderIds,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 400, 'SETTLE_FAILED', error.message);
  return ok(c, data);
});

// POST /wallet/partial-pay：部分現金繳費
walletRoutes.post('/wallet/partial-pay', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = partialPaySchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase.rpc('fn_partial_pay_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_order_id: parsed.data.orderId,
    p_amount: parsed.data.amount,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 400, 'PARTIAL_PAY_FAILED', error.message);
  return ok(c, data);
});

// POST /wallet/manual-adjust：手動調帳
walletRoutes.post('/wallet/manual-adjust', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = manualAdjustSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase.rpc('fn_manual_balance_atomic', {
    p_school_id: auth.schoolId,
    p_class_id: auth.classId,
    p_user_id: parsed.data.userId,
    p_delta: parsed.data.delta,
    p_reason: parsed.data.reason,
    p_actor_id: auth.id,
  });

  if (error) return fail(c, 400, 'ADJUST_FAILED', error.message);
  return ok(c, data);
});

// GET /wallet/debts：本人債權與債務清單
walletRoutes.get('/wallet/debts', authMiddleware, async (c) => {
  const auth = c.get('auth');

  const [receivables, payables] = await Promise.all([
    supabase.from('custom_debts').select('*').eq('creditor_id', auth.id).eq('is_settled', false),
    supabase.from('custom_debts').select('*').eq('debtor_id', auth.id).eq('is_settled', false),
  ]);

  return ok(c, {
    receivables: receivables.data ?? [],
    payables: payables.data ?? [],
  });
});

// POST /wallet/debts：建立同儕欠費
walletRoutes.post('/wallet/debts', authMiddleware, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = createDebtSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data: debtor } = await supabase
    .from('users')
    .select('id')
    .eq('class_id', auth.classId)
    .eq('student_no', parsed.data.debtorStudentNo)
    .maybeSingle();
  if (!debtor) return fail(c, 404, 'DEBTOR_NOT_FOUND', '債務人不存在');

  const { data, error } = await supabase
    .from('custom_debts')
    .insert({
      school_id: auth.schoolId,
      class_id: auth.classId,
      creditor_id: auth.id,
      debtor_id: debtor.id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
    })
    .select()
    .single();

  if (error) return fail(c, 400, 'CREATE_FAILED', error.message);
  return ok(c, data, 201);
});

// PATCH /wallet/debts/:debtId/settle：標記已結清（僅債權人）
walletRoutes.patch('/wallet/debts/:debtId/settle', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { data, error } = await supabase
    .from('custom_debts')
    .update({ is_settled: true, settled_at: new Date().toISOString() })
    .eq('id', c.req.param('debtId'))
    .eq('creditor_id', auth.id)
    .select()
    .single();

  if (error) return fail(c, 404, 'DEBT_NOT_FOUND', error.message);
  return ok(c, data);
});

// DELETE /wallet/debts/:debtId：刪除欠費紀錄（僅債權人）
walletRoutes.delete('/wallet/debts/:debtId', authMiddleware, async (c) => {
  const auth = c.get('auth');
  const { error } = await supabase
    .from('custom_debts')
    .delete()
    .eq('id', c.req.param('debtId'))
    .eq('creditor_id', auth.id);

  if (error) return fail(c, 404, 'DEBT_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});
