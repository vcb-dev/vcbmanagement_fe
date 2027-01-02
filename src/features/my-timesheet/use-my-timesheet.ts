import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { ConfirmationStatus, MyTimesheet } from './my-timesheet.types'

/** Key nằm dưới `attendance` để chấm công xong số liệu tháng tự tải lại. */
export function useMyTimesheet(month: string) {
  return useQuery({
    queryKey: ['attendance', 'my-timesheet', month],
    queryFn: async () => {
      const res = await apiClient.get<{ data: MyTimesheet }>('/timesheets/me', { params: { month } })
      return res.data.data
    },
    placeholderData: (prev) => prev,
    staleTime: 60_000,
  })
}

/**
 * Xác nhận công tháng của chính mình. Lỗi (vd số vừa đổi) cũng tải lại để thấy số mới nhất.
 * `onConfirmed` chạy ngay khi máy chủ nhận, trước lúc tải lại: tải xong thì nút xác nhận biến mất, callback truyền ở `mutate`
 * không còn được gọi.
 */
export function useConfirmMyTimesheet(onConfirmed: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { month: string; version: string }) => {
      const res = await apiClient.post<{ data: { status: ConfirmationStatus; confirmedAt: string } }>(
        '/timesheets/me/confirm',
        input,
      )
      return res.data.data
    },
    onSuccess: onConfirmed,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['attendance', 'my-timesheet'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-timesheets'] }),
      ]),
  })
}
