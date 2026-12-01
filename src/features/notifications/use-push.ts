import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import { currentSubscription, pushSupport, type PushSupport } from './push'

export interface PushConfig {
  enabled: boolean
  publicKey: string | null
  /** Số thiết bị của tài khoản đang nhận thông báo. */
  devices: number
}

/** Mọi query thông báo; tự đăng ký xong thì làm mới cả nhóm. */
export const PUSH_KEY = ['notifications'] as const
const CONFIG_KEY = [...PUSH_KEY, 'push-config'] as const
const SUBSCRIPTION_KEY = [...PUSH_KEY, 'subscription'] as const

export function usePushConfig(enabled = true) {
  return useQuery({
    queryKey: CONFIG_KEY,
    queryFn: async () => (await apiClient.get<{ data: PushConfig }>('/notifications/push-config')).data.data,
    staleTime: 5 * 60_000,
    enabled,
  })
}

/** Trạng thái thông báo trên thiết bị đang dùng (chỉ để hiển thị, không bật / tắt) và nút gửi thử. */
export function usePushStatus() {
  const [support] = useState<PushSupport>(() => pushSupport())
  const config = usePushConfig()
  const subscription = useQuery({
    queryKey: SUBSCRIPTION_KEY,
    queryFn: async () => !!(await currentSubscription()),
    enabled: support === 'ok',
  })

  const test = useMutation({
    mutationFn: async () => (await apiClient.post<{ message: string; data: { delivered: number } }>('/notifications/test')).data,
    onSuccess: (res) => (res.data.delivered > 0 ? toast.success(res.message) : toast.warning(res.message)),
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  return {
    support,
    serverEnabled: config.data?.enabled ?? null,
    devices: config.data?.devices ?? 0,
    /** null = đang kiểm tra. */
    subscribed: support === 'ok' ? (subscription.data ?? null) : false,
    permission: support === 'ok' ? Notification.permission : null,
    test,
  }
}
