-- ============================================================================
-- 0002_ordering_and_ledger.sql
-- 店家、菜單、場次、訂單、帳務與核銷憑證資料表
-- 對應 SCHEMA.md §3.2 ⑥～⑨ 與 §3.3 ⑩～⑬
-- ============================================================================

-- ⑥ stores（店家資料夾主檔，含系統合併之「內訂」店家）
CREATE TABLE IF NOT EXISTS public.stores (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id          UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id           UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  store_name         VARCHAR(100) NOT NULL,
  phone              VARCHAR(40),
  note               TEXT,
  is_internal_merged BOOLEAN NOT NULL DEFAULT false,
  is_active          BOOLEAN NOT NULL DEFAULT true,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stores_class_name_uniq UNIQUE (class_id, store_name)
);

-- ⑦ menu_items（店家常駐菜單品項）
CREATE TABLE IF NOT EXISTS public.menu_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id      UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id       UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  store_id       UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  item_name      VARCHAR(120) NOT NULL,
  base_price     INTEGER NOT NULL CHECK (base_price >= 0),
  is_vegetarian  BOOLEAN NOT NULL DEFAULT false,
  options_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_store
  ON public.menu_items (class_id, store_id, is_active);

-- ⑧ daily_menus（每日內訂多廠商月菜單）
CREATE TABLE IF NOT EXISTS public.daily_menus (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id    UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  menu_date   DATE NOT NULL,
  vendor_name VARCHAR(60) NOT NULL,
  item_name   VARCHAR(120) NOT NULL,
  dish_desc   TEXT,
  price       INTEGER NOT NULL CHECK (price >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_menus_date
  ON public.daily_menus (class_id, menu_date);

-- ⑨ sessions（訂餐場次主檔）
CREATE TABLE IF NOT EXISTS public.sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id        UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id         UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  store_id         UUID NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  order_date       DATE NOT NULL,
  week_label       VARCHAR(10) NOT NULL,
  cutoff_time      TIMESTAMPTZ NOT NULL,
  is_open          BOOLEAN NOT NULL DEFAULT false,
  is_treat         BOOLEAN NOT NULL DEFAULT false,
  treat_cap        INTEGER NOT NULL DEFAULT 0 CHECK (treat_cap >= 0),
  treat_used       INTEGER NOT NULL DEFAULT 0 CHECK (treat_used >= 0),
  open_notified    BOOLEAN NOT NULL DEFAULT false,
  cutoff_notified  BOOLEAN NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_week_date
  ON public.sessions (class_id, week_label, order_date);

CREATE INDEX IF NOT EXISTS idx_sessions_cron
  ON public.sessions (is_open, cutoff_time);

-- ⑩ orders（學生訂單主檔）
CREATE TABLE IF NOT EXISTS public.orders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id                UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id                 UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  session_id               UUID NOT NULL REFERENCES public.sessions(id) ON DELETE RESTRICT,
  user_id                  UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  items                    JSONB NOT NULL,
  note                     VARCHAR(120) NOT NULL DEFAULT '',
  total_amount             INTEGER NOT NULL CHECK (total_amount >= 0),
  treat_discount           INTEGER NOT NULL DEFAULT 0 CHECK (treat_discount >= 0),
  wallet_paid              INTEGER NOT NULL DEFAULT 0 CHECK (wallet_paid >= 0),
  cash_paid                INTEGER NOT NULL DEFAULT 0 CHECK (cash_paid >= 0),
  payment_status           VARCHAR(20) NOT NULL
    CHECK (payment_status IN ('Paid', 'PartiallyPaid', 'UnpaidCash', 'TreatFree')),
  is_picked_up             BOOLEAN NOT NULL DEFAULT false,
  picked_up_at             TIMESTAMPTZ,
  last_overdue_notified_at TIMESTAMPTZ,
  is_deleted               BOOLEAN NOT NULL DEFAULT false,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_session
  ON public.orders (class_id, session_id, is_deleted);

-- 部分索引：極速定位未結清欠款訂單（FIFO 沖帳依據）
CREATE INDEX IF NOT EXISTS idx_orders_fifo_debt
  ON public.orders (class_id, user_id, created_at)
  WHERE is_deleted = false AND payment_status IN ('UnpaidCash', 'PartiallyPaid');

-- ⑪ transactions（不可變錢包與金流流水帳本）
CREATE TABLE IF NOT EXISTS public.transactions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id      UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  actor_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  order_id      UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  tx_type       VARCHAR(20) NOT NULL
    CHECK (tx_type IN ('TopUp', 'WalletPay', 'CashSettle', 'PartialPay', 'Refund', 'ManualAdjust', 'TreatOffset')),
  amount_delta  INTEGER NOT NULL,
  cash_amount   INTEGER NOT NULL DEFAULT 0,
  balance_after INTEGER NOT NULL,
  memo          TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tx_user_time
  ON public.transactions (class_id, user_id, created_at DESC);

-- ⑫ verification_tokens（5 分鐘臨時取餐與繳費憑證）
CREATE TABLE IF NOT EXISTS public.verification_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id   UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.sessions(id) ON DELETE CASCADE,
  purpose    VARCHAR(16) NOT NULL CHECK (purpose IN ('pickup', 'pay')),
  pin_hash   CHAR(64) NOT NULL,
  is_used    BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verify_pin
  ON public.verification_tokens (class_id, pin_hash, expires_at)
  WHERE is_used = false;

-- ⑬ custom_debts（同儕自訂欠費紀錄）
CREATE TABLE IF NOT EXISTS public.custom_debts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id    UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  creditor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  debtor_id   UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  amount      INTEGER NOT NULL CHECK (amount > 0),
  reason      VARCHAR(120) NOT NULL,
  is_settled  BOOLEAN NOT NULL DEFAULT false,
  settled_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_debts_debtor
  ON public.custom_debts (class_id, debtor_id, is_settled);

CREATE INDEX IF NOT EXISTS idx_custom_debts_creditor
  ON public.custom_debts (class_id, creditor_id, is_settled);
