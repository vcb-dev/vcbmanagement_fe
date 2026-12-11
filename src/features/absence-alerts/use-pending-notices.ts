import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { PendingNotices } from './absence-alerts.types'

export const PENDING_NOTICES_KEY = ['absence-alerts', 'pending'] as const
/** Khoá của thao tác Đã nhận, để chuông không tự làm mới thêm lần nữa sau chính thao tác này. */
export const PENDING_ACK_KEY = ['pending-ack'] as const

/** Nhắc của chính mình và cảnh báo về nhân sự đang chờ bấm Đã nhận. Hỏi lại mỗi phút (vòng nhắc ở máy chủ chạy mỗi phút). */
export function usePendingNotices(enabled: boolean) {
  return useQuery({
    queryKey: PENDING_NOTICES_KEY,
    queryFn: async () => (await apiClient.get<{ data: PendingNotices }>('/absence-alerts/pending')).data.data,
    enabled,
    staleTime: 45_000,
    refetchInterval: 120_000,
    refetchOnWindowFocus: true,
  })
}

interface AcknowledgeInput {
  reminderIds?: string[]
  alertIds?: string[]
}

/** Bấm Đã nhận: bỏ ngay các dòng vừa xác nhận khỏi chuông thông báo, rồi hỏi lại máy chủ. */
export function useAcknowledgeNotices() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: PENDING_ACK_KEY,
    mutationFn: async (input: AcknowledgeInput) => (await apiClient.post('/absence-alerts/pending/acknowledge', input)).data,
    onSuccess: (_data, input) => {
      const reminders = new Set(input.reminderIds ?? [])
      const alerts = new Set(input.alertIds ?? [])
      queryClient.setQueryData<PendingNotices>(PENDING_NOTICES_KEY, (old) =>
        old
          ? { ...old, reminders: old.reminders.filter((r) => !reminders.has(r.id)), alerts: old.alerts.filter((a) => !alerts.has(a.id)) }
          : old,
      )
      void queryClient.invalidateQueries({ queryKey: PENDING_NOTICES_KEY })
    },
  })
}
