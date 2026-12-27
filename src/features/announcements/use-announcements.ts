import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { UserRole } from '@/features/auth/auth.types'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import type { AnnouncementEditInput, AnnouncementInput, AnnouncementRecipient, MyAnnouncement, SentAnnouncementPage } from './announcements.types'

const KEY = ['announcements'] as const
export const MY_ANNOUNCEMENTS_KEY = [...KEY, 'mine'] as const
/** Khoá của thao tác Đã nhận, để chuông không tự làm mới thêm lần nữa sau chính thao tác này. */
export const ANNOUNCEMENT_ACK_KEY = ['announcement-ack'] as const

/** Thông báo của mình: chưa nhận trước, rồi các thông báo đã nhận gần nhất. Có thông báo đẩy mới thì chuông tự hỏi lại ngay. */
export function useMyAnnouncements() {
  return useQuery({
    queryKey: MY_ANNOUNCEMENTS_KEY,
    queryFn: async () => (await apiClient.get<{ data: MyAnnouncement[] }>('/announcements/mine')).data.data,
    staleTime: 60_000,
    refetchInterval: 180_000,
    refetchOnWindowFocus: true,
  })
}

/**
 * Bấm Đã nhận: đánh dấu ngay trong danh sách (mở khoá nút chấm công), rồi hỏi lại máy chủ. Gửi kèm bản đang xem (`editedAt`):
 * admin vừa sửa mà app chưa tải lại thì máy chủ từ chối, danh sách tự tải lại để đọc nội dung mới.
 */
export function useAcknowledgeAnnouncement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: ANNOUNCEMENT_ACK_KEY,
    mutationFn: async ({ id, editedAt }: Pick<MyAnnouncement, 'id' | 'editedAt'>) =>
      (await apiClient.post(`/announcements/${id}/acknowledge`, { editedAt })).data,
    onSuccess: (_data, { id }) => {
      const at = new Date().toISOString()
      queryClient.setQueryData<MyAnnouncement[]>(MY_ANNOUNCEMENTS_KEY, (old) =>
        old?.map((a) => (a.id === id && !a.acknowledgedAt ? { ...a, acknowledgedAt: at } : a)),
      )
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

/** Các thông báo đã gửi (admin). */
export function useSentAnnouncements(page: number) {
  return useQuery({
    queryKey: [...KEY, 'sent', page],
    queryFn: async () => (await apiClient.get<{ data: SentAnnouncementPage }>('/announcements', { params: { page } })).data.data,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })
}

/** Số tài khoản đang hoạt động theo vai trò (admin). */
export function useAnnouncementAudience(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, 'audience'],
    queryFn: async () => (await apiClient.get<{ data: Record<UserRole, number> }>('/announcements/audience')).data.data,
    enabled,
  })
}

export function useAnnouncementRecipients(id: string | null) {
  return useQuery({
    queryKey: [...KEY, 'recipients', id],
    queryFn: async () => (await apiClient.get<{ data: AnnouncementRecipient[] }>(`/announcements/${id}/recipients`)).data.data,
    enabled: !!id,
  })
}

export function useCreateAnnouncement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: AnnouncementInput) => (await apiClient.post<{ message: string }>('/announcements', input)).data,
    onSuccess: (data) => {
      toast.success(data.message)
      void queryClient.invalidateQueries({ queryKey: KEY })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}

export function useUpdateAnnouncement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: AnnouncementEditInput & { id: string }) =>
      (await apiClient.patch<{ message: string }>(`/announcements/${id}`, input)).data,
    onSuccess: (data) => toast.success(data.message),
    onError: (err) => toast.error(getApiErrorMessage(err)),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

export function useRevokeAnnouncement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.delete<{ message: string }>(`/announcements/${id}`)).data,
    onSuccess: (data) => toast.success(data.message),
    onError: (err) => toast.error(getApiErrorMessage(err)),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
