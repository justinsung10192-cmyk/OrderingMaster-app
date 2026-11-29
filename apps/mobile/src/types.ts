/**
 * 行動端共用型別（與 API 回應結構對齊）。
 */

export type Role = 'admin' | 'class_admin' | 'user';

export interface AuthUser {
  id: string;
  schoolId: string | null;
  classId: string | null;
  studentNo: string;
  studentName: string;
  role: Role;
  mustChangePassword: boolean;
  walletBalance: number;
}

export interface ClassConfig {
  className: string;
  pureBalanceMode: boolean;
  overdueReminderHours: number;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: AuthUser;
  classConfig: ClassConfig | null;
}
