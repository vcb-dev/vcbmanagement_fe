import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { apiClient } from '@/lib/api-client'
import medal from './medal.webp'
import type { PerfectAttendanceNotice } from './perfect-attendance.types'

export const PERFECT_ATTENDANCE_NOTICES_KEY = ['perfect-attendance', 'notifications'] as const
export const PERFECT_ATTENDANCE_SEEN_KEY = ['perfect-attendance-seen'] as const

/** Thông báo đạt chuyên cần chưa xem. Mỗi tháng chỉ có đầu tháng nên hỏi lại thưa. */
export function usePerfectAttendanceNotices() {
  return useQuery({
    queryKey: PERFECT_ATTENDANCE_NOTICES_KEY,
    queryFn: async () => (await apiClient.get<{ data: PerfectAttendanceNotice[] }>('/perfect-attendance/notifications')).data.data,
    staleTime: 60_000,
    refetchInterval: 600_000,
    refetchOnWindowFocus: true,
  })
}

/** Bấm Đã xem (không truyền `ids` thì mọi thông báo chưa xem). */
export function useMarkPerfectAttendanceSeen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: PERFECT_ATTENDANCE_SEEN_KEY,
    mutationFn: async (ids?: string[]) => (await apiClient.post('/perfect-attendance/notifications/seen', { ids })).data,
    onSuccess: (_data, ids) => {
      const seen = ids ? new Set(ids) : null
      queryClient.setQueryData<PerfectAttendanceNotice[]>(PERFECT_ATTENDANCE_NOTICES_KEY, (old) =>
        seen ? old?.filter((n) => !seen.has(n.id)) : [],
      )
      void queryClient.invalidateQueries({ queryKey: PERFECT_ATTENDANCE_NOTICES_KEY })
    },
  })
}

/** Tải sẵn ảnh huy chương và font chữ tên để popup chúc mừng hiện đủ ngay lúc bấm xác nhận. */
export function usePreloadPerfectAttendance(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    new Image().src = medal
    void document.fonts?.load("600 32px 'Noto Serif Display'", 'Aạ').catch(() => undefined)
  }, [enabled])
}
