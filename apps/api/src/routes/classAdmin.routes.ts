/**
 * 班級管理者（class_admin）本班治理路由（API_SPEC.md §6.3 `/class`）。
 * 範圍：以登入者之 class_id 為界。
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { DEFAULT_PASSWORD } from '@ordering-master/shared/schemas/auth';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { generateSalt, hashPassword } from '../lib/crypto.js';
import { sendPushToClass } from '../lib/push.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const classAdminRoutes = new Hono<AppEnv>();
classAdminRoutes.use('*', authMiddleware, requireClassAdmin);

function classScope(c: any): string | null {
  return c.get('auth').classId;
}

const createMemberSchema = z.object({
  studentNo: z.string().trim().min(1).max(20),
  studentName: z.string().trim().min(1).max(60),
  role: z.enum(['class_admin', 'user']).default('user'),
});

const updateMemberSchema = z
  .object({
    studentName: z.string().trim().min(1).max(60).optional(),
    role: z.enum(['class_admin', 'user']).optional(),
    dutyExempt: z.boolean().optional(),
    isDisabled: z.boolean().optional(),
    resetPassword: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: '至少需提供一項變更' });

// GET /class/members：本班成員清單
classAdminRoutes.get('/class/members', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const { data, error } = await supabase
    .from('users')
    .select('id, student_no, student_name, role, wallet_balance, duty_exempt, is_disabled, must_change_password')
    .eq('class_id', classId)
    .order('student_no', { ascending: true });

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { members: data ?? [] });
});

// POST /class/members：新增成員（預設密碼）
classAdminRoutes.post('/class/members', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = createMemberSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const schoolId = c.get('auth').schoolId;
  const salt = generateSalt();
  const { data, error } = await supabase
    .from('users')
    .insert({
      school_id: schoolId,
      class_id: classId,
      student_no: parsed.data.studentNo,
      student_name: parsed.data.studentName,
      role: parsed.data.role,
      password_salt: salt,
      password_hash: hashPassword(DEFAULT_PASSWORD, salt),
      must_change_password: true,
      wallet_balance: 0,
    })
    .select()
    .single();

  if (error) return fail(c, 409, 'DUPLICATE_MEMBER', error.message);
  return ok(c, data, 201);
});

// PATCH /class/members/:id：更新成員
classAdminRoutes.patch('/class/members/:id', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const userId = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  // 本班至少保留 1 位啟用中 class_admin
  if (parsed.data.role === 'user' || parsed.data.isDisabled === true) {
    const { count } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('role', 'class_admin')
      .eq('is_disabled', false);
    if ((count ?? 0) <= 1) {
      const target = await supabase.from('users').select('role').eq('id', userId).single();
      if (target.data?.role === 'class_admin') {
        return fail(c, 409, 'LAST_CLASS_ADMIN', '本班至少需保留 1 位啟用中的班級管理者');
      }
    }
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.studentName !== undefined) patch.student_name = parsed.data.studentName;
  if (parsed.data.role !== undefined) patch.role = parsed.data.role;
  if (parsed.data.dutyExempt !== undefined) patch.duty_exempt = parsed.data.dutyExempt;
  if (parsed.data.isDisabled !== undefined) patch.is_disabled = parsed.data.isDisabled;
  if (parsed.data.resetPassword) {
    const salt = generateSalt();
    patch.password_salt = salt;
    patch.password_hash = hashPassword(DEFAULT_PASSWORD, salt);
    patch.must_change_password = true;
  }

  const { data, error } = await supabase
    .from('users')
    .update(patch)
    .eq('id', userId)
    .eq('class_id', classId)
    .select()
    .single();

  if (error) return fail(c, 404, 'MEMBER_NOT_FOUND', error.message);
  return ok(c, data);
});

// DELETE /class/members/:id：停用成員
classAdminRoutes.delete('/class/members/:id', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const userId = c.req.param('id');
  const { data: target } = await supabase.from('users').select('role').eq('id', userId).single();
  if (!target) return fail(c, 404, 'MEMBER_NOT_FOUND', '成員不存在');

  if (target.role === 'class_admin') {
    const { count } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('class_id', classId)
      .eq('role', 'class_admin')
      .eq('is_disabled', false);
    if ((count ?? 0) <= 1) {
      return fail(c, 409, 'LAST_CLASS_ADMIN', '本班至少需保留 1 位啟用中的班級管理者');
    }
  }

  const { error } = await supabase.from('users').update({ is_disabled: true }).eq('id', userId).eq('class_id', classId);
  if (error) return fail(c, 404, 'MEMBER_NOT_FOUND', error.message);
  return ok(c, { disabled: true });
});

const broadcastSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(500),
});

// POST /class/broadcast：發送全班推播
classAdminRoutes.post('/class/broadcast', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = broadcastSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  await sendPushToClass(classId, parsed.data.title, parsed.data.body);
  return ok(c, { sent: true });
});

// GET /class/backup：匯出本班 JSON 備份
classAdminRoutes.get('/class/backup', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const tables = ['stores', 'menu_items', 'daily_menus', 'sessions', 'holidays', 'recurring_schedules', 'calendar_events'];
  const snapshot: Record<string, unknown> = {};

  for (const table of tables) {
    const { data, error } = await supabase.from(table).select('*').eq('class_id', classId);
    if (!error) snapshot[table] = data ?? [];
  }

  const { data: members } = await supabase
    .from('users')
    .select('id, student_no, student_name, role, duty_exempt')
    .eq('class_id', classId);
  snapshot.members = members ?? [];

  return ok(c, { classId, exportedAt: new Date().toISOString(), snapshot });
});

// POST /class/restore：還原本班 JSON 備份（best-effort）
classAdminRoutes.post('/class/restore', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const snapshot = (body?.snapshot ?? {}) as Record<string, any[]>;

  const results: Record<string, number> = {};
  const schoolId = c.get('auth').schoolId;

  for (const table of ['stores', 'menu_items', 'daily_menus', 'holidays', 'recurring_schedules', 'calendar_events']) {
    const rows = (snapshot[table] ?? []).map((row: any) => {
      const { id, school_id, class_id, created_at, ...rest } = row;
      return { ...rest, school_id: schoolId, class_id: classId };
    });
    if (rows.length > 0) {
      const { error } = await supabase.from(table).insert(rows);
      results[table] = error ? -1 : rows.length;
    } else {
      results[table] = 0;
    }
  }

  return ok(c, { restored: results });
});

// POST /class/reset：重置本班資料（雙重確認後清除業務資料）
classAdminRoutes.post('/class/reset', async (c) => {
  const classId = classScope(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  if (body?.confirm !== 'RESET') {
    return fail(c, 400, 'CONFIRM_REQUIRED', '需輸入 confirm: "RESET" 以確認重置');
  }

  // 依 FK 安全順序清除（訂單軟刪除；其餘直接刪除）
  await supabase.from('orders').update({ is_deleted: true }).eq('class_id', classId);
  const tables = [
    'verification_tokens',
    'custom_debts',
    'store_votes',
    'store_recommendations',
    'leave_requests',
    'calendar_event_logs',
    'calendar_events',
    'duty_assignments',
    'holidays',
    'recurring_schedules',
    'sessions',
    'daily_menus',
    'menu_items',
    'stores',
  ];
  for (const table of tables) {
    await supabase.from(table).delete().eq('class_id', classId);
  }

  return ok(c, { reset: true });
});
