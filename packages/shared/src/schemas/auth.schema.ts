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
/**
 * 認證與首次設定請求模型（對應 API_SPEC.md §2 `/auth`）。
 */
import { z } from 'zod';
import { PUSH_PLATFORMS } from '../constants/enums';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const DEFAULT_PASSWORD = 'lunch1234';

export const studentNoSchema = z
  .string()
  .trim()
  .min(1, '座號不可為空')
  .max(20, '座號最多 20 字元')
  .regex(/^[A-Za-z0-9]+$/, '座號僅能為英數字');

export const studentNameSchema = z
  .string()
  .trim()
  .min(1, '姓名不可為空')
  .max(60, '姓名最多 60 字元');

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `密碼至少 ${PASSWORD_MIN} 字元`)
  .max(PASSWORD_MAX, `密碼最多 ${PASSWORD_MAX} 字元`);

export const newPasswordSchema = passwordSchema.refine(
  (v) => v !== DEFAULT_PASSWORD,
  { message: `新密碼不可為預設密碼 ${DEFAULT_PASSWORD}` },
);

export const schoolCodeInputSchema = z
  .string()
  .trim()
  .min(2, '學校代碼至少 2 字元')
  .max(32, '學校代碼最多 32 字元')
  .regex(/^[A-Za-z0-9]+$/, '學校代碼僅能為英數字')
  .transform((v) => v.toUpperCase());

export const classCodeInputSchema = z
  .string()
  .trim()
  .min(1, '班級代碼不可為空')
  .max(32, '班級代碼最多 32 字元')
  .regex(/^\S+$/, '班級代碼不可包含空白');

export const tenantsQuerySchema = z.object({
  q: z.string().trim().max(64).optional(),
});

export const loginSchema = z.object({
  schoolCode: schoolCodeInputSchema.nullable(),
  classCode: classCodeInputSchema.nullable(),
  studentNo: studentNoSchema,
  password: z.string().min(1, '密碼不可為空').max(PASSWORD_MAX),
});

export const setupSchema = z.object({
  studentName: studentNameSchema,
  newPassword: newPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, '舊密碼不可為空').max(PASSWORD_MAX),
    newPassword: newPasswordSchema,
  })
  .refine((v) => v.oldPassword !== v.newPassword, {
    message: '新密碼不可與舊密碼相同',
  });

export const pushTokenSchema = z.object({
  expoPushToken: z
    .string()
    .trim()
    .regex(/^ExponentPushToken\[[^\]]+\]$/, 'Expo Push Token 格式不正確'),
  platform: z.enum([PUSH_PLATFORMS.IOS, PUSH_PLATFORMS.ANDROID]),
});

export type TenantsQuery = z.input<typeof tenantsQuerySchema>;
export type LoginRequest = z.input<typeof loginSchema>;
export type LoginInput = z.output<typeof loginSchema>;
export type SetupRequest = z.input<typeof setupSchema>;
export type SetupInput = z.output<typeof setupSchema>;
export type ChangePasswordRequest = z.input<typeof changePasswordSchema>;
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
export type PushTokenRequest = z.input<typeof pushTokenSchema>;
export type PushTokenInput = z.output<typeof pushTokenSchema>;
