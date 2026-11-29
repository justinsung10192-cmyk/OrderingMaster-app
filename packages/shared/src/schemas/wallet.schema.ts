/**
 * 錢包帳務、同儕欠費與 5 分鐘現場核銷請求模型（API_SPEC.md §5）。
 * 刻意不 import enums，避免 Zod enum 值與 enums.ts 命名耦合；所有枚舉以字面值引入。
 */
import { z } from 'zod';
import { studentNoSchema } from './auth.schema';

const uuidSchema = z.string().uuid('必須為合法 UUID');
const isoDatetimeSchema = z.string().datetime({ offset: true });
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式須為 YYYY-MM-DD');

export const WALLET_AMOUNT_MAX = 100_000;
export const VERIFY_PIN_REGEX = /^\d{6}$/;

// GET /wallet/ledger?cursor&limit
export const walletLedgerQuerySchema = z.object({
  cursor: isoDatetimeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

// POST /wallet/topup
export const topupSchema = z.object({
  userId: uuidSchema,
  amount: z.number().int().min(1, '儲值金額至少 1 元').max(WALLET_AMOUNT_MAX),
  memo: z.string().trim().max(200).default('現金儲值'),
});

// POST /wallet/settle-cash
export const settleCashSchema = z.object({
  userId: uuidSchema,
  orderIds: z.array(uuidSchema).min(1, '至少需指定 1 筆訂單').max(50),
});

// POST /wallet/partial-pay
export const partialPaySchema = z.object({
  orderId: uuidSchema,
  amount: z.number().int().min(1).max(WALLET_AMOUNT_MAX),
});

// POST /wallet/manual-adjust
export const manualAdjustSchema = z.object({
  userId: uuidSchema,
  delta: z
    .number()
    .int()
    .min(-WALLET_AMOUNT_MAX)
    .max(WALLET_AMOUNT_MAX)
    .refine((v) => v !== 0, '調帳金額不可為 0'),
  reason: z.string().trim().min(1, '調帳原因為必填').max(200),
});

// POST /wallet/debts
export const createDebtSchema = z.object({
  debtorStudentNo: studentNoSchema,
  amount: z.number().int().min(1).max(WALLET_AMOUNT_MAX),
  reason: z.string().trim().min(1, '事由為必填').max(120),
});

// POST /verify/tokens
export const verifyTokenRequestSchema = z.object({
  purpose: z.enum(['pickup', 'pay']),
  sessionId: uuidSchema.optional(),
});

// POST /verify/resolve（三擇一）
export const verifyResolveSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('qr'),
    qrPayload: z.string().min(1, 'QR payload 不可為空'),
  }),
  z.object({
    mode: z.literal('pin'),
    pin: z.string().regex(VERIFY_PIN_REGEX, 'PIN 必須為 6 位數字'),
  }),
  z.object({
    mode: z.literal('seat'),
    studentNo: studentNoSchema,
    date: dateSchema,
  }),
]);

export type WalletLedgerQuery = z.input<typeof walletLedgerQuerySchema>;
export type TopupRequest = z.input<typeof topupSchema>;
export type TopupInput = z.output<typeof topupSchema>;
export type SettleCashRequest = z.input<typeof settleCashSchema>;
export type SettleCashInput = z.output<typeof settleCashSchema>;
export type PartialPayRequest = z.input<typeof partialPaySchema>;
export type PartialPayInput = z.output<typeof partialPaySchema>;
export type ManualAdjustRequest = z.input<typeof manualAdjustSchema>;
export type ManualAdjustInput = z.output<typeof manualAdjustSchema>;
export type CreateDebtRequest = z.input<typeof createDebtSchema>;
export type CreateDebtInput = z.output<typeof createDebtSchema>;
export type VerifyTokenRequest = z.input<typeof verifyTokenRequestSchema>;
export type VerifyTokenInput = z.output<typeof verifyTokenRequestSchema>;
export type VerifyResolveRequest = z.input<typeof verifyResolveSchema>;
export type VerifyResolveInput = z.output<typeof verifyResolveSchema>;
