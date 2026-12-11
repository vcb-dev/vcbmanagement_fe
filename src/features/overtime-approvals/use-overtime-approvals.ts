import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { API_BASE_URL, apiClient, getApiErrorMessage } from '@/lib/api-client'
import type {
  OvertimeApproval,
  OvertimeApprovalListParams,
  OvertimeApprovalPage,
  OvertimeNotifications,
} from './overtime-approvals.types'

const KEY = ['overtime-approvals'] as const
export const OVERTIME_NOTIFICATIONS_KEY = [...KEY, 'notifications'] as const

/** Danh sách cho người duyệt (trưởng nhóm, quản lý, HR, admin). */
export function useOvertimeApprovals(params: OvertimeApprovalListParams) {
  return useQuery({
    queryKey: [...KEY, 'all', params],
    queryFn: async () => {
      const search = new URLSearchParams({ page: String(params.page) })
      if (params.status) search.set('status', params.status)
      if (params.q?.trim()) search.set('q', params.q.trim())
      if (params.approver) search.set('approver', params.approver)
      return (await apiClient.get<{ data: OvertimeApprovalPage }>(`/overtime-approvals?${search}`)).data.data
    },
    placeholderData: keepPreviousData,
  })
}

/** Tăng ca gửi duyệt của chính mình, 30 ngày gần nhất. */
export function useMyOvertimeApprovals(enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'mine'],
    queryFn: async () => (await apiClient.get<{ data: OvertimeApproval[] }>('/overtime-approvals/me')).data.data,
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })
}

export function useOvertimeNotifications() {
  return useQuery({
    queryKey: OVERTIME_NOTIFICATIONS_KEY,
    queryFn: async () => (await apiClient.get<{ data: OvertimeNotifications }>('/overtime-approvals/notifications')).data.data,
    staleTime: 60_000,
    refetchInterval: 180_000,
    refetchOnWindowFocus: true,
  })
}

/** Bấm Đã xem kết quả duyệt tăng ca ở chuông (không truyền `ids` thì mọi kết quả chưa xem). */
export function useMarkOvertimeResultsSeen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: ['overtime-results-seen'],
    mutationFn: async (ids?: string[]) => (await apiClient.post('/overtime-approvals/notifications/seen', { ids })).data,
    onSuccess: (_data, ids) => {
      const seen = ids ? new Set(ids) : null
      queryClient.setQueryData<OvertimeNotifications>(OVERTIME_NOTIFICATIONS_KEY, (old) =>
        old ? { ...old, decided: seen ? old.decided.filter((d) => !seen.has(d.id)) : [] } : old,
      )
      void queryClient.invalidateQueries({ queryKey: OVERTIME_NOTIFICATIONS_KEY })
    },
  })
}

/** Ảnh chấm vào / ra tăng ca: BE kiểm quyền rồi chuyển hướng sang link R2 ký sẵn. */
export function overtimePhotoUrl(id: string, slot: 'overtime_in' | 'overtime_out'): string {
  return `${API_BASE_URL}/overtime-approvals/${id}/photos/${slot}`
}

/** Duyệt / từ chối: giờ tăng ca ở màn Tăng ca, Chốt công tháng, Công của tôi đổi theo. */
export function useReviewOvertime() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, action, note }: { id: string; action: 'approve' | 'reject'; note?: string }) => {
      const res = await apiClient.post<{ message: string; data: OvertimeApproval }>(`/overtime-approvals/${id}/${action}`, {
        note: note?.trim() || undefined,
      })
      return res.data
    },
    onSuccess: (data) => {
      toast.success(data.message)
      void queryClient.invalidateQueries({ queryKey: KEY })
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-overtimes'] })
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-overtime-report'] })
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-timesheets'] })
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'my-timesheet'] })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}
