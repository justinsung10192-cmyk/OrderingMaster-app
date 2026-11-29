# OrderingMaster 部署步驟（DEPLOYMENT.md）

> 多校多班級校園訂餐系統 v4.0 —— 全端部署指引（**網站版**）。
> 涵蓋：Supabase 資料庫、Hono 後端 API、React 網頁前端（Vercel）。

---

## 0. 專案架構總覽

| 層級 | 位置 | 技術 | 部署目標 |
| :--- | :--- | :--- | :--- |
| 共享核心 | `packages/shared` | TypeScript + Zod | 隨 API / Web 打包 |
| 後端 API | `apps/api` | Hono + Supabase | Vercel（Node Serverless） |
| 網頁前端 | `apps/web` | React + Vite | Vercel（靜態 + SPA） |
| 行動端 | `apps/mobile` | Expo SDK 52 | （選用，非本次範圍） |
| 資料庫 | `supabase/` | PostgreSQL + RLS + RPC | Supabase Cloud / Self-hosted |

---

## 1. 環境準備

| 工具 | 版本 | 用途 |
| :--- | :--- | :--- |
| Node.js | ≥ 20.10.0 | 執行環境 |
| pnpm | ≥ 9.0.0 | Monorepo 套件管理 |
| Vercel CLI | 最新 | 部署（`npm i -g vercel`） |
| Vercel 帳號 | — | 部署 API 與 Web |
| Supabase 帳號 | — | 資料庫 |

```bash
npm install -g pnpm@9.12.0
pnpm install
pnpm typecheck        # 驗證型別（4 套件）
```

---

## 2. 資料庫部署（Supabase）

### 2.1 建立 Supabase 專案
1. 至 [supabase.com](https://supabase.com) 建立專案。
2. 記下 **Project URL** 與 **API Keys**（anon / service_role）。

### 2.2 套用 Migration

**方式 A：Supabase CLI**

```bash
supabase login
supabase link --project-ref <PROJECT_REF>
supabase db push
```

**方式 B：Dashboard SQL Editor**
依序貼上執行 `supabase/migrations/0001_*.sql` ～ `0007_*.sql`。

### 2.3 種子資料（開發用，選用）
```bash
# Dashboard → SQL Editor 執行 supabase/seed_dev.sql
```
> ⚠️ `seed_dev.sql` 的 `password_hash` 為佔位值，正式使用前需以
> `apps/api/src/lib/crypto.ts` 的 `hashPassword()` 產生預設密碼 `lunch1234`
> 的真實 PBKDF2-SHA256 雜湊後替換。

---

## 3. 後端 API 部署（Vercel）

### 3.1 準備工作（已內建）
專案已備妥 Vercel 進入點：`apps/api/api/index.ts`（使用 `@hono/vercel` 適配器），
將 Hono App 映射為 Vercel Serverless Function。

### 3.2 環境變數

| 變數 | 必填 | 說明 |
| :--- | :--- | :--- |
| `SUPABASE_URL` | ✅ | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Service Role Key |
| `GEMINI_API_KEY` | 選 | AI 菜單辨識 |
| `OPENAI_API_KEY` | 選 | AI 備援 |

### 3.3 部署（Vercel Dashboard，建議）

1. 在 Vercel 匯入此 Git 專案。
2. 建立**專案 A（API）**：
   - **Root Directory**：`apps/api`
   - **Framework Preset**：`Other`
   - **Build Command**：（留空）
   - **Environment Variables**：上表之 `SUPABASE_*`
   - 部署後記下 URL（例如 `https://<api>.vercel.app`）
3. ⚠️ 務必使用 **Node.js Runtime**（預設），不要選 Edge（API 使用 `node:crypto`）。

### 3.4 部署（Vercel CLI）

```bash
npm i -g vercel
vercel login

cd apps/api
vercel link                          # 建立/連結專案
vercel env add SUPABASE_URL
vercel env add SUPABASE_SERVICE_ROLE_KEY
vercel --prod
```

---

## 4. 網頁前端部署（Vercel）

### 4.1 環境變數

| 變數 | 必填 | 說明 |
| :--- | :--- | :--- |
| `VITE_API_URL` | ✅ | 指向 API 網址，例 `https://<api>.vercel.app/api/v1` |

> 本機預設為 `http://localhost:3000/api/v1`（見 `apps/web/src/api/client.ts`）。

### 4.2 部署（Vercel Dashboard）

1. 建立**專案 B（Web）**：
   - **Root Directory**：`apps/web`
   - **Framework Preset**：`Vite`（自動偵測）
   - **Build Command**：`vite build`（自動）
   - **Output Directory**：`dist`（自動）
   - **Environment Variables**：`VITE_API_URL`
2. SPA 路由已由 `apps/web/vercel.json` 的 rewrite 處理（`/user`、`/class-admin` 等直接重新整理亦可正常開啟）。

### 4.3 部署（Vercel CLI）

```bash
cd apps/web
vercel link
vercel env add VITE_API_URL
vercel --prod
```

---

## 5. 環境變數總表

| 專案 | 變數 | 必填 |
| :--- | :--- | :--- |
| API | `SUPABASE_URL` | ✅ |
| API | `SUPABASE_SERVICE_ROLE_KEY` | ✅ |
| API | `GEMINI_API_KEY` / `OPENAI_API_KEY` | 選 |
| Web | `VITE_API_URL` | ✅ |

---

## 6. 部署檢查清單

- [ ] Supabase 專案已建立，8 個 migration 已依序套用
- [ ] seed 資料（如需要）已匯入，密碼雜湊已替換
- [ ] API 已部署至 Vercel（Node Runtime），`/health` 回傳 `ok`
- [ ] API 環境變數（`SUPABASE_*`）已設定
- [ ] Web 已部署至 Vercel，`VITE_API_URL` 指向正確的 API 網址
- [ ] `pnpm typecheck` 四個套件皆通過

---

## 7. 本機開發

```bash
# 後端 API
pnpm --filter @ordering-master/api dev      # http://localhost:3000

# 網頁前端（另一終端）
pnpm --filter @ordering-master/web dev       # http://localhost:5173
```

---

## 8. 已知注意事項

1. **Realtime**：本網頁版以 React Query 輪詢/失效取代 Supabase Realtime，避免自訂
   session token 與 Supabase Auth JWT 的落差。
2. **密碼雜湊**：`seed_dev.sql` 佔位值需以 `crypto.ts` 重新產生。
3. **AI 辨識**：未設 `GEMINI_API_KEY` / `OPENAI_API_KEY` 時，`/ai/recognize-*` 回傳
   「未設定」錯誤，不影響其他功能。
4. **時區**：業務時間以 UTC+8 固定位移計算，與部署環境時區無關。
5. **行動端**：`apps/mobile` 已保留但不在本文件部署範圍，未來可獨立用 EAS Build 上架。
