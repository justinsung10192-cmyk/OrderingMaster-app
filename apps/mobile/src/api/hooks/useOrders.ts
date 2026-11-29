/**
 * 訂餐資料 Hooks（React Query）。
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../client';
import type { BootstrapData, Order } from '../types';

export function useBootstrap(week?: string) {
  return useQuery({
    queryKey: ['sessions', week],
    queryFn: () =>
      api.get<BootstrapData>(week ? `/sessions/bootstrap?week=${week}` : '/sessions/bootstrap'),
  });
}

export interface PlaceOrderPayload {
  sessionId: string;
  items: { menuItemId: string; qty: number; selectedOptions: { name: string; group: string }[] }[];
  note?: string;
  useWallet?: boolean;
}

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PlaceOrderPayload) => api.post<Order>('/orders', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
    },
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => api.delete(`/orders/${orderId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
    },
  });
}
