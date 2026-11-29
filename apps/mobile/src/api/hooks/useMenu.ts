/**
 * 班級管理：常駐店家菜單、每日內訂月菜單 Hooks。
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../client';

export function useCatalog() {
  return useQuery<any>({
    queryKey: ['catalog'],
    queryFn: () => api.get('/menu/catalog'),
  });
}

export function useCreateStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { storeName: string; phone?: string | null; note?: string | null }) =>
      api.post('/menu/stores', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useDeleteStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (storeId: string) => api.delete(`/menu/stores/${storeId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useBatchImportItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { storeId: string; items: unknown[] }) => api.post('/menu/items/batch', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useDeleteMenuItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => api.delete(`/menu/items/${itemId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
}

export function useDailyMenus(month: string) {
  return useQuery<any>({
    queryKey: ['daily-menus', month],
    queryFn: () => api.get(`/menu/daily?month=${month}`),
  });
}

export function useImportDailyMenus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { items: unknown[] }) => api.post('/menu/daily/import', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['daily-menus'] }),
  });
}
