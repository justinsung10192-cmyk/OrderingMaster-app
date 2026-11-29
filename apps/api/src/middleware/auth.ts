/**
 * 認證中介軟體：解析 Bearer Token → 查詢 auth_sessions → 注入 ctx.var.auth。
 * 對應 ARCHITECTURE.md §4.1。
 */
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types.js';
import { supabase } from '../lib/supabase.js';
import { hashSessionToken } from '../lib/crypto.js';
import { fail } from '../lib/http.js';

export const authMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const header = c.req.header('Authorization');
  if (!header || !header.startsWith('Bearer ')) {
    return fail(c, 401, 'UNAUTHORIZED', '缺少認證標頭');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return fail(c, 401, 'UNAUTHORIZED', '無效的憑證');
  }

  const tokenHash = hashSessionToken(token);

  const { data: session, error } = await supabase
    .from('auth_sessions')
    .select('user_id, expires_at')
    .eq('token_hash', tokenHash)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (error || !session) {
    return fail(c, 401, 'SESSION_EXPIRED', '憑證已過期或無效');
  }

  const { data: user, error: userError } = await supabase
    .from('users')
    .select('id, school_id, class_id, student_no, student_name, role, must_change_password, wallet_balance, is_disabled')
    .eq('id', session.user_id)
    .single();

  if (userError || !user) {
    return fail(c, 401, 'SESSION_EXPIRED', '使用者不存在');
  }

  if (user.is_disabled) {
    return fail(c, 403, 'ACCOUNT_DISABLED', '帳號已停用');
  }

  c.set('auth', {
    id: user.id,
    schoolId: user.school_id,
    classId: user.class_id,
    studentNo: user.student_no,
    studentName: user.student_name,
    role: user.role,
    mustChangePassword: user.must_change_password,
    walletBalance: user.wallet_balance,
  });

  await next();
};
