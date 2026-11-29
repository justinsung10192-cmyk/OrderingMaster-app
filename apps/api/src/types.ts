/**
 * 全域型別定義（Hono Context 變數與角色）。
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

export interface AppEnv {
  Variables: {
    auth: AuthUser;
  };
}
