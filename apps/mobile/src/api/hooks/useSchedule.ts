/**
 * 班級管理：週排程、儀表板、放假日、固定店家、值日生 Hooks。
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../client';

export function useDashboard(date?: string) {
  return useQuery<any>({
    queryKey: ['dashboard', date],
    queryFn: () => api.get(date ? `/admin/dashboard?date=${date}` : '/admin/dashboard'),
  });
}

export function useSchedule(week?: string) {
  return useQuery<any>({
    queryKey: ['admin-schedule', week],
    queryFn: () => api.get(week ? `/admin/schedule?week=${week}` : '/admin/schedule'),
  });
}

export function useCreateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: unknown) => api.post('/admin/sessions', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function useDeleteSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api.delete(`/admin/sessions/${sessionId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function usePublishWeek() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (weekLabel: string) => api.post('/admin/schedule/publish-week', { weekLabel }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function useAddHoliday() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { date: string; reason?: string }) => api.post('/admin/holidays', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function useDeleteHoliday() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => api.delete(`/admin/holidays/${date}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function useAddRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { storeId: string; cutoffHhmm: string }) => api.post('/admin/recurring', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function useDeleteRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/admin/recurring/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-schedule'] }),
  });
}

export function useSetDuty() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { date: string; studentNos: string[] }) =>
      api.put(`/admin/duty/${payload.date}`, { studentNos: payload.studentNos }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dashboard'] }),
  });
}
