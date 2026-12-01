import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { User } from '@/features/auth/auth.types'
import { useAbsenceAlertSummary } from '@/features/absence-alerts/use-absence-alerts'
import { isAdminRole } from '@/lib/user-display'
import { ensureRegistration, keyBytes, pushSupport, saveOnServer, syncSubscription } from './push'
import { PUSH_KEY, usePushConfig } from './use-push'

/** Sự kiện được trình duyệt coi là người dùng tự tay thao tác (iPhone chỉ cho xin quyền thông báo trong lúc đó). */
const GESTURES = ['click', 'touchend'] as const

/**
 * Thông báo luôn bật, không có nút bật / tắt: ai sẽ nhận thông báo (được nhắc khi quên chấm công, là người quản lý của
 * ai đó, hoặc HR / admin) thì thiết bị tự đăng ký nhận thông báo.
 * - Đã cho phép thông báo: tự đăng ký (lại) mỗi lần mở app, không hỏi gì.
 * - Chưa hỏi: trình duyệt hỏi quyền ở lần chạm đầu tiên trên trang (giống xin quyền định vị); chọn Cho phép là xong.
 * - Đã chặn: không hỏi nữa. Mở lại quyền trong cài đặt trình duyệt hoặc điện thoại.
 */
export function AutoPush({ user }: { user: User }) {
  const queryClient = useQueryClient()
  const { data: summary } = useAbsenceAlertSummary()
  const eligible = !!summary && (summary.getsReminders || summary.managedCount > 0 || isAdminRole(user.role))
  const { data: config } = usePushConfig(eligible)
  const publicKey = config?.enabled ? config.publicKey : null

  useEffect(() => {
    if (!eligible || !publicKey || pushSupport() !== 'ok' || Notification.permission === 'denied') return
    let reg: ServiceWorkerRegistration | null = null
    let stopped = false
    const refresh = () => void queryClient.invalidateQueries({ queryKey: PUSH_KEY })

    const onGesture = () => {
      removeListeners()
      // Gọi ngay trong lúc chạm (không chờ gì trước) để trình duyệt cho hiện hộp hỏi quyền.
      const subscribed = reg
        ? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
        : Notification.requestPermission().then(async (permission) => {
            if (permission !== 'granted') return null
            const r = await ensureRegistration()
            return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
          })
      subscribed
        .then((sub) => sub && saveOnServer(sub))
        .catch(() => {
          // Người dùng không cho phép, hoặc trình duyệt từ chối: lần mở app sau hỏi lại nếu vẫn chưa chặn hẳn.
        })
        .finally(refresh)
    }
    const addListeners = () => GESTURES.forEach((e) => document.addEventListener(e, onGesture, { capture: true }))
    const removeListeners = () => GESTURES.forEach((e) => document.removeEventListener(e, onGesture, { capture: true }))

    if (Notification.permission === 'default') addListeners()
    ensureRegistration()
      .then(async (r) => {
        reg = r
        if (stopped || Notification.permission !== 'granted') return
        await syncSubscription(r, publicKey)
        refresh()
      })
      .catch(() => {
        // Đã cho phép mà đăng ký không được (mạng, khoá đổi…): chờ người dùng chạm để thử lại.
        if (!stopped && Notification.permission !== 'denied') addListeners()
      })

    return () => {
      stopped = true
      removeListeners()
    }
  }, [eligible, publicKey, queryClient])

  return null
}
