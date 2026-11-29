/**
 * 標準回應格式（對應 API_SPEC.md §1）：
 *   成功：{ ok: true, data, serverTime }
 *   錯誤：{ ok: false, error: { code, message } }
 */
import type { Context } from 'hono';
import type { AppEnv } from '../types.js';

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 422 | 500;

export function ok(c: Context<AppEnv>, data: unknown, status: 200 | 201 = 200) {
  return c.json({ ok: true, data, serverTime: new Date().toISOString() }, status);
}

export function fail(c: Context<AppEnv>, status: ErrorStatus, code: string, message: string) {
  return c.json({ ok: false, error: { code, message } }, status);
}
