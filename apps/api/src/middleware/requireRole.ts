/**
 * 三層角色權限守衛。
 * 對應 ARCHITECTURE.md §2 RBAC 矩陣。
 */
import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Role } from '../types.js';
import { fail } from '../lib/http.js';

export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (!roles.includes(auth.role)) {
      return fail(c, 403, 'FORBIDDEN', '權限不足');
    }
    await next();
  };
}

/** 平台開發者（admin） */
export const requireAdmin = requireRole('admin');

/** 班級管理者（admin 具超集權限） */
export const requireClassAdmin = requireRole('admin', 'class_admin');
