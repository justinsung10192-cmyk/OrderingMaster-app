/**
 * 5 分鐘 QR / 6 位 PIN 現場核銷路由（API_SPEC.md §5 `/verify`）。
 */
import { Hono } from 'hono';
import { verifyTokenRequestSchema, verifyResolveSchema } from '@ordering-master/shared/schemas/wallet';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { generatePin, hashPin } from '../lib/crypto.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

const PIN_TTL_MS = 5 * 60 * 1000; // 5 分鐘

export const verifyRoutes = new Hono<AppEnv>();

// POST /verify/tokens：學生產生 5 分鐘核銷憑證
verifyRoutes.post('/verify/tokens', authMiddleware, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const body = await c.req.json().catch(() => null);
  const parsed = verifyTokenRequestSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { purpose, sessionId } = parsed.data;
  const pin = generatePin();
  const expiresAt = new Date(Date.now() + PIN_TTL_MS);

  const { error } = await supabase.from('verification_tokens').insert({
    school_id: auth.schoolId,
    class_id: auth.classId,
    user_id: auth.id,
    session_id: sessionId ?? null,
    purpose,
    pin_hash: hashPin(pin),
    expires_at: expiresAt.toISOString(),
  });
  if (error) return fail(c, 500, 'TOKEN_CREATE_FAILED', error.message);

  const qrPayload = JSON.stringify({
    v: 2,
    cid: auth.classId,
    uid: auth.id,
    pin,
    p: purpose,
    exp: Math.floor(expiresAt.getTime() / 1000),
  });

  return ok(c, { qrPayload, pin, expiresAt: expiresAt.toISOString() }, 201);
});

// POST /verify/resolve：管理者三合一核銷（qr / pin / seat）
verifyRoutes.post('/verify/resolve', authMiddleware, requireClassAdmin, async (c) => {
  const auth = c.get('auth');
  if (!auth.classId || !auth.schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = verifyResolveSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const now = new Date();
  let userId: string | null = null;

  if (parsed.data.mode === 'qr') {
    let payload: any;
    try {
      payload = JSON.parse(parsed.data.qrPayload);
    } catch {
      return fail(c, 422, 'INVALID_QR', 'QR payload 格式錯誤');
    }
    if (payload.cid !== auth.classId) return fail(c, 403, 'CROSS_CLASS', '憑證不屬於本班級');
    if (payload.exp && payload.exp * 1000 < now.getTime()) return fail(c, 409, 'TOKEN_EXPIRED', '憑證已過期');

    const { data: token } = await supabase
      .from('verification_tokens')
      .select('*')
      .eq('pin_hash', hashPin(String(payload.pin)))
      .eq('user_id', payload.uid)
      .eq('class_id', auth.classId)
      .eq('is_used', false)
      .gt('expires_at', now.toISOString())
      .maybeSingle();
    if (!token) return fail(c, 409, 'TOKEN_INVALID', '憑證無效或已使用');
    userId = token.user_id;
    await supabase.from('verification_tokens').update({ is_used: true }).eq('id', token.id);
  } else if (parsed.data.mode === 'pin') {
    const { data: token } = await supabase
      .from('verification_tokens')
      .select('*')
      .eq('pin_hash', hashPin(parsed.data.pin))
      .eq('class_id', auth.classId)
      .eq('is_used', false)
      .gt('expires_at', now.toISOString())
      .maybeSingle();
    if (!token) return fail(c, 409, 'TOKEN_INVALID', 'PIN 無效或已使用');
    userId = token.user_id;
    await supabase.from('verification_tokens').update({ is_used: true }).eq('id', token.id);
  } else {
    // seat 模式：依座號直接查詢
    const { data: user } = await supabase
      .from('users')
      .select('id')
      .eq('class_id', auth.classId)
      .eq('student_no', parsed.data.studentNo)
      .maybeSingle();
    if (!user) return fail(c, 404, 'STUDENT_NOT_FOUND', '學生不存在');
    userId = user.id;
  }

  const [student, todayOrders, unpaidOrders] = await Promise.all([
    supabase.from('users').select('id, student_no, student_name, wallet_balance').eq('id', userId as string).single(),
    supabase
      .from('orders')
      .select('id, session_id, total_amount, treat_discount, wallet_paid, cash_paid, payment_status, is_picked_up')
      .eq('user_id', userId as string)
      .eq('is_deleted', false)
      .gte('created_at', new Date(now.setHours(0, 0, 0, 0)).toISOString()),
    supabase
      .from('orders')
      .select('id, session_id, total_amount, treat_discount, wallet_paid, cash_paid, payment_status, created_at')
      .eq('user_id', userId as string)
      .eq('is_deleted', false)
      .in('payment_status', ['UnpaidCash', 'PartiallyPaid'])
      .order('created_at', { ascending: true }),
  ]);

  const unpaid = unpaidOrders.data ?? [];
  const totalUnpaid = unpaid.reduce(
    (s: number, o: any) => s + (o.total_amount - o.treat_discount - o.wallet_paid - o.cash_paid),
    0,
  );

  return ok(c, {
    student: student.data,
    totalUnpaid,
    todayOrders: todayOrders.data ?? [],
    unpaidOrders: unpaid,
  });
});
