/**
 * 學校／班級／角色治理請求模型（對應 API_SPEC.md §3 `/platform`）。
 */
import { z } from 'zod';
import { ROLES } from '../constants/roles';
import { studentNameSchema, studentNoSchema } from './auth.schema';

const uuidSchema = z.string().uuid('必須為合法 UUID');

export const schoolCodeSchema = z
  .string()
  .trim()
  .min(2, '學校代碼至少 2 字元')
  .max(32, '學校代碼最多 32 字元')
  .regex(/^[A-Za-z0-9]+$/, '學校代碼僅能為英數字')
  .transform((v) => v.toUpperCase());

export const schoolNameSchema = z
  .string()
  .trim()
  .min(1, '學校名稱不可為空')
  .max(100, '學校名稱最多 100 字元');

export const classCodeSchema = z
  .string()
  .trim()
  .min(1, '班級代碼不可為空')
  .max(32, '班級代碼最多 32 字元')
  .regex(/^\S+$/, '班級代碼不可包含空白');

export const classNameSchema = z
  .string()
  .trim()
  .min(1, '班級名稱不可為空')
  .max(100, '班級名稱最多 100 字元');

export const createSchoolSchema = z.object({
  schoolCode: schoolCodeSchema,
  schoolName: schoolNameSchema,
});

export const updateSchoolSchema = z
  .object({
    schoolName: schoolNameSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.schoolName !== undefined || v.isActive !== undefined, {
    message: '至少需提供 schoolName 或 isActive 其中一項',
  });

export const initialClassAdminSchema = z.object({
  studentNo: studentNoSchema,
  studentName: studentNameSchema,
});

export const createClassSchema = z.object({
  schoolId: uuidSchema,
  classCode: classCodeSchema,
  className: classNameSchema,
  initialAdmin: initialClassAdminSchema,
});

export const updateClassSchema = z
  .object({
    className: classNameSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.className !== undefined || v.isActive !== undefined, {
    message: '至少需提供 className 或 isActive 其中一項',
  });

export const classSettingsSchema = z
  .object({
    className: classNameSchema.optional(),
    pureBalanceMode: z.boolean().optional(),
    overdueReminderHours: z.union([z.literal(6), z.literal(12), z.literal(24)]).optional(),
    aiProvider: z.enum(['gemini', 'openai']).optional(),
    aiApiKey: z.string().trim().min(8).max(256).nullable().optional(),
  })
  .refine(
    (v) => Object.values(v).some((x) => x !== undefined),
    { message: '至少需提供一項班級設定變更' },
  );

export const resetRoleSchema = z.object({
  userId: uuidSchema,
  role: z.enum([ROLES.CLASS_ADMIN, ROLES.USER]),
});

export type CreateSchoolRequest = z.input<typeof createSchoolSchema>;
export type CreateSchoolInput = z.output<typeof createSchoolSchema>;
export type UpdateSchoolRequest = z.input<typeof updateSchoolSchema>;
export type UpdateSchoolInput = z.output<typeof updateSchoolSchema>;
export type CreateClassRequest = z.input<typeof createClassSchema>;
export type CreateClassInput = z.output<typeof createClassSchema>;
export type UpdateClassRequest = z.input<typeof updateClassSchema>;
export type UpdateClassInput = z.output<typeof updateClassSchema>;
export type ClassSettingsRequest = z.input<typeof classSettingsSchema>;
export type ClassSettingsInput = z.output<typeof classSettingsSchema>;
export type ResetRoleRequest = z.input<typeof resetRoleSchema>;
export type ResetRoleInput = z.output<typeof resetRoleSchema>;
