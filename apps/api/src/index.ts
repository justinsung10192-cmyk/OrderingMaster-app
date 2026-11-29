/**
 * Hono 應用進入點（ARCHITECTURE.md apps/api）。
 * 掛載所有業務路由於 /api/v1，並提供健康檢查與全域錯誤攔截。
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { pathToFileURL } from 'node:url';
import type { AppEnv } from './types.js';

import { authRoutes } from './routes/auth.routes.js';
import { platformRoutes } from './routes/platform.routes.js';
import { classAdminRoutes } from './routes/classAdmin.routes.js';
import { ordersRoutes } from './routes/orders.routes.js';
import { scheduleRoutes } from './routes/schedule.routes.js';
import { walletRoutes } from './routes/wallet.routes.js';
import { verifyRoutes } from './routes/verify.routes.js';
import { menuRoutes } from './routes/menu.routes.js';
import { aiRoutes } from './routes/ai.routes.js';
import { socialRoutes } from './routes/social.routes.js';

const app = new Hono<AppEnv>();

app.use('*', logger());
app.use('*', cors());

// 全域錯誤攔截器（對應 API_SPEC.md §1 標準錯誤回應）
app.onError((err, c) => {
  console.error('[api] 未處理錯誤', err);
  return c.json(
    { ok: false, error: { code: 'INTERNAL_ERROR', message: '伺服器發生錯誤' } },
    500,
  );
});

// 404 兜底
app.notFound((c) => {
  return c.json({ ok: false, error: { code: 'NOT_FOUND', message: '端點不存在' } }, 404);
});

// 健康檢查
app.get('/health', (c) => c.json({ ok: true, serverTime: new Date().toISOString() }));

// 掛載業務路由
app.route('/api/v1', authRoutes);
app.route('/api/v1', platformRoutes);
app.route('/api/v1', classAdminRoutes);
app.route('/api/v1', ordersRoutes);
app.route('/api/v1', scheduleRoutes);
app.route('/api/v1', walletRoutes);
app.route('/api/v1', verifyRoutes);
app.route('/api/v1', menuRoutes);
app.route('/api/v1', aiRoutes);
app.route('/api/v1', socialRoutes);

export default app;

// 本機開發伺服器（僅在直接執行此檔案時啟動）
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const { serve } = await import('@hono/node-server');
  const port = Number(process.env.PORT ?? 3000);
  serve({ fetch: app.fetch, port }, (info) => {
    console.log(`OrderingMaster API listening on http://localhost:${info.port}`);
  });
}
