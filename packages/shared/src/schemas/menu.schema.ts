/**
 * 常駐店家菜單、每日內訂月菜單與 AI 多模態辨識請求模型（API_SPEC.md §6.2）。
 */
import { z } from 'zod';

const uuidSchema = z.string().uuid('必須為合法 UUID');
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式須為 YYYY-MM-DD');
const monthSchema = z.string().regex(/^\d{4}-\d{2}$/, '月份格式須為 YYYY-MM');

export const MENU_OPTION_MAX = 50;
export const MENU_ITEMS_BATCH_MAX = 200;
export const DAILY_MENU_BATCH_MAX = 1000;
/** 原生 1600px / 0.78 JPEG 後 base64 約 2–2.6MB，上限 8MB 留餘裕 */
export const IMAGE_BASE64_MAX_LENGTH = 8_000_000;

// POST /menu/stores & PATCH /menu/stores/:id
export const createStoreSchema = z.object({
  storeName: z.string().trim().min(1, '店名不可為空').max(100),
  phone: z.string().trim().max(40).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export const updateStoreSchema = z
  .object({
    storeName: z.string().trim().min(1).max(100).optional(),
    phone: z.string().trim().max(40).nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: '至少需提供一項變更',
  });

// menu_items
export const optionSchema = z.object({
  name: z.string().trim().min(1, '選項名稱不可為空').max(40),
  priceDelta: z.number().int().min(-1000).max(1000).default(0),
  required: z.boolean().default(false),
  group: z.string().trim().min(1, '選項群組不可為空').max(20),
});

export const menuItemSchema = z.object({
  itemName: z.string().trim().min(1, '品項名稱不可為空').max(120),
  basePrice: z.number().int().min(0, '價格不可為負').max(100_000),
  isVegetarian: z.boolean().default(false),
  optionsSchema: z.array(optionSchema).max(MENU_OPTION_MAX).default([]),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const batchImportItemsSchema = z.object({
  storeId: uuidSchema,
  items: z.array(menuItemSchema).min(1).max(MENU_ITEMS_BATCH_MAX),
});

export const updateMenuItemSchema = z
  .object({
    itemName: z.string().trim().min(1).max(120).optional(),
    basePrice: z.number().int().min(0).max(100_000).optional(),
    isVegetarian: z.boolean().optional(),
    optionsSchema: z.array(optionSchema).max(MENU_OPTION_MAX).optional(),
    sortOrder: z.number().int().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: '至少需提供一項變更',
  });

// daily_menus
export const dailyMenuItemSchema = z.object({
  menuDate: dateSchema,
  vendorName: z.string().trim().min(1, '廠商名稱不可為空').max(60),
  itemName: z.string().trim().min(1, '餐點名稱不可為空').max(120),
  dishDesc: z.string().trim().max(500).nullable().optional(),
  price: z.number().int().min(0).max(100_000),
});

export const importDailyMenusSchema = z.object({
  items: z.array(dailyMenuItemSchema).min(1).max(DAILY_MENU_BATCH_MAX),
});

export const dailyMenuQuerySchema = z.object({
  month: monthSchema,
});

export const deleteDailyMenusSchema = z.object({
  month: monthSchema,
  vendorName: z.string().trim().min(1).max(60).optional(),
});

// AI 多模態辨識
export const AI_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const recognizeMenuSchema = z.object({
  imageBase64: z.string().min(1, '缺少圖片資料').max(IMAGE_BASE64_MAX_LENGTH, '圖片過大'),
  mimeType: z.enum(AI_MIME_TYPES),
  mode: z.enum(['single_store', 'monthly_internal']),
});

export const recognizeCalendarSchema = z.object({
  imageBase64: z.string().min(1, '缺少圖片資料').max(IMAGE_BASE64_MAX_LENGTH, '圖片過大'),
  mimeType: z.enum(AI_MIME_TYPES),
});

export type CreateStoreRequest = z.input<typeof createStoreSchema>;
export type CreateStoreInput = z.output<typeof createStoreSchema>;
export type UpdateStoreRequest = z.input<typeof updateStoreSchema>;
export type UpdateStoreInput = z.output<typeof updateStoreSchema>;
export type OptionInput = z.output<typeof optionSchema>;
export type MenuItemInput = z.output<typeof menuItemSchema>;
export type BatchImportItemsRequest = z.input<typeof batchImportItemsSchema>;
export type BatchImportItemsInput = z.output<typeof batchImportItemsSchema>;
export type UpdateMenuItemRequest = z.input<typeof updateMenuItemSchema>;
export type UpdateMenuItemInput = z.output<typeof updateMenuItemSchema>;
export type DailyMenuItemInput = z.output<typeof dailyMenuItemSchema>;
export type ImportDailyMenusRequest = z.input<typeof importDailyMenusSchema>;
export type ImportDailyMenusInput = z.output<typeof importDailyMenusSchema>;
export type DailyMenuQuery = z.input<typeof dailyMenuQuerySchema>;
export type DeleteDailyMenusRequest = z.input<typeof deleteDailyMenusSchema>;
export type DeleteDailyMenusInput = z.output<typeof deleteDailyMenusSchema>;
export type RecognizeMenuRequest = z.input<typeof recognizeMenuSchema>;
export type RecognizeMenuInput = z.output<typeof recognizeMenuSchema>;
export type RecognizeCalendarRequest = z.input<typeof recognizeCalendarSchema>;
export type RecognizeCalendarInput = z.output<typeof recognizeCalendarSchema>;
