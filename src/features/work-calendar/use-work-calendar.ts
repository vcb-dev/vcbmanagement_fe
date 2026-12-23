import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { CalendarDayInput, WorkCalendar } from './work-calendar.types'

const calendarKey = (month: string) => ['work-calendar', month] as const

export function useWorkCalendar(month: string) {
  return useQuery({
    queryKey: calendarKey(month),
    queryFn: async () => {
      const res = await apiClient.get<{ data: WorkCalendar }>('/work-calendar', { params: { month } })
      return res.data.data
    },
  })
}

/**
 * Lưu lịch của tháng. Công chuẩn và tăng ca Chủ nhật trên các màn công đổi theo nên tải lại các màn đó; Chủ nhật làm bù
 * cho ngày tháng khác thì lịch và công tháng đó cũng đổi, nên tải lại mọi tháng. Bảng chấm công, Đi muộn, Tổng quan tính
 * theo lịch ngày nghỉ và Chủ nhật làm bù nên cũng tải lại. Đơn xin phép tính Chủ nhật làm bù như ngày thường nên tải lại
 * cả tuỳ chọn của form đơn.
 */
export function useSaveWorkCalendar(month: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (days: CalendarDayInput[]) => {
      const res = await apiClient.put<{ data: WorkCalendar }>('/work-calendar', { month, days })
      return res.data.data
    },
    onSuccess: (calendar) => {
      queryClient.setQueryData(calendarKey(month), calendar)
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['work-calendar'], predicate: (q) => q.queryKey[1] !== month }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-timesheets'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-overtime-report'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'my-timesheet'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'board'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'late-report'] }),
        queryClient.invalidateQueries({ queryKey: ['attendance', 'overview'] }),
        queryClient.invalidateQueries({ queryKey: ['leave-requests', 'options'] }),
      ])
    },
  })
}
