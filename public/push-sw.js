/*
 * Service worker chỉ để nhận thông báo đẩy (Web Push): cảnh báo nhân sự chưa chấm công.
 * Cố ý KHÔNG có fetch handler và không cache gì, để không lặp lại lỗi Safari kẹt bản cũ (xem index.html).
 * Nội dung thông báo do backend gửi: { title, body, url, tag, renotify } (PushPayload ở src/notifications/push.service.ts).
 */
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'VCB Management'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      tag: data.tag || undefined,
      // Nhắc lại cùng tag: thay thông báo cũ nhưng vẫn rung / kêu lại.
      renotify: Boolean(data.renotify && data.tag),
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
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
    })(),
  )
})
