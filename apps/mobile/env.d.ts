/**
 * Expo 公開環境變數（EXPO_PUBLIC_*）型別宣告。
 * 這些變數由 Expo / Metro 於建置期注入 process.env。
 */
declare const process: {
  env: {
    EXPO_PUBLIC_API_URL?: string;
    EXPO_PUBLIC_SUPABASE_URL?: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
    [key: string]: string | undefined;
  };
};
