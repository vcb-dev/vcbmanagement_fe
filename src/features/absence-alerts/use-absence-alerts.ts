import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import type { AbsenceAlertDay, AbsenceAlertSummary } from './absence-alerts.types'

/** Có cần trang cảnh báo không: quản lý / HR / admin, hoặc đang là người quản lý của ai đó. */
export function useAbsenceAlertSummary(enabled = true) {
  return useQuery({
    queryKey: ['absence-alerts', 'summary'],
    queryFn: async () => (await apiClient.get<{ data: AbsenceAlertSummary }>('/absence-alerts/summary')).data.data,
    staleTime: 5 * 60_000,
    enabled,
  })
}

export function canSeeAbsenceAlerts(summary: AbsenceAlertSummary | undefined): boolean {
  return !!summary && (summary.seesAll || summary.managedCount > 0)
}

/** Cảnh báo của một ngày; hôm nay thì tải lại mỗi phút để thấy ai vừa chấm công. */
export function useAbsenceAlerts(date: string, live: boolean) {
  return useQuery({
    queryKey: ['absence-alerts', 'day', date],
    queryFn: async () =>
      (await apiClient.get<{ data: AbsenceAlertDay }>('/absence-alerts', { params: { date } })).data.data,
    refetchInterval: live ? 60_000 : false,
  })
}

/** Xác nhận một cảnh báo (`id`) hoặc mọi cảnh báo chưa xác nhận của ngày `date`: thôi nhắc lại mỗi 10 phút. */
export function useAcknowledgeAlerts(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id?: string) =>
      (
        await (id
          ? apiClient.post<{ message: string }>(`/absence-alerts/${id}/acknowledge`)
          : apiClient.post<{ message: string }>('/absence-alerts/acknowledge', undefined, { params: { date } }))
      ).data,
    onSuccess: (res) => {
      toast.success(res.message)
      void queryClient.invalidateQueries({ queryKey: ['absence-alerts', 'day', date] })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}
