-- ============================================================================
-- 0003_social_and_logs.sql
-- 排程、值日生與班級協作輔助表
-- 對應 SCHEMA.md §3.4（共 10 張輔助表）
-- ============================================================================

-- recurring_schedules（每日固定店家排程規則）
CREATE TABLE IF NOT EXISTS public.recurring_schedules (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id     UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  store_id     UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  cutoff_hhmm  VARCHAR(5) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT recurring_schedules_class_store_uniq UNIQUE (class_id, store_id)
);

-- holidays（班級放假日設定）
CREATE TABLE IF NOT EXISTS public.holidays (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id     UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  holiday_date DATE NOT NULL,
  reason       VARCHAR(80) NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT holidays_class_date_uniq UNIQUE (class_id, holiday_date)
);

-- duty_assignments（值日生手動覆蓋排班）
CREATE TABLE IF NOT EXISTS public.duty_assignments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id    UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  duty_date   DATE NOT NULL,
  student_nos JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT duty_assignments_class_date_uniq UNIQUE (class_id, duty_date)
);

-- store_votes（下週店家許願投票，每人每週上限 3 票）
CREATE TABLE IF NOT EXISTS public.store_votes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id   UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  week_label VARCHAR(10) NOT NULL,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  store_id   UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT store_votes_uniq UNIQUE (class_id, week_label, user_id, store_id)
);

CREATE INDEX IF NOT EXISTS idx_store_votes_week
  ON public.store_votes (class_id, week_label, store_id);

-- store_recommendations（店家推薦清單）
CREATE TABLE IF NOT EXISTS public.store_recommendations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id   UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  store_name VARCHAR(100) NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_recommendations_class
  ON public.store_recommendations (class_id, created_at DESC);

-- leave_requests（請假申請與審核紀錄）
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id    UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  leave_date  DATE NOT NULL,
  reason      VARCHAR(120) NOT NULL,
  status      VARCHAR(16) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_class_date
  ON public.leave_requests (class_id, leave_date, status);

-- calendar_events（班級行事曆）
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id    UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_date  DATE NOT NULL,
  category    VARCHAR(16) NOT NULL
    CHECK (category IN ('考試', '作業', '活動', '其他')),
  title       VARCHAR(100) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  reminded    BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_class_date
  ON public.calendar_events (class_id, event_date);

-- calendar_event_logs（行事曆異動稽核軌跡）
CREATE TABLE IF NOT EXISTS public.calendar_event_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id   UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  event_id   UUID,
  actor_id   UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action     VARCHAR(20) NOT NULL,
  snapshot   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calendar_event_logs_class
  ON public.calendar_event_logs (class_id, created_at DESC);

-- activity_logs（平台與班級操作稽核日誌）
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id   UUID REFERENCES public.classes(id) ON DELETE CASCADE,
  actor_id   UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action     VARCHAR(60) NOT NULL,
  detail     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_tenant
  ON public.activity_logs (school_id, class_id, created_at DESC);

-- changelogs（全平台版本更新公告日誌）
CREATE TABLE IF NOT EXISTS public.changelogs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version      VARCHAR(24) NOT NULL,
  title        VARCHAR(120) NOT NULL,
  notes        TEXT NOT NULL DEFAULT '',
  published_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_changelogs_created
  ON public.changelogs (created_at DESC);
