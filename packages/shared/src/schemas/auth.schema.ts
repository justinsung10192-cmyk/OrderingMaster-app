/**
 * 認證與租戶入口請求模型（對應 API_SPEC.md §2 `/auth`）。
 * 命名慣例：`XxxRequest` = `z.input`；`XxxInput` = `z.output`。
 */
import { z } from 'zod';
import { PUSH_PLATFORMS } from '../constants/enums';

export const DEFAULT_PASSWORD = 'lunch1234';

export const studentNoSchema = z
  .string()
  .trim()
  .min(1, '座號不可為空')
  .max(20, '座號最多 20 字元')
  .transform((v) => (/^\d+$/.test(v) ? v.padStart(2, '0') : v.toUpperCase()));

export const studentNameSchema = z
  .string()
  .trim()
  .min(1, '姓名不可為空')
  .max(60, '姓名最多 60 字元');

export const strongPasswordSchema = z
  .string()
  .min(8, '密碼至少 8 字元')
  .max(128, '密碼最多 128 字元')
  .refine((v) => v !== DEFAULT_PASSWORD, '不可使用系統預設密碼');

export const loginSchema = z
  .object({
    schoolCode: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .transform((v) => v.toUpperCase())
      .nullable(),
    classCode: z.string().trim().min(1).max(32).nullable(),
    studentNo: studentNoSchema,
    password: z.string().min(1, '請輸入密碼').max(128),
  })
  .refine((v) => (v.schoolCode === null) === (v.classCode === null), {
    message: 'schoolCode 與 classCode 必須同時提供，或同時為 null',
    path: ['schoolCode'],
  });

export const setupSchema = z.object({
  studentName: studentNameSchema,
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, '請輸入舊密碼').max(128),
    newPassword: strongPasswordSchema,
  })
  .refine((v) => v.oldPassword !== v.newPassword, {
    message: '新密碼不可與舊密碼相同',
    path: ['newPassword'],
  });

export const pushTokenSchema = z.object({
  expoPushToken: z
    .string()
    .trim()
    .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_\-:.]+\]$/, 'Expo Push Token 格式不正確'),
  platform: z.enum([PUSH_PLATFORMS.IOS, PUSH_PLATFORMS.ANDROID]),
});

export const tenantsQuerySchema = z.object({
  q: z.string().trim().max(64).optional(),
});

export type LoginRequest = z.input<typeof loginSchema>;
export type LoginInput = z.output<typeof loginSchema>;
export type SetupRequest = z.input<typeof setupSchema>;
export type SetupInput = z.output<typeof setupSchema>;
export type ChangePasswordRequest = z.input<typeof changePasswordSchema>;
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
export type PushTokenRequest = z.input<typeof pushTokenSchema>;
export type PushTokenInput = z.output<typeof pushTokenSchema>;
export type TenantsQuery = z.input<typeof tenantsQuerySchema>;
