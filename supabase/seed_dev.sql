-- ============================================================================
-- seed_dev.sql
-- 開發環境範例資料（可重複執行，採固定 UUID 與 ON CONFLICT 確保冪等）
--
-- ⚠️ 密碼雜湊說明：
--   本系統使用 PBKDF2-SHA256 + 16-byte Hex Salt（實作於 Phase 3 之
--   apps/api/src/lib/crypto.ts）。下方使用者之 password_hash / password_salt
--   為佔位值，實際開發請以 crypto.ts 產生對應預設密碼「lunch1234」之雜湊後
--   替換，或於 API 首次啟動時由種子腳本重新產生。
-- ============================================================================

-- 1) 學校
INSERT INTO public.schools (id, school_code, school_name, is_active) VALUES
  ('00000000-0000-4000-8000-000000000001', 'TNSSH', '國立臺南第二高級中學', true)
ON CONFLICT (id) DO NOTHING;

-- 2) 班級
INSERT INTO public.classes (
  id, school_id, class_code, class_name,
  pure_balance_mode, overdue_reminder_hours, ai_provider, is_active
) VALUES (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  '201', '高二忠班', false, 24, 'gemini', true
)
ON CONFLICT (id) DO NOTHING;

-- 3) 使用者帳號
--   平台 admin（school_id / class_id 為 NULL）
INSERT INTO public.users (
  id, school_id, class_id, student_no, student_name, role,
  password_hash, password_salt, must_change_password, wallet_balance
) VALUES
  ('00000000-0000-4000-8000-000000000101', NULL, NULL, 'admin', '平台開發者', 'admin',
   'REPLACE_WITH_PBKDF2_SHA256_HASH', '00000000000000000000000000000000', false, 0)
ON CONFLICT (id) DO NOTHING;

--   班級管理者（class_admin）
INSERT INTO public.users (
  id, school_id, class_id, student_no, student_name, role,
  password_hash, password_salt, must_change_password, wallet_balance
) VALUES
  ('00000000-0000-4000-8000-000000000102',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000002',
   '01', '班代小隊長', 'class_admin',
   'REPLACE_WITH_PBKDF2_SHA256_HASH', '00000000000000000000000000000000', false, 500)
ON CONFLICT (id) DO NOTHING;

--   一般學生（user）
INSERT INTO public.users (
  id, school_id, class_id, student_no, student_name, role,
  password_hash, password_salt, must_change_password, wallet_balance
) VALUES
  ('00000000-0000-4000-8000-000000000103',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000002',
   '05', '王小明', 'user',
   'REPLACE_WITH_PBKDF2_SHA256_HASH', '00000000000000000000000000000000', true, 250),
  ('00000000-0000-4000-8000-000000000104',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000002',
   '06', '林小美', 'user',
   'REPLACE_WITH_PBKDF2_SHA256_HASH', '00000000000000000000000000000000', true, 300),
  ('00000000-0000-4000-8000-000000000105',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000002',
   '07', '陳大雄', 'user',
   'REPLACE_WITH_PBKDF2_SHA256_HASH', '00000000000000000000000000000000', true, 100)
ON CONFLICT (id) DO NOTHING;

-- 4) 常駐店家
INSERT INTO public.stores (
  id, school_id, class_id, store_name, phone, note, is_internal_merged, is_active
) VALUES (
  '00000000-0000-4000-8000-000000000201',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '五十嵐', '06-2000000', '滿 500 外送', false, true
)
ON CONFLICT (id) DO NOTHING;

-- 5) 菜單品項（含必選客製選項 schema）
INSERT INTO public.menu_items (
  id, school_id, class_id, store_id, item_name, base_price,
  is_vegetarian, options_schema, sort_order, is_active
) VALUES
  ('00000000-0000-4000-8000-000000000301',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000201',
   '四季春珍波椰', 45, true,
   '[
      {"name":"無糖","priceDelta":0,"required":true,"group":"甜度"},
      {"name":"微糖","priceDelta":0,"required":false,"group":"甜度"},
      {"name":"微冰","priceDelta":0,"required":true,"group":"冰量"},
      {"name":"大杯","priceDelta":10,"required":true,"group":"大小"}
    ]'::jsonb, 0, true)
ON CONFLICT (id) DO NOTHING;

-- 6) 範例訂餐場次（已公布、非請客）
INSERT INTO public.sessions (
  id, school_id, class_id, store_id, order_date, week_label,
  cutoff_time, is_open, is_treat, treat_cap, treat_used
) VALUES (
  '00000000-0000-4000-8000-000000000401',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000201',
  CURRENT_DATE + 1,
  to_char(CURRENT_DATE + 1, 'IYYY-"W"IW'),
  now() + interval '1 day',
  true, false, 0, 0
)
ON CONFLICT (id) DO NOTHING;
