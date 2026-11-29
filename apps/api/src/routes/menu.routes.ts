/**
 * 常駐店家菜單與每日內訂月菜單路由（API_SPEC.md §6.2 `/menu`）。
 */
import { Hono } from 'hono';
import {
  createStoreSchema,
  updateStoreSchema,
  batchImportItemsSchema,
  updateMenuItemSchema,
  importDailyMenusSchema,
  deleteDailyMenusSchema,
} from '@ordering-master/shared/schemas/menu';
import { supabase } from '../lib/supabase.js';
import { ok, fail } from '../lib/http.js';
import { authMiddleware } from '../middleware/auth.js';
import { requireClassAdmin } from '../middleware/requireRole.js';
import type { AppEnv } from '../types.js';

export const menuRoutes = new Hono<AppEnv>();

function tenant(c: any) {
  return { schoolId: c.get('auth').schoolId, classId: c.get('auth').classId };
}

// GET /menu/catalog：本班店家與品項樹（user / class_admin）
menuRoutes.get('/menu/catalog', authMiddleware, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const [stores, items] = await Promise.all([
    supabase.from('stores').select('*').eq('class_id', classId).eq('is_active', true).order('store_name'),
    supabase
      .from('menu_items')
      .select('*')
      .eq('class_id', classId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);

  const itemsByStore = new Map<string, any[]>();
  for (const item of items.data ?? []) {
    const arr = itemsByStore.get(item.store_id) ?? [];
    arr.push(item);
    itemsByStore.set(item.store_id, arr);
  }

  const catalog = (stores.data ?? []).map((store: any) => ({
    ...store,
    menuItems: itemsByStore.get(store.id) ?? [],
  }));

  return ok(c, { stores: catalog });
});

// POST /menu/stores：建立店家
menuRoutes.post('/menu/stores', authMiddleware, requireClassAdmin, async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = createStoreSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('stores')
    .insert({ school_id: schoolId, class_id: classId, ...parsed.data })
    .select()
    .single();

  if (error) return fail(c, 409, 'DUPLICATE_STORE', error.message);
  return ok(c, data, 201);
});

// PATCH /menu/stores/:id：更新店家
menuRoutes.patch('/menu/stores/:id', authMiddleware, requireClassAdmin, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = updateStoreSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('stores')
    .update(parsed.data)
    .eq('id', c.req.param('id'))
    .eq('class_id', classId)
    .select()
    .single();

  if (error) return fail(c, 404, 'STORE_NOT_FOUND', error.message);
  return ok(c, data);
});

// DELETE /menu/stores/:id：刪除店家
menuRoutes.delete('/menu/stores/:id', authMiddleware, requireClassAdmin, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const { error } = await supabase.from('stores').delete().eq('id', c.req.param('id')).eq('class_id', classId);
  if (error) return fail(c, 404, 'STORE_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});

// POST /menu/items/batch：批次匯入品項
menuRoutes.post('/menu/items/batch', authMiddleware, requireClassAdmin, async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = batchImportItemsSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const rows = parsed.data.items.map((item) => ({ school_id: schoolId, class_id: classId, store_id: parsed.data.storeId, ...item }));
  const { data, error } = await supabase.from('menu_items').insert(rows).select();

  if (error) return fail(c, 400, 'IMPORT_FAILED', error.message);
  return ok(c, { imported: data?.length ?? 0 }, 201);
});

// PATCH /menu/items/:id：編輯單品
menuRoutes.patch('/menu/items/:id', authMiddleware, requireClassAdmin, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = updateMenuItemSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const { data, error } = await supabase
    .from('menu_items')
    .update(parsed.data)
    .eq('id', c.req.param('id'))
    .eq('class_id', classId)
    .select()
    .single();

  if (error) return fail(c, 404, 'ITEM_NOT_FOUND', error.message);
  return ok(c, data);
});

// DELETE /menu/items/:id：刪除品項
menuRoutes.delete('/menu/items/:id', authMiddleware, requireClassAdmin, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const { error } = await supabase.from('menu_items').delete().eq('id', c.req.param('id')).eq('class_id', classId);
  if (error) return fail(c, 404, 'ITEM_NOT_FOUND', error.message);
  return ok(c, { deleted: true });
});

// GET /menu/daily：每日內訂月菜單
menuRoutes.get('/menu/daily', authMiddleware, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '無租戶範圍');

  const month = c.req.query('month');
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return fail(c, 422, 'VALIDATION_ERROR', 'month 須為 YYYY-MM');

  const { data, error } = await supabase
    .from('daily_menus')
    .select('*')
    .eq('class_id', classId)
    .gte('menu_date', `${month}-01`)
    .lt('menu_date', month === '2099-12' ? '2100-01' : new Date(new Date(`${month}-01`).setMonth(new Date(`${month}-01`).getMonth() + 1)).toISOString().slice(0, 10))
    .order('menu_date', { ascending: true });

  if (error) return fail(c, 400, 'QUERY_FAILED', error.message);
  return ok(c, { items: data ?? [] });
});

// POST /menu/daily/import：匯入每日內訂菜單
menuRoutes.post('/menu/daily/import', authMiddleware, requireClassAdmin, async (c) => {
  const { schoolId, classId } = tenant(c);
  if (!classId || !schoolId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = importDailyMenusSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  const rows = parsed.data.items.map((item) => ({ school_id: schoolId, class_id: classId, ...item }));
  const { data, error } = await supabase.from('daily_menus').insert(rows).select();

  if (error) return fail(c, 400, 'IMPORT_FAILED', error.message);
  return ok(c, { imported: data?.length ?? 0 }, 201);
});

// DELETE /menu/daily：刪除每日內訂菜單
menuRoutes.delete('/menu/daily', authMiddleware, requireClassAdmin, async (c) => {
  const { classId } = tenant(c);
  if (!classId) return fail(c, 400, 'NO_TENANT', '平台帳號請改用 /platform 端點');

  const body = await c.req.json().catch(() => null);
  const parsed = deleteDailyMenusSchema.safeParse(body);
  if (!parsed.success) return fail(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '輸入格式錯誤');

  let q = supabase.from('daily_menus').delete().eq('class_id', classId).gte('menu_date', `${parsed.data.month}-01`);
  const nextMonth = new Date(new Date(`${parsed.data.month}-01`).setMonth(new Date(`${parsed.data.month}-01`).getMonth() + 1));
  q = q.lt('menu_date', nextMonth.toISOString().slice(0, 10));
  if (parsed.data.vendorName) q = q.eq('vendor_name', parsed.data.vendorName);

  const { error } = await q;
  if (error) return fail(c, 400, 'DELETE_FAILED', error.message);
  return ok(c, { deleted: true });
});
