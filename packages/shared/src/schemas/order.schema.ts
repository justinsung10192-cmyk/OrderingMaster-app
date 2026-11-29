/**
 * 訂餐請求模型（對應 API_SPEC.md §4 `/orders`）。
 */
import { z } from 'zod';
import { studentNoSchema } from './auth.schema';

const uuidSchema = z.string().uuid('必須為合法 UUID');

export const ORDER_NOTE_MAX = 120;
export const ORDER_ITEM_QTY_MAX = 99;
export const ORDER_ITEMS_MAX = 30;
export const ORDER_OPTIONS_MAX = 20;

export const selectedOptionSchema = z.object({
  name: z.string().trim().min(1, '選項名稱不可為空').max(40),
  priceDelta: z.number().int().min(-1000).max(1000).default(0),
  group: z.string().trim().min(1, '選項群組不可為空').max(20),
});

export const orderNoteSchema = z.string().trim().max(ORDER_NOTE_MAX, `備註最多 ${ORDER_NOTE_MAX} 字`);

export const orderItemSchema = z.object({
  menuItemId: uuidSchema,
  qty: z.number().int().min(1, '數量至少 1').max(ORDER_ITEM_QTY_MAX, `單品數量最多 ${ORDER_ITEM_QTY_MAX}`),
  selectedOptions: z.array(selectedOptionSchema).max(ORDER_OPTIONS_MAX).default([]),
});

export const orderItemsSchema = z
  .array(orderItemSchema)
  .min(1, '至少需點選 1 個品項')
  .max(ORDER_ITEMS_MAX, `單筆訂單最多 ${ORDER_ITEMS_MAX} 個品項`);

export const createOrderSchema = z.object({
  sessionId: uuidSchema,
  items: orderItemsSchema,
  note: orderNoteSchema.default(''),
  useWallet: z.boolean().default(true),
});

export const updateOrderSchema = z
  .object({
    items: orderItemsSchema.optional(),
    note: orderNoteSchema.optional(),
    useWallet: z.boolean().optional(),
  })
  .refine(
    (v) => v.items !== undefined || v.note !== undefined || v.useWallet !== undefined,
    { message: '至少需提供 items、note 或 useWallet 其中一項' },
  );

export const adminUpsertOrderSchema = z.object({
  sessionId: uuidSchema,
  studentNo: studentNoSchema,
  items: orderItemsSchema,
  note: orderNoteSchema.default(''),
  useWallet: z.boolean().default(true),
});

export const pickupMarkSchema = z.object({
  pickedUp: z.boolean(),
});

export type SelectedOption = z.output<typeof selectedOptionSchema>;
export type OrderItemRequest = z.input<typeof orderItemSchema>;
export type OrderItemInput = z.output<typeof orderItemSchema>;
export type CreateOrderRequest = z.input<typeof createOrderSchema>;
export type CreateOrderInput = z.output<typeof createOrderSchema>;
export type UpdateOrderRequest = z.input<typeof updateOrderSchema>;
export type UpdateOrderInput = z.output<typeof updateOrderSchema>;
export type AdminUpsertOrderRequest = z.input<typeof adminUpsertOrderSchema>;
export type AdminUpsertOrderInput = z.output<typeof adminUpsertOrderSchema>;
export type PickupMarkRequest = z.input<typeof pickupMarkSchema>;
export type PickupMarkInput = z.output<typeof pickupMarkSchema>;
