# 最小增量開發任務清單（TODO.md）

> **執行規則**：每個任務（Task）嚴格限制僅新增或修改 **2 至 3 個檔案**，確保每一步皆可獨立通過 TypeScript 編譯（`pnpm typecheck`）與單元測試，杜絕大規模修改造成的回歸錯誤。

---

## Phase 1：Monorepo 骨架與共享領域核心（`packages/shared`）

- [x] **Task 1.1：初始化 Monorepo 工作區與 TypeScript 嚴格設定**
  - `package.json`
  - `pnpm-workspace.yaml`
  - `turbo.json`
- [x] **Task 1.2：定義多租戶角色列舉與核心資料型別**
  - `packages/shared/package.json`
  - `packages/shared/src/constants/roles.ts`
  - `packages/shared/src/constants/enums.ts`
- [x] **Task 1.3：建立認證、租戶與訂餐 Zod 驗證模型**
  - `packages/shared/src/schemas/auth.schema.ts`
  - `packages/shared/src/schemas/tenant.schema.ts`
  - `packages/shared/src/schemas/order.schema.ts`
- [x] **Task 1.4：建立錢包、菜單與協作 Zod 驗證模型**（`schedule.schema.ts` 延後至 Task 3.5 隨 `schedule.routes.ts` 一併建立）
  - `packages/shared/src/schemas/wallet.schema.ts`
  - `packages/shared/src/schemas/menu.schema.ts`
  - `packages/shared/src/schemas/social.schema.ts`
- [x] **Task 1.5：實作計價純函式、UTC+8 時區日曆與 UTF-8 BOM CSV 建構器**
  - `packages/shared/src/domain/pricing.ts`
  - `packages/shared/src/domain/datetime.ts`
  - `packages/shared/src/domain/csv.ts`

---

## Phase 2：Supabase 多校多班級資料庫與原子帳務 RPC（`supabase/`）

- [x] **Task 2.1：建立租戶（`schools`, `classes`）、帳號與推播資料表**
  - `supabase/migrations/0001_tenants_and_users.sql`
  - `supabase/seed_dev.sql`
- [x] **Task 2.2：建立店家、菜單、場次、訂單、帳務與核銷憑證資料表**
  - `supabase/migrations/0002_ordering_and_ledger.sql`
  - `supabase/migrations/0003_social_and_logs.sql`
- [x] **Task 2.3：實作統一鎖序之原子下單、退單與場次刪除退費 RPC**
  - `supabase/migrations/0004_rpc_order_atomic.sql`
  - `supabase/migrations/0005_rpc_session_refund.sql`
- [x] **Task 2.4：實作 FIFO 自動抵欠儲值、現金結清、部分繳費與手動調帳 RPC**
  - `supabase/migrations/0006_rpc_wallet_atomic.sql`
  - `supabase/migrations/0007_rls_policies.sql`

---

## Phase 3：Hono 強型別後端 API（`apps/api`）

- [x] **Task 3.1：初始化 Hono 應用與 Supabase / 密碼雜湊工具**
  - `apps/api/package.json`
  - `apps/api/src/index.ts`
  - `apps/api/src/lib/crypto.ts`
- [x] **Task 3.2：實作認證解析與三層角色權限守衛中介軟體（`admin` / `class_admin` / `user`）**
  - `apps/api/src/lib/supabase.ts`
  - `apps/api/src/middleware/auth.ts`
  - `apps/api/src/middleware/requireRole.ts`
- [x] **Task 3.3：實作公開租戶查詢、登入、首次強制設定與推播 Token 路由**
  - `apps/api/src/routes/auth.routes.ts`
  - `apps/api/src/lib/push.ts`
- [x] **Task 3.4：實作平台開發者（`admin`）跨校跨班管理控制台路由**
  - `apps/api/src/routes/platform.routes.ts`
  - `apps/api/src/routes/classAdmin.routes.ts`
- [x] **Task 3.5：實作場次瀏覽、原子下單/改單/退單與管理者代訂路由**
  - `apps/api/src/routes/orders.routes.ts`
  - `apps/api/src/routes/schedule.routes.ts`
- [x] **Task 3.6：實作錢包帳本、FIFO 儲值結清、同儕欠費與 5 分鐘 QR/PIN 核銷路由**
  - `apps/api/src/routes/wallet.routes.ts`
  - `apps/api/src/routes/verify.routes.ts`
- [x] **Task 3.7：實作常駐店家菜單、每日內訂月菜單與 Gemini/OpenAI 多模態辨識路由**
  - `apps/api/src/routes/menu.routes.ts`
  - `apps/api/src/routes/ai.routes.ts`
- [x] **Task 3.8：實作投票、請假（核准自動退單）、行事曆與每小時自動排程 Worker**
  - `apps/api/src/routes/social.routes.ts`
  - `apps/api/src/cron/hourly.ts`

---

## Phase 4：React Native 行動端基礎設施（`apps/mobile`）

- [x] **Task 4.1：初始化 Expo SDK 52+（New Architecture + Hermes + NativeWind v4）**
  - `apps/mobile/package.json`
  - `apps/mobile/app.json`
  - `apps/mobile/tailwind.config.js`
- [x] **Task 4.2：建立 SecureStore 認證狀態、Fetch 攔截器與 MMKV 持久化 QueryClient**
  - `apps/mobile/src/store/authStore.ts`
  - `apps/mobile/src/api/client.ts`
  - `apps/mobile/src/api/queryClient.ts`
- [x] **Task 4.3：建立根佈局、全域錯誤邊界與三層角色自動分流守衛**
  - `apps/mobile/app/_layout.tsx`
  - `apps/mobile/src/components/ErrorBoundary.tsx`
  - `apps/mobile/src/realtime/useClassRealtime.ts`
- [x] **Task 4.4：實作多校多班級選擇登入頁與首次登入強制改名設密碼頁**
  - `apps/mobile/app/(auth)/login.tsx`
  - `apps/mobile/app/(auth)/setup.tsx`

---

## Phase 5：一般使用者（`user`）核心功能畫面

- [x] **Task 5.1：實作訂餐主頁（FlashList 週別/日期資料夾）與獨立 1 秒截止倒數元件**
  - `apps/mobile/app/(user)/_layout.tsx`
  - `apps/mobile/app/(user)/index.tsx`
  - `apps/mobile/src/components/CutoffCountdown.tsx`
- [x] **Task 5.2：實作原生 Reanimated 點餐客製選項抽屜（必選群組、加料、請客額度試算）**
  - `apps/mobile/src/components/OrderBottomSheet.tsx`
  - `apps/mobile/src/api/hooks/useOrders.ts`
- [x] **Task 5.3：實作錢包餘額、交易帳本、5 分鐘高亮度 QR/PIN 憑證與同儕欠費**
  - `apps/mobile/app/(user)/wallet.tsx`
  - `apps/mobile/src/api/hooks/useWallet.ts`
- [x] **Task 5.4：實作下週店家許願投票頁與班級行事曆頁**
  - `apps/mobile/app/(user)/vote.tsx`
  - `apps/mobile/app/(user)/calendar.tsx`
- [x] **Task 5.5：實作個人設定、請假申請（09:00 UTC+8 檢核）、推薦店家與推播設定**
  - `apps/mobile/app/(user)/settings.tsx`
  - `apps/mobile/src/utils/media.ts`

---

## Phase 6：班級管理者（`class_admin`）與平台開發者（`admin`）畫面

- [ ] **Task 6.1：實作班級管理者佈局與當日總覽儀表板（品項統計、值日生、CSV 分享匯出）**
  - `apps/mobile/app/(class-admin)/_layout.tsx`
  - `apps/mobile/app/(class-admin)/dashboard.tsx`
- [ ] **Task 6.2：實作 VisionCamera 原生 QR 掃碼 / 6 位 PIN / 座號現場核銷終端**
  - `apps/mobile/app/(class-admin)/verify.tsx`
  - `apps/mobile/src/components/VerifyResultCard.tsx`
- [ ] **Task 6.3：實作週排程管理、一鍵公布、請客場次、放假日與每日固定店家設定**
  - `apps/mobile/app/(class-admin)/schedule.tsx`
  - `apps/mobile/src/api/hooks/useSchedule.ts`
- [ ] **Task 6.4：實作常駐店家菜單管理、每日內訂月菜單與 AI 拍照辨識匯入**
  - `apps/mobile/app/(class-admin)/menu.tsx`
  - `apps/mobile/src/api/hooks/useMenu.ts`
- [ ] **Task 6.5：實作班級治理中心（成員權限、請假審核、催繳複製、全班推播、備份還原）**
  - `apps/mobile/app/(class-admin)/governance.tsx`
  - `apps/mobile/app/(class-admin)/my-order.tsx`
- [ ] **Task 6.6：實作平台開發者（`admin`）跨校跨班管理、首位班代指派與全域系統控制台**
  - `apps/mobile/app/(platform-admin)/_layout.tsx`
  - `apps/mobile/app/(platform-admin)/schools.tsx`
  - `apps/mobile/app/(platform-admin)/tenants.tsx`
