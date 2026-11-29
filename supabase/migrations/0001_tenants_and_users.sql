-- ============================================================================
-- 0001_tenants_and_users.sql
-- 租戶（schools, classes）、帳號與推播資料表
-- 對應 SCHEMA.md §3.1 ①～⑤
--
-- 說明：
--   * 所有業務資料表皆強制包含 school_id / class_id，以 (school_id, class_id, ...)
--     複合索引保障多校多班級查詢效能。
--   * RLS（Row Level Security）策略統一於 0007_rls_policies.sql 建立。
-- ============================================================================

-- 啟用 pgcrypto，提供 gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ① schools（學校主檔）
CREATE TABLE IF NOT EXISTS public.schools (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code VARCHAR(32)  NOT NULL UNIQUE,
  school_name VARCHAR(100) NOT NULL,
  is_active   BOOLEAN      NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ② classes（班級主檔與班級級設定）
CREATE TABLE IF NOT EXISTS public.classes (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id              UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_code             VARCHAR(32)  NOT NULL,
  class_name             VARCHAR(100) NOT NULL,
  pure_balance_mode      BOOLEAN      NOT NULL DEFAULT false,
  overdue_reminder_hours INTEGER      NOT NULL DEFAULT 24
    CHECK (overdue_reminder_hours IN (6, 12, 24)),
  ai_provider            VARCHAR(20)  NOT NULL DEFAULT 'gemini',
  ai_api_key_enc         TEXT,
  is_active              BOOLEAN      NOT NULL DEFAULT true,
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT classes_school_class_uniq UNIQUE (school_id, class_code)
);

-- ③ users（使用者帳號主檔）
CREATE TABLE IF NOT EXISTS public.users (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id            UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id             UUID REFERENCES public.classes(id) ON DELETE CASCADE,
  student_no           VARCHAR(20) NOT NULL,
  student_name         VARCHAR(60) NOT NULL,
  role                 VARCHAR(20) NOT NULL DEFAULT 'user'
    CHECK (role IN ('admin', 'class_admin', 'user')),
  password_hash        TEXT NOT NULL,
  password_salt        TEXT NOT NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT true,
  wallet_balance       INTEGER NOT NULL DEFAULT 0,
  duty_exempt          BOOLEAN NOT NULL DEFAULT false,
  is_disabled          BOOLEAN NOT NULL DEFAULT false,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_class_student_uniq UNIQUE (class_id, student_no)
);

CREATE INDEX IF NOT EXISTS idx_users_tenant_role
  ON public.users (school_id, class_id, role);

-- ④ auth_sessions（登入連線憑證，token 存 SHA-256 雜湊）
CREATE TABLE IF NOT EXISTS public.auth_sessions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user
  ON public.auth_sessions (user_id, expires_at);

-- ⑤ push_tokens（Expo 行動端推播裝置表）
CREATE TABLE IF NOT EXISTS public.push_tokens (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id       UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id        UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL UNIQUE,
  platform        VARCHAR(16) NOT NULL CHECK (platform IN ('ios', 'android')),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_class
  ON public.push_tokens (school_id, class_id);
