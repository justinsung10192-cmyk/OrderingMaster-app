/**
 * 平台開發者（admin）跨校跨班管理控制台路由（API_SPEC.md §3 `/platform`）。
 */
import { Hono } from 'hono';
import { z } from 'zod';
import {
  createSchoolSchema,
  updateSchoolSchema,
  createClassSchema,
  updateClassSchema,
  resetRoleSchema,
} from '@ordering-master/shared/schemas/tenant';
import { DEFAULT_PASSWORD } from '@ordering-master/shared/schemas/auth';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { generateSalt, hashPassword } from '../lib/crypto.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const platformRoutes = new Hono<AppEnv>();
platformRoutes.use('*', authMiddleware, requireAdmin);

// GET /platform/overview：全平台統計
platformRoutes.get('/platform/overview', async (c) => {
  const [schools, classes, users, ordersToday] = await Promise.all([
    supabase.from('schools').select('*', { count: 'exact', head: true }),
    supabase.from('classes').select('*', { count: 'exact', head: true }),
    supabase.from('users').select('*', { count: 'exact', head: true }),
    supabase
      .from('orders')
      .select('total_amount, wallet_paid, cash_paid')
      .eq('is_deleted', false)
      .gte('created_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
  ]);

  const todayOrders = ordersToday.data ?? [];
  const totalAmount = todayOrders.reduce((s: number, o: any) => s + (o.total_amount ?? 0), 0);

  return ok(c, {
    schoolCount: schools.count ?? 0,
    classCount: classes.count ?? 0,
    activeUserCount: users.count ?? 0,
    todayOrderCount: todayOrders.length,
    todayTotalAmount: totalAmount,
  });
});

// GET /platform/schools：列出所有學校（含班級）
platformRoutes.get('/platform/schools', async (c) => {
  const { data, error } = await supabase
    .from('schools')
    .select('id, school_code, school_name, is_active, classes(id, class_code, class_name, is_active)')
    .order('school_code', { ascending: true });

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { schools: data ?? [] });
});

// POST /platform/schools：建立學校
platformRoutes.post('/platform/schools', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = createSchoolSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const { data, error } = await supabase
    .from('schools')
    .insert({ school_code: parsed.data.schoolCode, school_name: parsed.data.schoolName })
    .select()
    .single();

  if (error) return fail(c, 409, 'DUPLICATE_SCHOOL', error.message);
  return ok(c, data, 201);
});

// PATCH /platform/schools/:schoolId：更新學校
platformRoutes.patch('/platform/schools/:schoolId', async (c) => {
  const schoolId = c.req.param('schoolId');
  const body = await c.req.json().catch(() => null);
  const parsed = updateSchoolSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const { data, error } = await supabase
    .from('schools')
    .update(parsed.data)
    .eq('id', schoolId)
    .select()
    .single();

  if (error) return fail(c, 404, 'SCHOOL_NOT_FOUND', error.message);
  return ok(c, data);
});

// POST /platform/classes：建立班級並指派首位 class_admin
platformRoutes.post('/platform/classes', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = createClassSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }
  const { schoolId, classCode, className, initialAdmin } = parsed.data;

  const { data: school } = await supabase.from('schools').select('id').eq('id', schoolId).single();
  if (!school) return fail(c, 404, 'SCHOOL_NOT_FOUND', '學校不存在');

  const { data: klass, error } = await supabase
    .from('classes')
    .insert({ school_id: schoolId, class_code: classCode, class_name: className })
    .select()
    .single();
  if (error) return fail(c, 409, 'DUPLICATE_CLASS', error.message);

  const salt = generateSalt();
  const { error: adminError } = await supabase.from('users').insert({
    school_id: schoolId,
    class_id: klass.id,
    student_no: initialAdmin.studentNo,
    student_name: initialAdmin.studentName,
    role: 'class_admin',
    password_salt: salt,
    password_hash: hashPassword(DEFAULT_PASSWORD, salt),
    must_change_password: true,
    wallet_balance: 0,
  });
  if (adminError) return fail(c, 500, 'ADMIN_CREATE_FAILED', adminError.message);

  return ok(c, klass, 201);
});

// PATCH /platform/classes/:classId：更新班級
platformRoutes.patch('/platform/classes/:classId', async (c) => {
  const classId = c.req.param('classId');
  const body = await c.req.json().catch(() => null);
  const parsed = updateClassSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const { data, error } = await supabase
    .from('classes')
    .update(parsed.data)
    .eq('id', classId)
    .select()
    .single();

  if (error) return fail(c, 404, 'CLASS_NOT_FOUND', error.message);
  return ok(c, data);
});

// POST /platform/users/reset-role：跨班指派或重設角色
platformRoutes.post('/platform/users/reset-role', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = resetRoleSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const { data, error } = await supabase
    .from('users')
    .update({ role: parsed.data.role })
    .eq('id', parsed.data.userId)
    .select()
    .single();

  if (error) return fail(c, 404, 'USER_NOT_FOUND', error.message);
  return ok(c, data);
});

const changelogSchema = z.object({
  version: z.string().min(1).max(24),
  title: z.string().min(1).max(120),
  notes: z.string().max(10000).default(''),
});

// POST /platform/changelogs：發布更新日誌
platformRoutes.post('/platform/changelogs', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = changelogSchema.safeParse(body);
  if (!parsed.success) {
    return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');
  }

  const { data, error } = await supabase
    .from('changelogs')
    .insert({ ...parsed.data, published_by: c.get('auth').id })
    .select()
    .single();

  if (error) return fail(c, 400, 'CREATE_FAILED', error.message);
  return ok(c, data, 201);
});
