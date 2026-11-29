/**
 * 密碼雜湊、Session Token 與 6 位 PIN 的純函式工具。
 * 對應 ARCHITECTURE.md：PBKDF2-SHA256 密碼雜湊、16-byte Hex Salt、
 * 32-byte Token 之 SHA-256 雜湊、6 位數 PIN 之 SHA-256 雜湊。
 */
import { createHash, pbkdf2Sync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEYLEN = 32; // bytes
const SALT_BYTES = 16;

/** 產生 16-byte 隨機 Salt（32 個 hex 字元） */
export function generateSalt(): string {
  return randomBytes(SALT_BYTES).toString('hex');
}

/** PBKDF2-SHA256 雜湊（回傳 hex） */
export function hashPassword(password: string, saltHex: string): string {
  return pbkdf2Sync(
    password,
    Buffer.from(saltHex, 'hex'),
    PBKDF2_ITERATIONS,
    PBKDF2_KEYLEN,
    'sha256',
  ).toString('hex');
}

/** 常數時間比較密碼雜湊 */
export function verifyPassword(password: string, saltHex: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(password, saltHex), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

/** 產生 32-byte Session Token（64 個 hex 字元） */
export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

/** Session Token 的 SHA-256 雜湊（存 DB 用） */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** 產生 6 位數 PIN（000000 ~ 999999） */
export function generatePin(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/** 6 位 PIN 的 SHA-256 雜湊（存 DB 用） */
export function hashPin(pin: string): string {
  return createHash('sha256').update(pin).digest('hex');
}
