/**
 * 認證與多租戶入口路由（API_SPEC.md §2 `/auth`）。
 */
import { Hono } from 'hono';
import {
  loginSchema,
  setupSchema,
  changePasswordSchema,
  pushTokenSchema,
} from '@ordering-master/shared/schemas/auth';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import {
  generateSalt,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
} from '../lib/crypto.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AppEnv } from '../types.js';

const SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 小時

export const authRoutes = new Hono<AppEnv>();

// GET /auth/tenants（公開）：登入頁查詢可用學校與班級
authRoutes.get('/auth/tenants', async (c) => {
  const q = (c.req.query('q') ?? '').trim().toUpperCase();

  const schoolsQuery = supabase
    .from('schools')
    .select('id, school_code, school_name, classes(id, class_code, class_name, pure_balance_mode)')
    .eq('is_active', true)
    .order('school_code', { ascending: true });

  if (q) {
    schoolsQuery.or(`school_code.ilike.%${q}%,school_name.ilike.%${q}%`);
  }

  const { data: schools, error } = await schoolsQuery;

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);

  // 若 q 為班級代碼，則精準過濾班級
  const filtered = q
    ? (schools ?? [])
        .map((school: any) => ({
          ...school,
          classes: (school.classes ?? []).filter((k: any) =>
            String(k.class_code).toUpperCase().includes(q),
          ),
        }))
        .filter((school: any) => school.classes.length > 0 || String(school.school_code).includes(q))
    : (schools ?? []);

  return ok(c, { schools: filtered });
});

// POST /auth/login（公開）：登入並建立 Session
authRoutes.post('/auth/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { schoolCode, classCode, studentNo, password } = parsed.data;

  let user: any = null;

  if (schoolCode === null) {
    // 平台 admin 登入（school_id 為 NULL）
    const { data } = await supabase
      .from('users')
      .select('*')
      .eq('student_no', studentNo)
      .eq('role', 'admin')
      .is('school_id', null)
      .maybeSingle();
    user = data;
  } else {
    const { data: school } = await supabase
      .from('schools')
      .select('id')
      .eq('school_code', schoolCode)
      .eq('is_active', true)
      .maybeSingle();
    if (!school) return fail(c, 401, 'INVALID_CREDENTIALS', '學校代碼或憑證錯誤');

    const { data: klass } = await supabase
      .from('classes')
      .select('id')
      .eq('school_id', school.id)
      .eq('class_code', classCode)
      .eq('is_active', true)
      .maybeSingle();
    if (!klass) return fail(c, 401, 'INVALID_CREDENTIALS', '班級代碼或憑證錯誤');

    const { data } = await supabase
      .from('users')
      .select('*')
      .eq('class_id', klass.id)
      .eq('student_no', studentNo)
      .maybeSingle();
    user = data;
  }

  if (!user) return fail(c, 401, 'INVALID_CREDENTIALS', '帳號或密碼錯誤');
  if (user.is_disabled) return fail(c, 403, 'ACCOUNT_DISABLED', '帳號已停用');
  if (!verifyPassword(password, user.password_salt, user.password_hash)) {
    return fail(c, 401, 'INVALID_CREDENTIALS', '帳號或密碼錯誤');
  }

  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  const { error: sessionError } = await supabase.from('auth_sessions').insert({
    user_id: user.id,
    token_hash: hashSessionToken(token),
    expires_at: expiresAt,
  });
  if (sessionError) return fail(c, 500, 'SESSION_CREATE_FAILED', sessionError.message);

  let classConfig: any = null;
  if (user.class_id) {
    const { data: klass } = await supabase
      .from('classes')
      .select('class_name, pure_balance_mode, overdue_reminder_hours')
      .eq('id', user.class_id)
      .single();
    classConfig = klass
      ? {
          className: klass.class_name,
          pureBalanceMode: klass.pure_balance_mode,
          overdueReminderHours: klass.overdue_reminder_hours,
        }
      : null;
  }

  return ok(c, {
    token,
    expiresAt,
    user: {
      id: user.id,
      schoolId: user.school_id,
      classId: user.class_id,
      studentNo: user.student_no,
      studentName: user.student_name,
      role: user.role,
      mustChangePassword: user.must_change_password,
      walletBalance: user.wallet_balance,
    },
    classConfig,
  });
});

// GET /auth/me：取得目前登入者（供 App 啟動時驗證 Token）
authRoutes.get('/auth/me', authMiddleware, (c) => {
  return ok(c, c.get('auth'));
});

// POST /auth/setup：首次登入強制設定姓名與密碼
authRoutes.post('/auth/setup', authMiddleware, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { studentName, newPassword } = parsed.data;
  const auth = c.get('auth');

  const salt = generateSalt();
  const { error } = await supabase
    .from('users')
    .update({
      student_name: studentName,
      password_salt: salt,
      password_hash: hashPassword(newPassword, salt),
      must_change_password: false,
    })
    .eq('id', auth.id);

  if (error) return fail(c, 400, 'SETUP_FAILED', error.message);

  return ok(c, { updated: true });
});

// POST /auth/change-password：修改密碼並撤銷其他裝置 Session
authRoutes.post('/auth/change-password', authMiddleware, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { oldPassword, newPassword } = parsed.data;
  const auth = c.get('auth');

  const { data: user } = await supabase
    .from('users')
    .select('password_salt, password_hash')
    .eq('id', auth.id)
    .single();
  if (!user || !verifyPassword(oldPassword, user.password_salt, user.password_hash)) {
    return fail(c, 401, 'INVALID_PASSWORD', '舊密碼錯誤');
  }

  const salt = generateSalt();
  const { error } = await supabase
    .from('users')
    .update({ password_salt: salt, password_hash: hashPassword(newPassword, salt) })
    .eq('id', auth.id);
  if (error) return fail(c, 400, 'UPDATE_FAILED', error.message);

  // 撤銷其他裝置 Session（保留目前 Token）
  const header = c.req.header('Authorization') ?? '';
  const currentHash = hashSessionToken(header.replace(/^Bearer\s+/i, '').trim());
  await supabase.from('auth_sessions').delete().eq('user_id', auth.id).neq('token_hash', currentHash);

  return ok(c, { updated: true });
});

// POST /auth/logout：登出並撤銷目前 Session
authRoutes.post('/auth/logout', authMiddleware, async (c) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (token) {
    await supabase.from('auth_sessions').delete().eq('token_hash', hashSessionToken(token));
  }
  return ok(c, { loggedOut: true });
});

// POST /auth/push-token：註冊 Expo Push Token
authRoutes.post('/auth/push-token', authMiddleware, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = pushTokenSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { expoPushToken, platform } = parsed.data;
  const auth = c.get('auth');

  if (!auth.schoolId || !auth.classId) {
    return fail(c, 400, 'NO_TENANT', '平台帳號無需註冊推播');
  }

  const { data: existing } = await supabase
    .from('push_tokens')
    .select('id')
    .eq('expo_push_token', expoPushToken)
    .maybeSingle();

  if (existing) {
    await supabase.from('push_tokens').update({
      user_id: auth.id,
      school_id: auth.schoolId,
      class_id: auth.classId,
      platform,
      updated_at: new Date().toISOString(),
    }).eq('id', existing.id);
  } else {
    await supabase.from('push_tokens').insert({
      user_id: auth.id,
      school_id: auth.schoolId,
      class_id: auth.classId,
      expo_push_token: expoPushToken,
      platform,
    });
  }

  return ok(c, { registered: true });
});
