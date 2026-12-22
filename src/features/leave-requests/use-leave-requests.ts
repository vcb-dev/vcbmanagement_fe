import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { API_BASE_URL, apiClient, getApiErrorMessage } from '@/lib/api-client'
import type {
  ApproverOption,
  CreateLeaveRequestInput,
  LateQuota,
  LeaveNotifications,
  LeaveRequestDetail,
  LeaveRequestListParams,
  LeaveRequestOptions,
  LeaveRequestPage,
} from './leave-requests.types'

const KEY = ['leave-requests'] as const

function searchOf(params: LeaveRequestListParams): string {
  const search = new URLSearchParams()
  if (params.status) search.set('status', params.status)
  if (params.type) search.set('type', params.type)
  if (params.q?.trim()) search.set('q', params.q.trim())
  if (params.approver) search.set('approver', params.approver)
  search.set('page', String(params.page))
  return search.toString()
}

/** Đơn của chính mình. */
export function useMyLeaveRequests(params: LeaveRequestListParams) {
  return useQuery({
    queryKey: [...KEY, 'mine', params],
    queryFn: async () => {
      const res = await apiClient.get<{ data: LeaveRequestPage }>(`/leave-requests/me?${searchOf(params)}`)
      return res.data.data
    },
    placeholderData: keepPreviousData,
  })
}

/** Mọi đơn, cho người duyệt (leader, admin, quản lý, HR). */
export function useLeaveRequests(params: LeaveRequestListParams) {
  return useQuery({
    queryKey: [...KEY, 'all', params],
    queryFn: async () => {
      const res = await apiClient.get<{ data: LeaveRequestPage }>(`/leave-requests?${searchOf(params)}`)
      return res.data.data
    },
    placeholderData: keepPreviousData,
  })
}

export function useLeaveRequestDetail(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'detail', id],
    queryFn: async () => {
      const res = await apiClient.get<{ data: LeaveRequestDetail }>(`/leave-requests/${id}`)
      return res.data.data
    },
    enabled: Boolean(id),
  })
}

/**
 * Chuông thông báo: đơn chờ mình duyệt và kết quả đơn của mình chưa xem. Nằm dưới khoá chung của đơn xin phép nên
 * gửi / duyệt / rút đơn xong là tự làm mới.
 */
export const LEAVE_NOTIFICATIONS_KEY = [...KEY, 'notifications'] as const

export function useLeaveNotifications() {
  return useQuery({
    queryKey: LEAVE_NOTIFICATIONS_KEY,
    queryFn: async () => (await apiClient.get<{ data: LeaveNotifications }>('/leave-requests/notifications')).data.data,
    staleTime: 60_000,
    refetchInterval: 180_000,
    refetchOnWindowFocus: true,
  })
}

/** Bấm Đã xem kết quả đơn ở chuông (không truyền `ids` thì mọi kết quả chưa xem). */
export function useMarkLeaveResultsSeen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: ['leave-results-seen'],
    mutationFn: async (ids?: string[]) => (await apiClient.post('/leave-requests/notifications/seen', { ids })).data,
    onSuccess: (_data, ids) => {
      const seen = ids ? new Set(ids) : null
      queryClient.setQueryData<LeaveNotifications>(LEAVE_NOTIFICATIONS_KEY, (old) =>
        old ? { ...old, decided: seen ? old.decided.filter((d) => !seen.has(d.id)) : [] } : old,
      )
      void queryClient.invalidateQueries({ queryKey: LEAVE_NOTIFICATIONS_KEY })
    },
  })
}

/** Số đơn chờ duyệt, cho huy hiệu trên menu của người duyệt. */
export function useLeavePendingCount(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'pending-count'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: { pending: number; pendingForMe: number } }>('/leave-requests/pending-count')
      return res.data.data
    },
    enabled,
    staleTime: 30_000,
  })
}

/** Quỹ phút đi muộn có phép còn lại của chính mình trong tháng "YYYY-MM". Gửi đơn xong thì tự tải lại (cùng KEY). */
export function useLateQuota(month: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'late-quota', month],
    queryFn: async () => (await apiClient.get<{ data: LateQuota }>(`/leave-requests/late-quota?month=${month}`)).data.data,
    enabled: enabled && /^\d{4}-(0[1-9]|1[0-2])$/.test(month),
    staleTime: 30_000,
  })
}

/** Hình thức người dùng được gửi, và đơn nghỉ phép có tính cả Chủ nhật không (Kinh doanh). Máy chủ bản cũ thì như trước. */
export function useLeaveRequestOptions(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'options'],
    queryFn: async () => {
      try {
        return (await apiClient.get<{ data: LeaveRequestOptions }>('/leave-requests/options')).data.data
      } catch {
        return { offsiteAllowed: true, leaveIncludesSundays: false }
      }
    },
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useApprovers(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'approvers'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: ApproverOption[] }>('/leave-requests/approvers')
      return res.data.data
    },
    enabled,
    staleTime: 5 * 60_000,
  })
}

/** Link mở file đính kèm: BE chuyển hướng sang link R2 ký sẵn. */
export function attachmentUrl(requestId: string, attachmentId: string): string {
  return `${API_BASE_URL}/leave-requests/${requestId}/attachments/${attachmentId}`
}

/** Duyệt đơn làm đổi đi muộn, phép năm, công tháng: làm mới các màn đó. */
function useInvalidateAll() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: KEY })
    void queryClient.invalidateQueries({ queryKey: ['attendance', 'my-timesheet'] })
    void queryClient.invalidateQueries({ queryKey: ['attendance', 'full-time-timesheets'] })
    void queryClient.invalidateQueries({ queryKey: ['attendance', 'late-report'] })
    void queryClient.invalidateQueries({ queryKey: ['attendance', 'overview'] })
    void queryClient.invalidateQueries({ queryKey: ['attendance', 'board'] })
    void queryClient.invalidateQueries({ queryKey: ['annual-leaves'] })
  }
}

export function useCreateLeaveRequest() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async (input: CreateLeaveRequestInput) => {
      const form = new FormData()
      const { attachments, ...fields } = input
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined && value !== null) form.append(key, String(value))
      }
      for (const file of attachments) form.append('attachments', file)
      const res = await apiClient.post<{ message: string; data: LeaveRequestDetail }>('/leave-requests', form)
      return res.data
    },
    onSuccess: (data) => {
      toast.success(data.message)
      invalidate()
    },
  })
}

type Action = 'cancel' | 'approve' | 'reject'

export function useLeaveRequestAction() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async ({ id, action, note }: { id: string; action: Action; note?: string }) => {
      const res = await apiClient.post<{ message: string; data: LeaveRequestDetail }>(
        `/leave-requests/${id}/${action}`,
        action === 'cancel' ? undefined : { note: note?.trim() || undefined },
      )
      return res.data
    },
    onSuccess: (data) => {
      toast.success(data.message)
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}
