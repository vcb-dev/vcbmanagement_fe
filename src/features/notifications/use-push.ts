import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'

export interface PushConfig {
  enabled: boolean
  publicKey: string | null
  /** Số thiết bị của tài khoản đang nhận thông báo. */
  devices: number
}

/** Mọi query thông báo; tự đăng ký xong thì làm mới cả nhóm. */
export const PUSH_KEY = ['notifications'] as const
const CONFIG_KEY = [...PUSH_KEY, 'push-config'] as const

export function usePushConfig(enabled = true) {
  return useQuery({
    queryKey: CONFIG_KEY,
    queryFn: async () => (await apiClient.get<{ data: PushConfig }>('/notifications/push-config')).data.data,
    staleTime: 5 * 60_000,
    enabled,
  })
}
