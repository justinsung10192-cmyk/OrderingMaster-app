-- ============================================================================
-- 0007_rls_policies.sql
-- 為全部 23 張資料表啟用 Row Level Security，並建立多租戶隔離策略。
--
-- 隔離原則：
--   * admin       ：全平台跨校跨班（無範圍限制）。
--   * class_admin ：僅限所屬單一班級（school_id + class_id 鎖定）。
--   * user        ：僅限所屬班級之共享資源，以及個人資料 / 個人訂單。
--
-- 備註：Hono API 使用 Supabase Service Role Key（預設繞過 RLS）執行自身
--       auth 邏輯；本檔案之 RLS 主要服務於 Supabase Realtime 與直接客戶端
--       存取，做為資料庫層的最後一道跨班級存取防線。身份來源採用 Supabase
--       Auth 之 auth.uid()。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 輔助函式：目前登入者身份與租戶範圍
-- ----------------------------------------------------------------------------

-- 目前登入使用者 UUID
CREATE OR REPLACE FUNCTION public.auth_uid()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT auth.uid();
$$;

-- 目前登入使用者 role（未登入或查無使用者時預設 'user'，等同無權限）
CREATE OR REPLACE FUNCTION public.auth_role()
RETURNS text
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(
    (SELECT role FROM public.users WHERE id = auth.uid()),
    'user'
  );
$$;

-- 目前登入使用者的 school_id
CREATE OR REPLACE FUNCTION public.auth_school_id()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT school_id FROM public.users WHERE id = auth.uid();
$$;

-- 目前登入使用者的 class_id
CREATE OR REPLACE FUNCTION public.auth_class_id()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT class_id FROM public.users WHERE id = auth.uid();
$$;

-- 是否為平台 admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
     WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 是否為班級管理者 class_admin
CREATE OR REPLACE FUNCTION public.is_class_admin()
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
     WHERE id = auth.uid() AND role = 'class_admin'
  );
$$;

-- 是否可存取指定班級（admin 全開；其餘限所屬班級）
CREATE OR REPLACE FUNCTION public.can_access_class(p_school_id uuid, p_class_id uuid)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT public.is_admin()
      OR (p_school_id = public.auth_school_id()
          AND p_class_id = public.auth_class_id());
$$;

-- 是否可管理指定班級（admin 全開；class_admin 限所屬班級）
CREATE OR REPLACE FUNCTION public.can_manage_class(p_school_id uuid, p_class_id uuid)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT public.is_admin()
      OR (public.is_class_admin()
          AND p_school_id = public.auth_school_id()
          AND p_class_id = public.auth_class_id());
$$;

-- ----------------------------------------------------------------------------
-- 啟用 RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.schools                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_tokens            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_menus            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_tokens    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_debts           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_schedules    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duty_assignments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_votes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_recommendations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_event_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.changelogs             ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- schools / classes：租戶主檔
-- ----------------------------------------------------------------------------
CREATE POLICY schools_select ON public.schools
  FOR SELECT USING (public.is_admin() OR id = public.auth_school_id());
CREATE POLICY schools_all_admin ON public.schools
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY classes_select ON public.classes
  FOR SELECT USING (public.is_admin() OR id = public.auth_class_id());
CREATE POLICY classes_all_admin ON public.classes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY classes_update_class_admin ON public.classes
  FOR UPDATE USING (public.can_manage_class(school_id, id))
  WITH CHECK (public.can_manage_class(school_id, id));

-- ----------------------------------------------------------------------------
-- users：帳號主檔
-- ----------------------------------------------------------------------------
CREATE POLICY users_select ON public.users
  FOR SELECT USING (
    public.is_admin()
    OR id = public.auth_uid()
    OR (class_id IS NOT NULL AND class_id = public.auth_class_id())
  );
CREATE POLICY users_update_self ON public.users
  FOR UPDATE USING (id = public.auth_uid())
  WITH CHECK (id = public.auth_uid());
CREATE POLICY users_manage_class_admin ON public.users
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

-- ----------------------------------------------------------------------------
-- auth_sessions：僅本人或 admin 可見
-- ----------------------------------------------------------------------------
CREATE POLICY auth_sessions_select ON public.auth_sessions
  FOR SELECT USING (public.is_admin() OR user_id = public.auth_uid());
CREATE POLICY auth_sessions_delete_own ON public.auth_sessions
  FOR DELETE USING (public.is_admin() OR user_id = public.auth_uid());

-- ----------------------------------------------------------------------------
-- push_tokens：本人管理、班級管理者可查看
-- ----------------------------------------------------------------------------
CREATE POLICY push_tokens_select ON public.push_tokens
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY push_tokens_insert_own ON public.push_tokens
  FOR INSERT WITH CHECK (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id));
CREATE POLICY push_tokens_delete_own ON public.push_tokens
  FOR DELETE USING (user_id = public.auth_uid() OR public.can_manage_class(school_id, class_id));

-- ----------------------------------------------------------------------------
-- 班級共享資源（讀取：全班成員；寫入：class_admin / admin）
-- stores, menu_items, daily_menus, sessions, recurring_schedules, holidays,
-- duty_assignments, calendar_events
-- ----------------------------------------------------------------------------
CREATE POLICY stores_select ON public.stores
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY stores_manage ON public.stores
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY menu_items_select ON public.menu_items
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY menu_items_manage ON public.menu_items
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY daily_menus_select ON public.daily_menus
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY daily_menus_manage ON public.daily_menus
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY sessions_select ON public.sessions
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY sessions_manage ON public.sessions
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY recurring_schedules_select ON public.recurring_schedules
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY recurring_schedules_manage ON public.recurring_schedules
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY holidays_select ON public.holidays
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY holidays_manage ON public.holidays
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY duty_assignments_select ON public.duty_assignments
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY duty_assignments_manage ON public.duty_assignments
  FOR ALL USING (public.can_manage_class(school_id, class_id))
  WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY calendar_events_select ON public.calendar_events
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY calendar_events_insert ON public.calendar_events
  FOR INSERT WITH CHECK (public.can_access_class(school_id, class_id));
CREATE POLICY calendar_events_update ON public.calendar_events
  FOR UPDATE USING (
    public.can_manage_class(school_id, class_id)
    OR created_by = public.auth_uid()
  );
CREATE POLICY calendar_events_delete ON public.calendar_events
  FOR DELETE USING (
    public.can_manage_class(school_id, class_id)
    OR created_by = public.auth_uid()
  );

-- ----------------------------------------------------------------------------
-- 個人資源（讀取：本人 + 班級管理者；寫入：本人 / 班級管理者）
-- orders, transactions, verification_tokens, custom_debts, leave_requests,
-- store_votes, store_recommendations
-- ----------------------------------------------------------------------------
CREATE POLICY orders_select ON public.orders
  FOR SELECT USING (
    public.can_manage_class(school_id, class_id)
    OR (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id))
  );
CREATE POLICY orders_insert_own ON public.orders
  FOR INSERT WITH CHECK (user_id = public.auth_uid());
CREATE POLICY orders_update_own ON public.orders
  FOR UPDATE USING (
    public.can_manage_class(school_id, class_id)
    OR (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id))
  );
CREATE POLICY orders_delete_own ON public.orders
  FOR DELETE USING (
    public.can_manage_class(school_id, class_id)
    OR (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id))
  );

CREATE POLICY transactions_select ON public.transactions
  FOR SELECT USING (
    public.can_manage_class(school_id, class_id)
    OR (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id))
  );

CREATE POLICY verification_tokens_select ON public.verification_tokens
  FOR SELECT USING (
    public.can_manage_class(school_id, class_id)
    OR (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id))
  );
CREATE POLICY verification_tokens_insert_own ON public.verification_tokens
  FOR INSERT WITH CHECK (user_id = public.auth_uid());
CREATE POLICY verification_tokens_update_used ON public.verification_tokens
  FOR UPDATE USING (public.can_manage_class(school_id, class_id));

CREATE POLICY custom_debts_select ON public.custom_debts
  FOR SELECT USING (
    public.can_manage_class(school_id, class_id)
    OR (creditor_id = public.auth_uid() OR debtor_id = public.auth_uid())
  );
CREATE POLICY custom_debts_insert ON public.custom_debts
  FOR INSERT WITH CHECK (creditor_id = public.auth_uid());
CREATE POLICY custom_debts_update ON public.custom_debts
  FOR UPDATE USING (
    creditor_id = public.auth_uid() OR public.can_manage_class(school_id, class_id)
  );
CREATE POLICY custom_debts_delete ON public.custom_debts
  FOR DELETE USING (creditor_id = public.auth_uid());

CREATE POLICY leave_requests_select ON public.leave_requests
  FOR SELECT USING (
    public.can_manage_class(school_id, class_id)
    OR (user_id = public.auth_uid() AND public.can_access_class(school_id, class_id))
  );
CREATE POLICY leave_requests_insert_own ON public.leave_requests
  FOR INSERT WITH CHECK (user_id = public.auth_uid());
CREATE POLICY leave_requests_update_admin ON public.leave_requests
  FOR UPDATE USING (public.can_manage_class(school_id, class_id));

CREATE POLICY store_votes_select ON public.store_votes
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY store_votes_insert_own ON public.store_votes
  FOR INSERT WITH CHECK (user_id = public.auth_uid());
CREATE POLICY store_votes_delete_own ON public.store_votes
  FOR DELETE USING (user_id = public.auth_uid());

CREATE POLICY store_recommendations_select ON public.store_recommendations
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY store_recommendations_insert_own ON public.store_recommendations
  FOR INSERT WITH CHECK (user_id = public.auth_uid());
CREATE POLICY store_recommendations_delete ON public.store_recommendations
  FOR DELETE USING (user_id = public.auth_uid() OR public.can_manage_class(school_id, class_id));

-- ----------------------------------------------------------------------------
-- 稽核與公告
-- calendar_event_logs, activity_logs, changelogs
-- ----------------------------------------------------------------------------
CREATE POLICY calendar_event_logs_select ON public.calendar_event_logs
  FOR SELECT USING (public.can_access_class(school_id, class_id));
CREATE POLICY calendar_event_logs_insert ON public.calendar_event_logs
  FOR INSERT WITH CHECK (public.can_manage_class(school_id, class_id));

CREATE POLICY activity_logs_select ON public.activity_logs
  FOR SELECT USING (
    public.is_admin()
    OR (class_id IS NOT NULL AND class_id = public.auth_class_id())
  );
CREATE POLICY activity_logs_insert ON public.activity_logs
  FOR INSERT WITH CHECK (
    public.is_admin() OR public.can_manage_class(school_id, class_id)
  );

CREATE POLICY changelogs_select ON public.changelogs
  FOR SELECT USING (public.auth_uid() IS NOT NULL);
CREATE POLICY changelogs_all_admin ON public.changelogs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
