/**
 * 錢包與核銷資料 Hooks（React Query）。
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../client';
import type { LedgerData, VerifyTokenResult } from '../types';

export function useWalletLedger() {
  return useQuery({
    queryKey: ['wallet'],
    queryFn: () => api.get<LedgerData>('/wallet/ledger'),
  });
}

export function useDebts() {
  return useQuery({
    queryKey: ['debts'],
    queryFn: () =>
      api.get<{ receivables: unknown[]; payables: unknown[] }>('/wallet/debts'),
  });
}

export function useCreateDebt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { debtorStudentNo: string; amount: number; reason: string }) =>
      api.post('/wallet/debts', payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['debts'] }),
  });
}

export function useSettleDebt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (debtId: string) => api.patch(`/wallet/debts/${debtId}/settle`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['debts'] }),
  });
}

export function useVerifyToken() {
  return useMutation({
    mutationFn: (payload: { purpose: 'pickup' | 'pay'; sessionId?: string }) =>
      api.post<VerifyTokenResult>('/verify/tokens', payload),
  });
}
