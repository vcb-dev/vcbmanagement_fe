import { apiClient } from '@/lib/api-client'

/** Service worker chỉ nhận thông báo, không cache (public/push-sw.js). index.html không gỡ file này. */
export const PUSH_SW_URL = '/push-sw.js'

/**
 * - ok: nhận được thông báo.
 * - ios-install: iPhone / iPad chỉ nhận thông báo khi đã thêm app vào màn hình chính (iOS 16.4 trở lên).
 * - insecure: trang không chạy HTTPS (trừ localhost) nên trình duyệt không cho đăng ký.
 * - unsupported: trình duyệt không hỗ trợ.
 */
export type PushSupport = 'ok' | 'ios-install' | 'insecure' | 'unsupported'

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  )
}

export function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported'
  if (isIos() && !isStandalone()) return 'ios-install'
  if (!window.isSecureContext) return 'insecure'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'ok'
}

export function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

function sameKey(sub: PushSubscription, publicKey: string): boolean {
  const current = sub.options.applicationServerKey
  if (!current) return false
  const a = new Uint8Array(current)
  const b = keyBytes(publicKey)
  return a.length === b.length && a.every((v, i) => v === b[i])
}

async function existingRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined
  const reg = await navigator.serviceWorker.getRegistration('/')
  const script = reg?.active?.scriptURL ?? reg?.waiting?.scriptURL ?? reg?.installing?.scriptURL ?? ''
  return script.endsWith(PUSH_SW_URL) ? reg : undefined
}

/** Service worker nhận thông báo, đăng ký nếu chưa có. */
export async function ensureRegistration(): Promise<ServiceWorkerRegistration> {
  const reg = (await existingRegistration()) ?? (await navigator.serviceWorker.register(PUSH_SW_URL, { scope: '/' }))
  await navigator.serviceWorker.ready
  return reg
}

/** Thiết bị này đang nhận thông báo (đã cho phép và còn đăng ký với dịch vụ push). */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return null
  const reg = await existingRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Chỉ gửi đúng hai field backend nhận (backend chặn field thừa như expirationTime). */
export async function saveOnServer(sub: PushSubscription) {
  const json = sub.toJSON()
  await apiClient.post('/notifications/push-subscriptions', {
    endpoint: sub.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
  })
}

/**
 * Đã có quyền: bảo đảm thiết bị đang đăng ký đúng khoá của máy chủ (đổi khoá thì đăng ký lại) và báo cho máy chủ
 * (máy chủ có thể đã xoá, vd đổi tài khoản trên cùng máy). Không cần người dùng chạm.
 */
export async function syncSubscription(reg: ServiceWorkerRegistration, publicKey: string): Promise<void> {
  let sub = await reg.pushManager.getSubscription()
  if (sub && !sameKey(sub, publicKey)) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
  await saveOnServer(sub)
}
