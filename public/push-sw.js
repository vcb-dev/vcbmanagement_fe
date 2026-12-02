/*
 * Service worker chỉ để nhận thông báo đẩy (Web Push): nhắc nhân sự quên chấm công, báo người quản lý.
 * Cố ý KHÔNG có fetch handler và không cache gì, để không lặp lại lỗi Safari kẹt bản cũ (xem index.html).
 * Nội dung thông báo do backend gửi: { title, body, url, tag, renotify, requireInteraction, ack }
 * (PushPayload ở src/notifications/push.service.ts).
 * Có `ack` thì thông báo có nút "Đã nhận" (Chrome / Edge / Android; iPhone không hỗ trợ nút trên thông báo web, chạm vào
 * thông báo sẽ mở app và bật sẵn khung chuông thông báo, ở đó có nút Đã nhận).
 */

/** Xác nhận bằng mã ký trong thông báo, không cần phiên đăng nhập (cùng origin: Vite proxy ở dev, rewrite ở production). */
const ACK_URL = '/api/v1/absence-alerts/acknowledge-push'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

/** Báo các tab đang mở làm mới chuông thông báo (có thông báo mới, hoặc vừa bấm Đã nhận trên thông báo). */
async function notifyClients() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const client of windows) client.postMessage({ type: 'vcb-notice' })
}

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'VCB Management'
  const ack = typeof data.ack === 'string' && data.ack ? data.ack : null
  const options = {
    body: data.body || '',
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    tag: data.tag || undefined,
    // Nhắc lại cùng tag: thay thông báo cũ nhưng vẫn rung / kêu lại.
    renotify: Boolean(data.renotify && data.tag),
    // Máy tính: giữ thông báo trên màn hình tới khi người dùng bấm.
    requireInteraction: Boolean(data.requireInteraction),
    data: { url: data.url || '/', ack },
  }
  if (ack) options.actions = [{ action: 'ack', title: 'Đã nhận' }]
  event.waitUntil(Promise.all([self.registration.showNotification(title, options), notifyClients()]))
})

/** Gửi mã Đã nhận về máy chủ. Lỗi (mất mạng, mã hết hạn…) thì trả false để mở app cho người dùng bấm ở chuông thông báo. */
async function acknowledge(token) {
  try {
    const res = await fetch(ACK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      credentials: 'omit',
    })
    return res.ok
  } catch {
    return false
  }
}

async function openApp(url) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const client of windows) {
    if (new URL(client.url).origin !== self.location.origin) continue
    await client.focus()
    if ('navigate' in client) {
      try {
        await client.navigate(url)
      } catch {
        // Trang chưa do service worker này điều khiển thì không điều hướng được, đã đưa lên trước là đủ.
      }
    }
    return
  }
  await self.clients.openWindow(url)
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const url = new URL(data.url || '/', self.location.origin).href
  if (event.action === 'ack' && data.ack) {
    event.waitUntil(acknowledge(data.ack).then((ok) => (ok ? notifyClients() : openApp(url))))
    return
  }
  event.waitUntil(openApp(url))
})
