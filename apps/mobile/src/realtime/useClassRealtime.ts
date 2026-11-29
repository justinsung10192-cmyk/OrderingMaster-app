/**
 * 生命週期感知即時同步（ARCHITECTURE.md §4.4）。
 * 監聽目前班級的 sessions / orders 變更，前景時訂閱、背景時斷線，
 * 收到變更後 invalidate 對應 React Query 快取。
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export function useClassRealtime(classId: string | null): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!classId || !supabaseUrl || !supabaseAnonKey) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;

    const subscribe = (): void => {
      channel = supabase
        .channel(`class:${classId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'sessions', filter: `class_id=eq.${classId}` },
          () => {
            queryClient.invalidateQueries({ queryKey: ['sessions'] });
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders', filter: `class_id=eq.${classId}` },
          () => {
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            queryClient.invalidateQueries({ queryKey: ['wallet'] });
          },
        )
        .subscribe();
    };

    if (AppState.currentState === 'active') {
      subscribe();
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (!channel) subscribe();
      } else {
        if (channel) {
          supabase.removeChannel(channel);
          channel = null;
        }
      }
    });

    return () => {
      subscription.remove();
      if (channel) supabase.removeChannel(channel);
    };
  }, [classId, queryClient]);
}
