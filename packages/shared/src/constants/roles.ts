/**
 * 三層角色列舉與權限常數（對應 ARCHITECTURE.md §2 RBAC 矩陣）。
 */
export const ROLES = {
  ADMIN: 'admin',
  CLASS_ADMIN: 'class_admin',
  USER: 'user',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_VALUES: readonly Role[] = [ROLES.ADMIN, ROLES.CLASS_ADMIN, ROLES.USER];

export const ROLE_LABELS: Record<Role, string> = {
  [ROLES.ADMIN]: '平台開發者',
  [ROLES.CLASS_ADMIN]: '班級管理者',
  [ROLES.USER]: '一般使用者',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLE_VALUES as readonly string[]).includes(value);
}

export function isAdmin(role: Role): boolean {
  return role === ROLES.ADMIN;
}

export function isClassAdmin(role: Role): boolean {
  return role === ROLES.CLASS_ADMIN;
}

export function isPlatformScoped(role: Role): boolean {
  return role === ROLES.ADMIN;
}

export function isTenantScoped(role: Role): boolean {
  return role === ROLES.CLASS_ADMIN || role === ROLES.USER;
}
