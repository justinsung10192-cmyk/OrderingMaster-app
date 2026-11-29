/**
 * 投票、請假、推薦店家與行事曆請求模型（API_SPEC.md §6.3）。
 * 枚舉字面值內聯，避免與 enums.ts 命名耦合（calendar_events.category 為中文）。
 */
import { z } from 'zod';

const uuidSchema = z.string().uuid('必須為合法 UUID');
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式須為 YYYY-MM-DD');
const monthSchema = z.string().regex(/^\d{4}-\d{2}$/, '月份格式須為 YYYY-MM');
const weekSchema = z.string().regex(/^\d{4}-W\d{2}$/, '週別格式須為 YYYY-Www（如 2026-W48）');

/** 對齊 SCHEMA.md §3.4 calendar_events.category CHECK 約束（中文） */
export const CALENDAR_CATEGORY_LITERALS = ['考試', '作業', '活動', '其他'] as const;
export const LEAVE_STATUS_REVIEW_LITERALS = ['Approved', 'Rejected'] as const;

// store_votes
export const createVoteSchema = z.object({
  storeId: uuidSchema,
});
export const votesQuerySchema = z.object({
  week: weekSchema.optional(),
});

// leave_requests
export const createLeaveSchema = z.object({
  leaveDate: dateSchema,
  reason: z.string().trim().min(1, '請假原因不可為空').max(120),
});
export const reviewLeaveSchema = z.object({
  status: z.enum(LEAVE_STATUS_REVIEW_LITERALS),
});

// store_recommendations
export const createRecommendationSchema = z.object({
  storeName: z.string().trim().min(1, '店名不可為空').max(100),
  reason: z.string().trim().max(500).default(''),
});

// calendar_events
export const createCalendarEventSchema = z.object({
  eventDate: dateSchema,
  category: z.enum(CALENDAR_CATEGORY_LITERALS),
  title: z.string().trim().min(1, '標題不可為空').max(100),
  description: z.string().trim().max(2000).default(''),
});
export const updateCalendarEventSchema = z
  .object({
    eventDate: dateSchema.optional(),
    category: z.enum(CALENDAR_CATEGORY_LITERALS).optional(),
    title: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(2000).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: '至少需提供一項變更',
  });
export const calendarQuerySchema = z.object({
  month: monthSchema,
});

export type CreateVoteRequest = z.input<typeof createVoteSchema>;
export type VotesQuery = z.input<typeof votesQuerySchema>;
export type CreateLeaveRequest = z.input<typeof createLeaveSchema>;
export type CreateLeaveInput = z.output<typeof createLeaveSchema>;
export type ReviewLeaveRequest = z.input<typeof reviewLeaveSchema>;
export type ReviewLeaveInput = z.output<typeof reviewLeaveSchema>;
export type CreateRecommendationRequest = z.input<typeof createRecommendationSchema>;
export type CreateRecommendationInput = z.output<typeof createRecommendationSchema>;
export type CreateCalendarEventRequest = z.input<typeof createCalendarEventSchema>;
export type CreateCalendarEventInput = z.output<typeof createCalendarEventSchema>;
export type UpdateCalendarEventRequest = z.input<typeof updateCalendarEventSchema>;
export type UpdateCalendarEventInput = z.output<typeof updateCalendarEventSchema>;
export type CalendarQuery = z.input<typeof calendarQuerySchema>;
