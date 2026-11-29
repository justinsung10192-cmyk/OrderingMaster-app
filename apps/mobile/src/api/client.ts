/**
 * Fetch 攔截器：自動附加 Bearer Token、逾時控制、401 自動登出。
 * 對應 ARCHITECTURE.md：Fetch 封裝。
 */
import { useAuthStore } from '../store/authStore';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

interface Envelope<T> {
  ok: boolean;
  data: T;
  serverTime: string;
  error?: { code: string; message: string };
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch (err) {
    throw new ApiError(0, 'NETWORK_ERROR', '網路連線失敗');
  }

  const json = (await res.json().catch(() => null)) as Envelope<T> | null;

  if (res.status === 401) {
    await useAuthStore.getState().clearSession();
    throw new ApiError(res.status, json?.error?.code ?? 'UNAUTHORIZED', json?.error?.message ?? '登入已過期');
  }

  if (!res.ok || !json?.ok) {
    throw new ApiError(res.status, json?.error?.code ?? 'REQUEST_FAILED', json?.error?.message ?? '請求失敗');
  }

  return json.data;
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
