import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { AbsenceAlertSummary } from './absence-alerts.types'

/** Ai được nhắc chấm công, hoặc đang quản lý người khác: dùng để tự đăng ký thông báo. */
export function useAbsenceAlertSummary(enabled = true) {
  return useQuery({
    queryKey: ['absence-alerts', 'summary'],
    queryFn: async () => (await apiClient.get<{ data: AbsenceAlertSummary }>('/absence-alerts/summary')).data.data,
    staleTime: 5 * 60_000,
    enabled,
  })
}
