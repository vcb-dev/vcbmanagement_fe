import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { AdjustInput, AttendanceBoard, BoardDayDetail } from './attendance-board.types'

/** Tự tải lại theo chu kỳ để thấy lượt chấm công mới của mọi người. */
const REFRESH_MS = 30_000

/** `board`: quản lý xem mọi nhân sự (sửa được). `team`: trưởng nhóm chỉ xem nhóm mình. */
export type BoardScope = 'board' | 'team'
const basePath = (scope: BoardScope) => (scope === 'team' ? '/attendance/team' : '/attendance/board')

/** Key nằm dưới `attendance` để chấm công xong bảng tự tải lại. */
const boardKey = (month: string, scope: BoardScope) => ['attendance', 'board', scope, month] as const
const dayKey = (userId: string, date: string, scope: BoardScope) => ['attendance', 'board-day', scope, userId, date] as const

export function useAttendanceBoard(month: string, scope: BoardScope = 'board') {
  return useQuery({
    queryKey: boardKey(month, scope),
    queryFn: async () => {
      const res = await apiClient.get<{ data: AttendanceBoard }>(basePath(scope), { params: { month } })
      return res.data.data
    },
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
  })
}

export function useBoardDay(userId: string, date: string, scope: BoardScope = 'board') {
  return useQuery({
    queryKey: dayKey(userId, date, scope),
    queryFn: async () => {
      const res = await apiClient.get<{ data: BoardDayDetail }>(`${basePath(scope)}/${userId}/${date}`)
      return res.data.data
    },
  })
}

/**
 * Giờ bổ sung đổi công máy, đi muộn, thiếu chấm: tải lại bảng, chốt công tháng, đi muộn, công của tôi.
 * Chi tiết ngày vừa lưu đã có từ server nên không tải lại.
 */
async function applyDay(queryClient: QueryClient, detail: BoardDayDetail) {
  queryClient.setQueryData(dayKey(detail.user.id, detail.date, 'board'), detail)
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['attendance', 'board'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'daily'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'my-timesheet'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-timesheets'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'late-report'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'overview'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'today'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'month'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'recent'] }),
  ])
}

export function useAdjustDay() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, date, input }: { userId: string; date: string; input: AdjustInput }) => {
      const res = await apiClient.put<{ data: BoardDayDetail }>(`/attendance/board/${userId}/${date}`, input)
      return res.data.data
    },
    onSuccess: (detail) => applyDay(queryClient, detail),
  })
}

export function useRestoreDay() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, date }: { userId: string; date: string }) => {
      const res = await apiClient.delete<{ data: BoardDayDetail }>(`/attendance/board/${userId}/${date}/adjustment`)
      return res.data.data
    },
    onSuccess: (detail) => applyDay(queryClient, detail),
  })
}
