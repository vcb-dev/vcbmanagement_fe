import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import type { LiveMonitorData, LiveReviewStatus } from './live-monitor.types'

const KEY = ['live-monitor'] as const

export function useLiveMonitor(month: string) {
  return useQuery({
    queryKey: [...KEY, month],
    queryFn: async () =>
      (await apiClient.get<{ data: LiveMonitorData }>(`/live-monitor?month=${month}`)).data.data,
  })
}

export function useLiveReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ attendanceId, status, note }: { attendanceId: string; status: LiveReviewStatus; note?: string }) =>
      (await apiClient.post(`/live-monitor/${attendanceId}/review`, { status, note })).data,
    onSuccess: () => {
      toast.success('Đã từ chối (giữ nguyên)')
      void qc.invalidateQueries({ queryKey: KEY })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}

export interface EditShiftPayload {
  attendanceId: string
  morningInAt?: string | null
  morningOutAt?: string | null
  afternoonInAt?: string | null
  afternoonOutAt?: string | null
  eveningInAt?: string | null
  eveningOutAt?: string | null
  note?: string
}

export function useLiveEdit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ attendanceId, ...body }: EditShiftPayload) =>
      (await apiClient.patch(`/live-monitor/${attendanceId}/edit`, body)).data,
    onSuccess: async () => {
      toast.success('Đã cập nhật giờ chấm công')
      await qc.invalidateQueries({ queryKey: KEY })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}
