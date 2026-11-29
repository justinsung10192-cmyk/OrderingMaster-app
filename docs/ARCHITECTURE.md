# 校園訂餐系統 v4.0 多校多班級全端重構架構規範書（ARCHITECTURE.md）

## 1. 技術選型與架構升級重點

本架構針對多學校 × 多班級（Multi-School & Multi-Class）規模設計，全面移除舊版硬體 RFID 依賴與單班級耦合限制，重構為具備嚴格租戶隔離、極致原生渲染效能與零金融漂移的全端系統。

| 層級 | 技術選型 | 核心版本 / 規格 | 架構設計與極致效能理由 |
| :--- | :--- | :--- | :--- |
| **Monorepo 治理** | `pnpm` + `Turborepo` | TypeScript 5.6+ (`strict: true`) | 抽離 `packages/shared`，使後端 API 與行動 App 共享同一份多租戶型別、Zod 驗證模型、計價純函式與 `UTC+8` 時區邏輯。 |
| **行動端執行引擎** | React Native New Architecture + **Hermes** | Expo SDK 52+ (`expo-router` v4) | 啟用 Fabric 與 TurboModules 原生渲染管線及 Hermes AOT 位元組碼預編譯，冷啟動時間壓縮至 500ms 內。 |
| **高效能列表渲染** | `@shopify/flash-list` | Native Cell Recycling | 取代 `FlatList`，透過原生視圖回收池渲染全班訂單、整月每日菜單、跨校班級清單與活動日誌，維持 60/120fps 與恆定記憶體。 |
| **狀態與離線快取** | `@tanstack/react-query` v5 + `react-native-mmkv` | SWR 同步磁碟持久化 | MMKV 基於 C++ `mmap` 同步讀寫，冷啟動瞬間秒開快取的場次與錢包餘額；敏感 Token 則獨立存於 `expo-secure-store`。 |
| **手勢與交互抽屜** | `react-native-reanimated` v3 + `@gorhom/bottom-sheet` | UI Worklet 執行緒 | 訂餐客製選項面板與現場 QR/PIN 核銷抽屜完全運行於原生 UI 執行緒，零 JS 執行緒卡頓。 |
| **原生掃碼與多媒體** | `react-native-vision-camera` + `expo-image-manipulator` | 原生幀處理器與圖片壓縮 | QR 掃碼直接使用原生條碼偵測器；AI 菜單拍照於原生層縮放至長邊 `1600px`、JPEG `0.78` 後再轉 Base64，杜絕 OOM。 |
| **後端 API 層** | **Hono** + TypeScript | Vercel / Cloudflare Workers | 取代舊版單一黑盒 `POST /api/gas` 閘道，按業務領域拆分強型別 RESTful 路由，支援標準 HTTP 狀態碼與中介軟體權限守衛。 |
| **資料庫與即時同步** | **Supabase PostgreSQL** + **Realtime** | PostgreSQL 15+ (RLS + RPC) | 所有資料表強制掛載 `(school_id, class_id)` 複合索引與 RLS 隔離；所有金流交易封裝於 `SECURITY DEFINER` 原子交易函式。 |
| **行動端推播** | **Expo Push Service** (`expo-server-sdk`) | APNs / FCM 統一推播 | 取代舊版網頁 VAPID `web-push`，支援背景系統通知（訂餐開放、1 小時前截止、取餐通知、請假審核、欠費催繳）。 |

---

## 2. 三層角色權限矩陣（RBAC + Multi-Tenant Scope）

系統嚴格區分「平台開發者（`admin`）」、「班級幹部/管理者（`class_admin`）」與「一般班級成員/師長（`user`）」三種角色：

| 權限維度 | `admin`（開發者最高權限） | `class_admin`（班級管理權限） | `user`（一般使用者權限） |
| :--- | :--- | :--- | :--- |
| **資料範圍（Scope）** | 全平台跨校、跨班級（`school_id = *`, `class_id = *`） | 僅限所屬單一班級（`school_id` + `class_id` 鎖定） | 僅限所屬單一班級與個人資料 |
| **學校與班級管理** | 建立/停用學校、建立/停用班級、指派各班首位 `class_admin`、檢視全平台統計與系統全域設定 | 僅能編輯所屬班級名稱、純儲值模式開關、催繳週期與班級 AI 金鑰設定 | 唯讀所屬學校與班級基本設定 |
| **班級成員與帳號** | 跨班查詢/重設任何帳號密碼、強制轉移班級、升降級任何角色 | 管理本班成員（新增/停用/刪除、重設密碼、設定免值日、升降級本班 `class_admin` ↔ `user`，且本班至少保留 1 位啟用中 `class_admin`） | 僅能修改個人姓名與個人密碼 |
| **場次、菜單與排程** | 可檢視/稽核任一班級場次與菜單 | 完整管理本班週排程、一鍵公布、請客場次（`is_treat`）、放假日、每日固定店家、常駐店家菜單、每日內訂菜單與 AI 菜單辨識 | 瀏覽本班已公布場次、店家菜單與每日內訂菜單 |
| **訂餐與代訂操作** | 跨班唯讀稽核 | 個人訂餐（截止前）＋ 截止後依座號為本班同學補單、改單、取消退款 | 個人訂餐（截止前可自由新增、修改、刪除並自動退費） |
| **錢包金流與現場核銷** | 跨班帳務異常稽核 | 本班儲值（自動 FIFO 抵欠）、現金結清、部分繳費、整週結算、手動調帳、掃描 QR / 輸入 6 位 PIN / 座號核銷取餐 | 查詢個人錢包餘額與交易明細、產生 5 分鐘 QR / 6 位 PIN 碼、同儕自訂欠費記帳與結清 |
| **班級協作與社群** | 全平台更新日誌發布、全平台系統公告推播 | 審核本班請假申請（批准自動退單退費）、排定值日生、管理班級行事曆、刪除不當店家推薦、發送本班推播 | 下週店家許願投票（3 票）、送出請假（當天 09:00 `UTC+8` 前）、推薦店家、新增與編刪本人建立之行事曆事件 |

---

## 3. 完整 Monorepo 資料夾目錄樹

```text
ordering-master-v4/
├── package.json                        # pnpm workspace 設定與全域腳本
├── pnpm-workspace.yaml                 # 定義 packages/* 與 apps/*
├── turbo.json                          # Turborepo 建置與型別檢查管線
├── .env.example                        # 全域環境變數範本
│
├── packages/
│   └── shared/                         # 前後端共享領域核心（零平台依賴）
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── constants/
│           │   ├── roles.ts            # Role ('admin' | 'class_admin' | 'user') 與權限常數
│           │   └── enums.ts            # PaymentStatus, OrderStatus, TxType, LeaveStatus
│           ├── schemas/
│           │   ├── auth.schema.ts      # 登入（校代碼+班代碼+座號）、首次設定、改密碼 Zod 模型
│           │   ├── tenant.schema.ts    # 學校與班級建立/更新 Zod 模型
│           │   ├── order.schema.ts     # 下單、改單、客製選項、請客折抵 Zod 模型
│           │   ├── wallet.schema.ts    # 儲值、現金結清、部分繳費、同儕欠費 Zod 模型
│           │   ├── menu.schema.ts      # 店家、品項、必選群組、每日內訂與 AI 辨識回傳結構
│           │   ├── schedule.schema.ts  # 週排程、固定店家、放假日、值日生 Zod 模型
│           │   └── social.schema.ts    # 投票、請假、推薦店家、行事曆 Zod 模型
│           └── domain/
│               ├── pricing.ts          # 單品加價計算、必選群組完整性檢核、請客額度試算純函式
│               ├── datetime.ts         # 強制 Asia/Taipei (UTC+8) 週別 YYYY-Www、09:00 請假門檻、值日生計算
│               └── csv.ts              # 訂單總覽與活動歷程 CSV（含 \uFEFF UTF-8 BOM）建構器
│
├── apps/
│   ├── api/                            # Hono + TypeScript 現代化後端 API
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts                # Hono App 進入點、CORS、全域錯誤攔截器
│   │       ├── lib/
│   │       │   ├── supabase.ts         # Supabase Service Role Client 封裝
│   │       │   ├── crypto.ts           # PBKDF2-SHA256 密碼雜湊、Session Token 與 6 位 PIN 雜湊
│   │       │   └── push.ts             # Expo Push API 批次發送與無效 Token 清理
│   │       ├── middleware/
│   │       │   ├── auth.ts             # 解析 Bearer Token 並注入 ctx.var.auth（userId, role, schoolId, classId）
│   │       │   ├── requireRole.ts      # 角色守衛：requireAdmin / requireClassAdmin / requireTenantScope
│   │       │   └── rateLimit.ts        # 登入與 PIN 核銷防暴力破解限流
│   │       ├── routes/
│   │       │   ├── auth.routes.ts      # 公開學校班級查詢、登入、首次設定、登出、個資更新
│   │       │   ├── platform.routes.ts  # [admin] 學校 CRUD、班級 CRUD、跨校統計、全域日誌
│   │       │   ├── orders.routes.ts    # 場次列表、下單、改單、退單、管理者代訂/改單
│   │       │   ├── wallet.routes.ts    # 餘額與交易紀錄、儲值、結清、部分繳費、週結算、手動調帳、同儕欠費
│   │       │   ├── verify.routes.ts    # 學生產生 5 分鐘 QR/PIN、管理者掃碼/PIN/座號核銷與取餐確認
│   │       │   ├── schedule.routes.ts  # 週排程、一鍵公布、請客設定、放假日、固定店家、值日生排班
│   │       │   ├── menu.routes.ts      # 店家資料夾菜單 CRUD、每日內訂月菜單匯入與管理
│   │       │   ├── ai.routes.ts        # Gemini（多模型自動降級）+ OpenAI 菜單/月曆視覺辨識
│   │       │   ├── social.routes.ts    # 下週投票、請假申請與審核、推薦店家、班級行事曆
│   │       │   └── classAdmin.routes.ts# 本班成員管理、班級設定、本班推播廣播、JSON 備份還原
│   │       └── cron/
│   │           └── hourly.ts           # 每小時排程（開放通知、1 小時截止提醒、逾時催繳、行事曆提醒、固定店家展開）
│   │
│   └── mobile/                         # React Native（Expo SDK 52+ / New Architecture）雙平台 App
│       ├── app.json
│       ├── package.json
│       ├── tsconfig.json
│       ├── tailwind.config.js          # NativeWind v4 設定
│       ├── app/                        # Expo Router 檔案路由（依三層角色嚴格分流）
│       │   ├── _layout.tsx             # RootLayout：QueryClient + MMKV Persister + ErrorBoundary + AuthGate
│       │   ├── (auth)/
│       │   │   ├── login.tsx           # 學校/班級選擇器（支援班級邀請碼）+ 座號密碼登入
│       │   │   └── setup.tsx           # 首次登入強制設定真實姓名與 8+ 字元新密碼
│       │   ├── (user)/                 # 一般使用者（user）底部導航
│       │   │   ├── _layout.tsx
│       │   │   ├── index.tsx           # 訂餐主頁（週別切換、日期資料夾、請客額度徽章、獨立截止倒數）
│       │   │   ├── vote.tsx            # 下週店家許願投票（3 票上限）
│       │   │   ├── wallet.tsx          # 錢包餘額、欠費、交易明細、5 分鐘 QR/PIN 憑證、同儕欠費
│       │   │   ├── calendar.tsx        # 班級行事曆（月曆檢視 + 事件新增與個人事件編刪）
│       │   │   └── settings.tsx        # 個資改密碼、請假申請、推薦店家、Expo Push 推播、更新日誌
│       │   ├── (class-admin)/          # 班級管理者（class_admin）雙模式導航（管理中心 + 個人訂餐）
│       │   │   ├── _layout.tsx
│       │   │   ├── dashboard.tsx       # 班級當日儀表板、品項統計、未取餐/未繳名單、值日生、CSV 分享匯出
│       │   │   ├── verify.tsx          # 現場核銷終端（VisionCamera 原生 QR 掃碼 / 6 位 PIN / 座號查詢）
│       │   │   ├── schedule.tsx        # 週排程、一鍵公布、請客場次、放假日、固定店家設定
│       │   │   ├── menu.tsx            # 店家資料夾菜單、每日內訂月菜單、AI 拍照辨識預覽匯入
│       │   │   ├── governance.tsx      # 成員權限、請假審核（自動退費）、催繳複製、班級推播、備份還原
│       │   │   └── my-order.tsx        # 班級管理者個人訂餐與個人錢包入口
│       │   └── (platform-admin)/       # 開發者最高權限（admin）跨校控制台
│       │       ├── _layout.tsx
│       │       ├── schools.tsx         # 學校與班級建立/停用/管理總覽
│       │       ├── tenants.tsx         # 跨班級成員與首位 class_admin 指派、跨校稽核日誌
│       │       └── system.tsx          # 全平台系統參數、全域推播公告、更新日誌發布
│       └── src/
│           ├── api/
│           │   ├── client.ts           # Fetch 封裝（自動附加 Bearer Token、逾時控制、401 自動登出攔截）
│           │   ├── queryClient.ts      # React Query v5 + MMKV 同步快取持久化設定
│           │   └── hooks/              # 依領域拆分的 useOrders, useWallet, useVerify, useAdmin 等 Hooks
│           ├── realtime/
│           │   └── useClassRealtime.ts # 監聽當前 class_id 的場次與訂單變更，AppState 背景時自動斷線
│           ├── store/
│           │   └── authStore.ts        # Zustand + SecureStore 認證狀態與當前切換之班級上下文
│           ├── components/
│           │   ├── CutoffCountdown.tsx # 獨立 1 秒計時葉子元件（避免每秒重繪整張場次清單）
│           │   ├── OrderBottomSheet.tsx# 原生 Reanimated 點餐客製選項抽屜
│           │   ├── VerifyResultCard.tsx# 現場核銷統一學生帳務與快速儲值/結清/取餐卡片
│           │   └── ErrorBoundary.tsx   # 全域與分頁錯誤邊界防護
│           └── utils/
│               └── media.ts            # ImagePicker + ImageManipulator (1600px/0.78) + Share CSV/JSON
│
└── supabase/
    └── migrations/
        ├── 0001_multi_tenant_schema.sql# 24 張多校多班級資料表、複合索引與嚴格 RLS 策略
        └── 0002_atomic_ledger_rpcs.sql # 7 個統一鎖序之 PostgreSQL SECURITY DEFINER 原子金流函式
```

---

## 4. 核心資料流（Core Data Flows）

### 4.1 認證與三層角色分流資料流
```text
[App 啟動] 
  ├─ 讀取 MMKV 快取（秒開上次UI）+ 讀取 SecureStore Token
  ├─ GET /api/auth/me (驗證 Token 並取得 latest role, school_id, class_id, must_change_password)
  ├─ 若 must_change_password === true ──▶ 強制鎖定導向 /(auth)/setup（完成改名與設新密碼）
  └─ 依 role 導向專屬路由群組：
       ├─ role === 'admin'       ──▶ /(platform-admin)/schools
       ├─ role === 'class_admin' ──▶ /(class-admin)/dashboard
       └─ role === 'user'        ──▶ /(user)/index
```

### 4.2 零金融漂移原子下單與請客折抵流
```text
[使用者於 OrderBottomSheet 確認送出]
  1. 前端使用 packages/shared 的 pricing.ts 進行本地檢核（必選群組是否全選、數量 1-99、純儲值模式餘額預檢）。
  2. 送出 POST /api/orders，按鈕進入 isPending 單飛鎖定（禁止樂觀扣款）。
  3. Hono API 驗證 Token 與場次未逾時後，呼叫 PostgreSQL RPC `fn_place_order_atomic`：
     ├─ 統一加鎖順序：LOCK classes -> LOCK sessions (FOR UPDATE) -> LOCK users (FOR UPDATE)
     ├─ 若 session.is_treat = true：計算 treat_discount = LEAST(total_amount, GREATEST(0, treat_cap - treat_used))，並原子累加 treat_used。
     ├─ 計算應付餘額 payable = total_amount - treat_discount。
     ├─ 若 pure_balance_mode = true 且 users.wallet_balance < payable ──▶ ROLLBACK 拋出餘額不足。
     ├─ 扣減 users.wallet_balance 並寫入 orders 與 transactions 流水（同一個 ACID Transaction）。
     └─ COMMIT 並回傳最終 order 物件與最新 wallet_balance。
  4. Mobile 收到回應後，將伺服器回傳的 wallet_balance 寫入 Query Cache，並 invalidate ['orders', 'wallet', 'sessions']。
```

### 4.3 現場 QR / 6 位數 PIN 核銷資料流（無硬體 RFID 版）
```text
[學生端 Wallet 頁]
  └─ 點擊「出示取餐/繳費碼」──▶ POST /api/verify/tokens
       ├─ 後端產生 6 位數隨機 PIN（DB 僅存 SHA-256 pin_hash，TTL 5 分鐘）
       └─ 手機端透過 expo-brightness 調至最大亮度，顯示 QR Code 與 6 位大字 PIN 碼。

[班級管理者 Verify 終端]
  └─ 透過 VisionCamera 掃描 QR / 輸入 6 位 PIN / 輸入座號 ──▶ POST /api/verify/resolve
       ├─ 驗證 Token 未過期且屬於同一個 (school_id, class_id)，並原子標記單次 PIN 已使用（若為 PIN 模式）。
       ├─ 單次 SQL 查詢聚合該生：基本資料、錢包餘額、今日所有場次訂單、歷史所有未結清訂單。
       └─ 回傳 VerifyResultCard，管理者可一鍵執行：
            ├─ 儲值（呼叫 fn_topup_atomic，自動依 created_at ASC 優先沖銷最舊欠款）
            ├─ 現金結清 / 部分繳費（呼叫 fn_settle_cash_atomic / fn_partial_pay_atomic）
            └─ 標記已取餐（更新 is_picked_up = true 並觸發 Expo Push 通知該生）
```

### 4.4 生命週期感知即時同步（Lifecycle-Aware Realtime）
```text
[App 處於 Active 前景且網路連線正常]
  ├─ Supabase Realtime 訂閱 `public:sessions:class_id=eq.${classId}` 與 `public:orders:class_id=eq.${classId}`
  └─ 當班級管理者公布新週排程、修改截止時間或標記取餐時，線上成員 App 在 100ms 內自動刷新對應 Query 快取。

[App 進入 Background 背景]
  └─ AppState 監聽器立即執行 supabase.removeChannel(channel)，零背景電量與連線浪費；
     下次切回 Foreground 時重新建立訂閱並執行一次背景靜默同步。
```