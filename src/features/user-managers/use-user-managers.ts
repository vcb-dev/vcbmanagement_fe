import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import type { ManagerSyncStatus, UserManagerInput, UserManagerLink } from './user-managers.types'

const KEY = ['user-managers'] as const
const SYNC_KEY = ['user-managers', 'sync'] as const

export function useUserManagers(enabled = true) {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await apiClient.get<{ data: UserManagerLink[] }>('/user-managers')).data.data,
    enabled,
  })
}

/** Lỗi lưu hiện ngay trong form nên không cần toast. */
export function useUpdateUserManager() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, input }: { userId: string; input: UserManagerInput }) =>
      (await apiClient.put<{ data: UserManagerLink }>(`/user-managers/${userId}`, input)).data.data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KEY })
      void queryClient.invalidateQueries({ queryKey: ['absence-alerts', 'summary'] })
    },
  })
}

/** Tiến độ đọc người quản lý từ HRM; đang chạy thì hỏi lại mỗi 2 giây, xong thì tải lại danh sách. */
export function useManagerSync(enabled: boolean) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: SYNC_KEY,
    queryFn: async () => {
      const status = (await apiClient.get<{ data: ManagerSyncStatus }>('/user-managers/sync')).data.data
      const before = queryClient.getQueryData<ManagerSyncStatus>(SYNC_KEY)
      if (before?.running && !status.running) {
        void queryClient.invalidateQueries({ queryKey: KEY })
        void queryClient.invalidateQueries({ queryKey: ['absence-alerts', 'summary'] })
        if (status.error) toast.error(status.error)
        else toast.success(`Đã đọc người quản lý của ${status.done} nhân sự, ${status.changed} người đổi`)
      }
      return status
    },
    enabled,
    refetchInterval: (q) => (q.state.data?.running ? 2_000 : false),
  })
}

export function useStartManagerSync() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => (await apiClient.post<{ data: ManagerSyncStatus }>('/user-managers/sync')).data.data,
    onSuccess: (status) => queryClient.setQueryData(SYNC_KEY, status),
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}
