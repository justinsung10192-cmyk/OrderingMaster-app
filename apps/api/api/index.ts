/**
 * Vercel Serverless Function 進入點。
 * 將 Hono App 映射為 Vercel 的 Request/Response（Node.js Runtime）。
 */
import { handle } from '@hono/vercel';
import app from '../src/index';

export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const PATCH = handle(app);
export const DELETE = handle(app);
