// Подключается в service worker через workbox.importScripts. Показывает напоминание и отмечает, что его открыли.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Маяк', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.kind || 'mayak',
      data: { kind: data.kind },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const kind = event.notification.data && event.notification.data.kind
  event.waitUntil(
    (async () => {
      if (kind === 'habit' || kind === 'main' || kind === 'evening') {
        fetch('/api/push/opened', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind }) }).catch(() => {})
      }
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const w of windows) if ('focus' in w) return w.focus()
      return self.clients.openWindow('/')
    })(),
  )
})
