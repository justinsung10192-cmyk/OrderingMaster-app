/**
 * Supabase Service Role Client 封裝。
 * Service Role 預設繞過 RLS，所有租戶隔離由本 API 層與 SECURITY DEFINER RPC 強制。
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  // 於模組載入時即失敗，避免以未初始化狀態繼續執行。
  throw new Error('缺少環境變數：SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY');
}

export const supabase = createClient(url, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
