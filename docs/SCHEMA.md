# 資料庫架構設計書（SCHEMA.md）

## 1. 多租戶隔離與資料庫設計原則

1. **階層式多租戶模型**：
   * 頂層為 `schools`（學校），第二層為 `classes`（班級，透過 `school_id` 關聯）。
   * 所有班級業務資料表（共 22 張）皆強制包含 `school_id UUID NOT NULL` 與 `class_id UUID NOT NULL` 外鍵，並建立以 `(school_id, class_id, ...)` 為前導欄位的複合索引，確保跨校跨班查詢維持 $O(\log N)$ 效能。
2. **三層角色與行級安全（RLS）**：
   * 角色列舉 `user_role`: `'admin'`（平台開發者）、`'class_admin'`（班級管理者）、`'user'`（一般使用者）。
   * 所有資料表啟用 PostgreSQL Row Level Security（RLS），資料庫層強制阻斷跨班級存取；敏感帳務寫入統一透過 `SECURITY DEFINER` RPC 函式執行。
3. **金流統一鎖定順序（Deadlock Prevention）**：
   * 所有 `SECURITY DEFINER` 帳務函式嚴格遵守由上而下的列鎖順序：`classes` $\rightarrow$ `sessions` $\rightarrow$ `users` $\rightarrow$ `orders`，徹底消除高併發下的死鎖風險。

---

## 2. 實體關聯圖（ER Diagram）

```text
schools (學校)
  └──< classes (班級，含 pure_balance_mode, overdue_reminder_hours, ai 設定)
         ├──< users (帳號：role IN ['admin','class_admin','user'], student_no, wallet_balance)
         │      ├──< auth_sessions (登入憑證 token_hash, 6小時效期)
         │      ├──< push_tokens (Expo Push Token 裝置推播清單)
         │      ├──< verification_tokens (5分鐘臨時取餐/繳費 QR 與 6位數 PIN 雜湊)
         │      ├──< transactions (儲值/扣款/退費/請客/手動調帳不可變帳本)
         │      ├──< leave_requests (請假申請與審核紀錄)
         │      └──< custom_debts (同儕自訂欠費：creditor_id / debtor_id)
         │
         ├──< stores (常駐店家與合併「內訂」店家)
         │      └──< menu_items (品項、價格、素食標記、JSONB 必選/可選客製規格)
         │
         ├──< sessions (訂餐場次：order_date, week_label, cutoff_time, is_treat, treat_cap, treat_used)
         │      └──< orders (訂單主檔：items JSONB, total_amount, treat_discount, wallet_paid, cash_paid, payment_status)
         │
         ├──< daily_menus (每日內訂菜單：menu_date, vendor_name, item_name, dish_desc, price)
         ├──< recurring_schedules (每日固定店家排程規則)
         ├──< holidays (班級放假日設定)
         ├──< duty_assignments (值日生手動覆蓋排班)
         ├──< store_votes (下週店家許願投票，每人每週上限 3 票)
         ├──< store_recommendations (店家推薦清單)
         ├──< calendar_events (班級行事曆：考試/作業/活動/其他)
         │      └──< calendar_event_logs (行事曆異動稽核軌跡)
         ├──< activity_logs (班級與平台操作稽核日誌)
         └──< changelogs (系統版本更新日誌)
```

---

## 3. 完整資料表欄位、型別與約束設計（共 23 張表）

### 3.1 租戶與認證核心表

#### ① `schools`（學校主檔）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 學校唯一識別碼 |
| `school_code` | `VARCHAR(32)` | `NOT NULL UNIQUE` | 學校登入代碼（如 `TNSSH`） |
| `school_name` | `VARCHAR(100)` | `NOT NULL` | 學校全名 |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | 是否啟用 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |

#### ② `classes`（班級主檔與班級級設定）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 班級唯一識別碼 |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 ID |
| `class_code` | `VARCHAR(32)` | `NOT NULL` | 班級代碼（與 `school_id` 組成複合唯一鍵） |
| `class_name` | `VARCHAR(100)` | `NOT NULL` | 班級顯示名稱（如 `高二忠班`） |
| `pure_balance_mode` | `BOOLEAN` | `NOT NULL DEFAULT false` | 純儲值模式（開啟後餘額不足禁止下單） |
| `overdue_reminder_hours` | `INTEGER` | `NOT NULL DEFAULT 24 CHECK (overdue_reminder_hours IN (6,12,24))` | 逾時未繳催繳推播週期（小時） |
| `ai_provider` | `VARCHAR(20)` | `NOT NULL DEFAULT 'gemini'` | AI 辨識引擎（`gemini` / `openai`） |
| `ai_api_key_enc` | `TEXT` | `NULL` | 班級自訂加密 AI API Key（空值則使用平台預設） |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | 是否啟用 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |
| **索引與約束** | `UNIQUE (school_id, class_code)` | | 同一學校內班級代碼不可重複 |

#### ③ `users`（使用者帳號主檔）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 使用者唯一識別碼 |
| `school_id` | `UUID` | `NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校（僅平台 `admin` 可為 `NULL`） |
| `class_id` | `UUID` | `NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級（僅平台 `admin` 可為 `NULL`） |
| `student_no` | `VARCHAR(20)` | `NOT NULL` | 座號或帳號代號（如 `01`～`37`、`T01`） |
| `student_name` | `VARCHAR(60)` | `NOT NULL` | 真實姓名 |
| `role` | `VARCHAR(20)` | `NOT NULL DEFAULT 'user' CHECK (role IN ('admin','class_admin','user'))` | 三層角色權限 |
| `password_hash` | `TEXT` | `NOT NULL` | PBKDF2-SHA256 雜湊值 |
| `password_salt` | `TEXT` | `NOT NULL` | 16-byte Hex Random Salt |
| `must_change_password` | `BOOLEAN` | `NOT NULL DEFAULT true` | 首次登入強制改名與重設密碼旗標 |
| `wallet_balance` | `INTEGER` | `NOT NULL DEFAULT 0` | 錢包餘額（新臺幣整數元，允許負數或依模式限制） |
| `duty_exempt` | `BOOLEAN` | `NOT NULL DEFAULT false` | 免值日生排班標記 |
| `is_disabled` | `BOOLEAN` | `NOT NULL DEFAULT false` | 帳號停用標記 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |
| **索引與約束** | `UNIQUE (class_id, student_no)` | `INDEX idx_users_tenant_role (school_id, class_id, role)` | 同班座號唯一；支援快速角色查詢 |

#### ④ `auth_sessions`（登入連線憑證）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Session ID |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | 關聯使用者 |
| `token_hash` | `CHAR(64)` | `NOT NULL UNIQUE` | 32-byte Token 之 SHA-256 雜湊值 |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | 過期時間（預設建立後 6 小時） |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |
| **索引與約束** | `INDEX idx_auth_sessions_user (user_id, expires_at)` | | 改密碼或停用帳號時瞬間批量撤銷所有憑證 |

#### ⑤ `push_tokens`（Expo 行動端推播裝置表）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 紀錄 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | 所屬使用者 |
| `expo_push_token` | `TEXT` | `NOT NULL UNIQUE` | `ExponentPushToken[...]` |
| `platform` | `VARCHAR(16)` | `NOT NULL CHECK (platform IN ('ios','android'))` | 裝置作業系統 |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 最後註冊時間 |

---

### 3.2 店家、菜單與訂餐場次表

#### ⑥ `stores`（店家資料夾主檔）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 店家 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `store_name` | `VARCHAR(100)` | `NOT NULL` | 店家名稱（含系統合併之 `內訂` 店家） |
| `phone` | `VARCHAR(40)` | `NULL` | 訂餐電話 |
| `note` | `TEXT` | `NULL` | 店家備註或外送門檻說明 |
| `is_internal_merged` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否為每日內訂合併店家 |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | 是否上架啟用 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |
| **索引與約束** | `UNIQUE (class_id, store_name)` | | 同班店家名稱不可重複 |

#### ⑦ `menu_items`（店家常駐菜單品項）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 品項 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `store_id` | `UUID` | `NOT NULL REFERENCES stores(id) ON DELETE CASCADE` | 所屬店家 |
| `item_name` | `VARCHAR(120)` | `NOT NULL` | 品項名稱 |
| `base_price` | `INTEGER` | `NOT NULL CHECK (base_price >= 0)` | 基礎單價（整數元） |
| `is_vegetarian` | `BOOLEAN` | `NOT NULL DEFAULT false` | 素食標記 |
| `options_schema` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` | 客製選項陣列 `[{name, priceDelta, required, group}]` |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | 排序權重 |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | 是否供應中 |
| **索引與約束** | `INDEX idx_menu_items_store (class_id, store_id, is_active)` | | 加速點餐菜單載入 |

#### ⑧ `daily_menus`（每日內訂多廠商月菜單）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 紀錄 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `menu_date` | `DATE` | `NOT NULL` | 供餐日期（`YYYY-MM-DD`） |
| `vendor_name` | `VARCHAR(60)` | `NOT NULL` | 廠商名稱（如 `皇上皇`、`佳味`） |
| `item_name` | `VARCHAR(120)` | `NOT NULL` | 餐盒品項名稱 |
| `dish_desc` | `TEXT` | `NULL` | 當日配菜/主菜說明 |
| `price` | `INTEGER` | `NOT NULL CHECK (price >= 0)` | 單價 |
| **索引與約束** | `INDEX idx_daily_menus_date (class_id, menu_date)` | | 依日期或月份高效查詢 |

#### ⑨ `sessions`（訂餐場次主檔）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 場次 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `store_id` | `UUID` | `NOT NULL REFERENCES stores(id) ON DELETE RESTRICT` | 關聯店家 |
| `order_date` | `DATE` | `NOT NULL` | 用餐日期（`YYYY-MM-DD`） |
| `week_label` | `VARCHAR(10)` | `NOT NULL` | ISO 週別標籤（如 `2026-W48`） |
| `cutoff_time` | `TIMESTAMPTZ` | `NOT NULL` | 訂餐截止時間 |
| `is_open` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否已公布開放訂餐（`false` 為草稿） |
| `is_treat` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否為請客場次 |
| `treat_cap` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (treat_cap >= 0)` | 請客總預算上限（元） |
| `treat_used` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (treat_used >= 0)` | 已折抵請客額度（由 DB 原子維護） |
| `open_notified` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否已發送開放訂餐推播 |
| `cutoff_notified` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否已發送 1 小時前截止提醒推播 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |
| **索引與約束** | `INDEX idx_sessions_week_date (class_id, week_label, order_date)` | `INDEX idx_sessions_cron (is_open, cutoff_time)` | 加速週次資料夾查詢與排程掃描 |

---

### 3.3 訂單、帳務與核銷核心表

#### ⑩ `orders`（學生訂單主檔）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 訂單 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `session_id` | `UUID` | `NOT NULL REFERENCES sessions(id) ON DELETE RESTRICT` | 關聯場次 |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` | 訂購學生 ID |
| `items` | `JSONB` | `NOT NULL` | 訂購明細陣列 `[{menuItemId, itemName, qty, unitPrice, selectedOptions, subtotal}]` |
| `note` | `VARCHAR(120)` | `NOT NULL DEFAULT ''` | 訂單備註（上限 120 字） |
| `total_amount` | `INTEGER` | `NOT NULL CHECK (total_amount >= 0)` | 訂單原始總金額 |
| `treat_discount` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (treat_discount >= 0)` | 請客折抵金額 |
| `wallet_paid` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (wallet_paid >= 0)` | 儲值金已扣款金額 |
| `cash_paid` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (cash_paid >= 0)` | 現金已繳金額 |
| `payment_status` | `VARCHAR(20)` | `NOT NULL CHECK (payment_status IN ('Paid','PartiallyPaid','UnpaidCash','TreatFree'))` | 付款狀態 |
| `is_picked_up` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否已領取餐點 |
| `picked_up_at` | `TIMESTAMPTZ` | `NULL` | 領餐核銷時間 |
| `last_overdue_notified_at` | `TIMESTAMPTZ` | `NULL` | 上次欠費催繳推播時間 |
| `is_deleted` | `BOOLEAN` | `NOT NULL DEFAULT false` | 軟刪除標記（退單後保留稽核紀錄） |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 下單時間（FIFO 沖帳排序依據） |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 最後修改時間 |
| **索引與約束** | `INDEX idx_orders_session (class_id, session_id, is_deleted)` | `INDEX idx_orders_fifo_debt (class_id, user_id, created_at) WHERE is_deleted = false AND payment_status IN ('UnpaidCash','PartiallyPaid')` | 部分索引極速定位未結清欠款訂單 |

#### ⑪ `transactions`（不可變錢包與金流流水帳本）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 交易流水 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` | 異動對象學生 |
| `actor_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` | 執行操作者 ID |
| `order_id` | `UUID` | `NULL REFERENCES orders(id) ON DELETE SET NULL` | 關聯訂單（若適用） |
| `tx_type` | `VARCHAR(20)` | `NOT NULL CHECK (tx_type IN ('TopUp','WalletPay','CashSettle','PartialPay','Refund','ManualAdjust','TreatOffset'))` | 交易類型 |
| `amount_delta` | `INTEGER` | `NOT NULL` | 錢包餘額變動量（正數入帳、負數扣款、0 為純現金交易） |
| `cash_amount` | `INTEGER` | `NOT NULL DEFAULT 0` | 涉及實體現金金額 |
| `balance_after` | `INTEGER` | `NOT NULL` | 交易後錢包快照餘額 |
| `memo` | `TEXT` | `NOT NULL DEFAULT ''` | 交易摘要說明 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 交易時間 |
| **索引與約束** | `INDEX idx_tx_user_time (class_id, user_id, created_at DESC)` | | 加速個人與班級帳本分頁查詢 |

#### ⑫ `verification_tokens`（5 分鐘臨時取餐與繳費憑證）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 憑證 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | 憑證擁有者 |
| `session_id` | `UUID` | `NULL REFERENCES sessions(id) ON DELETE CASCADE` | 指定場次（選填） |
| `purpose` | `VARCHAR(16)` | `NOT NULL CHECK (purpose IN ('pickup','pay'))` | 憑證用途 |
| `pin_hash` | `CHAR(64)` | `NOT NULL` | 6 位數一次性 PIN 碼之 SHA-256 雜湊 |
| `is_used` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否已核銷（防止重放攻擊） |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | 過期時間（建立後 5 分鐘） |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |
| **索引與約束** | `INDEX idx_verify_pin (class_id, pin_hash, expires_at) WHERE is_used = false` | | 毫秒級核銷查詢 |

#### ⑬ `custom_debts`（同儕自訂欠費紀錄）
| 欄位名稱 | 資料型別 | 約束 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | 欠費紀錄 ID |
| `school_id` | `UUID` | `NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | 所屬學校 |
| `class_id` | `UUID` | `NOT NULL REFERENCES classes(id) ON DELETE CASCADE` | 所屬班級 |
| `creditor_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | 債權人（建立者，僅本人可標記已還款或刪除） |
| `debtor_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | 債務人 |
| `amount` | `INTEGER` | `NOT NULL CHECK (amount > 0)` | 欠款金額 |
| `reason` | `VARCHAR(120)` | `NOT NULL` | 事由說明 |
| `is_settled` | `BOOLEAN` | `NOT NULL DEFAULT false` | 是否已結清 |
| `settled_at` | `TIMESTAMPTZ` | `NULL` | 結清時間 |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | 建立時間 |

---

### 3.4 排程、值日生與班級協作表（共 10 張輔助表）

| 資料表名稱 | 核心欄位與型別 | 主外鍵與約束設計 | 業務用途 |
| :--- | :--- | :--- | :--- |
| **`recurring_schedules`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `store_id UUID FK`, `cutoff_hhmm VARCHAR(5)` | `UNIQUE (class_id, store_id)` | 每日固定店家規則（每小時排程自動展開未來 14 天場次並跳過放假日） |
| **`holidays`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `holiday_date DATE`, `reason VARCHAR(80)` | `UNIQUE (class_id, holiday_date)` | 班級放假日（自動跳過值日生輪值與固定店家展開） |
| **`duty_assignments`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `duty_date DATE`, `student_nos JSONB` | `UNIQUE (class_id, duty_date)` | 手動覆蓋特定日期之值日生座號陣列（優先於自動輪值算法） |
| **`store_votes`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `week_label VARCHAR(10)`, `user_id UUID FK`, `store_id UUID FK` | `UNIQUE (class_id, week_label, user_id, store_id)` | 下週店家許願投票（後端強制限制同週每人最多 3 票） |
| **`store_recommendations`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `user_id UUID FK`, `store_name VARCHAR(100)`, `reason TEXT`, `created_at TIMESTAMPTZ` | `INDEX (class_id, created_at DESC)` | 學生推薦新店家願望清單 |
| **`leave_requests`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `user_id UUID FK`, `leave_date DATE`, `reason VARCHAR(120)`, `status VARCHAR(16)`, `reviewed_by UUID FK` | `CHECK (status IN ('Pending','Approved','Rejected'))` | 請假申請（批准時原子呼叫 `fn_refund_order` 退掉當日所有未刪除訂單） |
| **`calendar_events`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `created_by UUID FK`, `event_date DATE`, `category VARCHAR(16)`, `title VARCHAR(100)`, `description TEXT`, `reminded BOOLEAN` | `CHECK (category IN ('考試','作業','活動','其他'))` | 班級行事曆（考試/作業於前一日 `08:00 UTC+8` 後自動發送全班推播） |
| **`calendar_event_logs`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK`, `event_id UUID`, `actor_id UUID FK`, `action VARCHAR(20)`, `snapshot JSONB`, `created_at TIMESTAMPTZ` | `INDEX (class_id, created_at DESC)` | 行事曆新增、修改、刪除完整稽核軌跡 |
| **`activity_logs`** | `id UUID PK`, `school_id UUID FK`, `class_id UUID FK NULL`, `actor_id UUID FK`, `action VARCHAR(60)`, `detail JSONB`, `created_at TIMESTAMPTZ` | `INDEX (school_id, class_id, created_at DESC)` | 平台與班級操作稽核日誌 |
| **`changelogs`** | `id UUID PK`, `version VARCHAR(24)`, `title VARCHAR(120)`, `notes TEXT`, `published_by UUID FK`, `created_at TIMESTAMPTZ` | `INDEX (created_at DESC)` | 全平台版本更新公告日誌 |

---

## 4. PostgreSQL 原子帳務 RPC 清單（`0002_atomic_ledger_rpcs.sql`）

所有涉及金流異動的操作皆封裝為 `SECURITY DEFINER` 函式，並強制核對 `p_school_id` 與 `p_class_id` 一致性：

1. **`fn_place_order_atomic`**：鎖定 `sessions` 與 `users`，計算請客折抵額度與錢包扣款，寫入 `orders` 與 `transactions`；支援修改既有訂單（先計算差額退補再更新）。
2. **`fn_refund_order_atomic`**：鎖定 `sessions`、`users` 與 `orders`，將 `wallet_paid` 退回錢包、`treat_discount` 退回場次 `treat_used`，標記 `is_deleted = true` 並寫入 `Refund` 流水。
3. **`fn_topup_atomic`**：鎖定 `users` 並依 `created_at ASC` 鎖定該生所有 `UnpaidCash` / `PartiallyPaid` 訂單，採 **FIFO 先進先出自動抵欠**，沖銷完所有舊欠款後，剩餘儲值金額才計入 `wallet_balance`。
4. **`fn_settle_cash_atomic`**：支援單筆訂單或指定多筆訂單（如整週結算）現金結清，更新 `cash_paid` 與 `payment_status = 'Paid'` 並寫入 `CashSettle` 流水。
5. **`fn_partial_pay_atomic`**：針對單筆未繳訂單登錄部分現金繳費，累加 `cash_paid` 並自動判斷轉為 `PartiallyPaid` 或 `Paid`。
6. **`fn_manual_balance_atomic`**：班級管理者對指定成員進行正負額度手動調帳，寫入 `ManualAdjust` 流水與強制原因備註。
7. **`fn_delete_session_and_refund_atomic`**：依照統一鎖序（`sessions` $\rightarrow$ `users` $\rightarrow$ `orders`）批次退還該場次所有未刪除訂單之儲值金，並安全刪除場次。