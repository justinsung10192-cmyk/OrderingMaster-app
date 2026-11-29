/**
 * 跨前後端共用列舉（對應 SCHEMA.md 各表 CHECK 約束與 API_SPEC.md）。
 */

export const PAYMENT_STATUS = {
  PAID: 'Paid',
  PARTIALLY_PAID: 'PartiallyPaid',
  UNPAID_CASH: 'UnpaidCash',
  TREAT_FREE: 'TreatFree',
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export const PAYMENT_STATUS_VALUES: readonly PaymentStatus[] = [
  PAYMENT_STATUS.PAID,
  PAYMENT_STATUS.PARTIALLY_PAID,
  PAYMENT_STATUS.UNPAID_CASH,
  PAYMENT_STATUS.TREAT_FREE,
];

export const TX_TYPE = {
  TOP_UP: 'TopUp',
  WALLET_PAY: 'WalletPay',
  CASH_SETTLE: 'CashSettle',
  PARTIAL_PAY: 'PartialPay',
  REFUND: 'Refund',
  MANUAL_ADJUST: 'ManualAdjust',
  TREAT_OFFSET: 'TreatOffset',
} as const;

export type TxType = (typeof TX_TYPE)[keyof typeof TX_TYPE];

export const TX_TYPE_VALUES: readonly TxType[] = [
  TX_TYPE.TOP_UP,
  TX_TYPE.WALLET_PAY,
  TX_TYPE.CASH_SETTLE,
  TX_TYPE.PARTIAL_PAY,
  TX_TYPE.REFUND,
  TX_TYPE.MANUAL_ADJUST,
  TX_TYPE.TREAT_OFFSET,
];

export const LEAVE_STATUS = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
} as const;

export type LeaveStatus = (typeof LEAVE_STATUS)[keyof typeof LEAVE_STATUS];

export const LEAVE_STATUS_VALUES: readonly LeaveStatus[] = [
  LEAVE_STATUS.PENDING,
  LEAVE_STATUS.APPROVED,
  LEAVE_STATUS.REJECTED,
];

export const VERIFY_PURPOSE = {
  PICKUP: 'pickup',
  PAY: 'pay',
} as const;

export type VerifyPurpose = (typeof VERIFY_PURPOSE)[keyof typeof VERIFY_PURPOSE];

export const VERIFY_MODE = {
  QR: 'qr',
  PIN: 'pin',
  SEAT: 'seat',
} as const;

export type VerifyMode = (typeof VERIFY_MODE)[keyof typeof VERIFY_MODE];

export const PUSH_PLATFORMS = {
  IOS: 'ios',
  ANDROID: 'android',
} as const;

export type PushPlatform = (typeof PUSH_PLATFORMS)[keyof typeof PUSH_PLATFORMS];

export const PUSH_PLATFORM_VALUES: readonly PushPlatform[] = [
  PUSH_PLATFORMS.IOS,
  PUSH_PLATFORMS.ANDROID,
];

export const CALENDAR_CATEGORY = {
  EXAM: '考試',
  HOMEWORK: '作業',
  ACTIVITY: '活動',
  OTHER: '其他',
} as const;

export type CalendarCategory = (typeof CALENDAR_CATEGORY)[keyof typeof CALENDAR_CATEGORY];

export const CALENDAR_CATEGORY_VALUES: readonly CalendarCategory[] = [
  CALENDAR_CATEGORY.EXAM,
  CALENDAR_CATEGORY.HOMEWORK,
  CALENDAR_CATEGORY.ACTIVITY,
  CALENDAR_CATEGORY.OTHER,
];

export const AI_PROVIDER = {
  GEMINI: 'gemini',
  OPENAI: 'openai',
} as const;

export type AiProvider = (typeof AI_PROVIDER)[keyof typeof AI_PROVIDER];

export const OVERDUE_REMINDER_HOURS = [6, 12, 24] as const;

export type OverdueReminderHours = (typeof OVERDUE_REMINDER_HOURS)[number];
