// Tilkynningar í símann þótt appið sé lokað. Hlaðið inn í sw.js (sjá vite.config.ts).
self.addEventListener('push', (e) => {
  let m = {}
  try { m = e.data ? e.data.json() : {} } catch (_) { /* tóm eða ólæsileg skilaboð */ }
  e.waitUntil(self.registration.showNotification(m.title || 'BOX800', {
    body: m.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'is', data: { link: m.link || '/' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const link = (e.notification.data && e.notification.data.link) || '/'
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const app = open.find((c) => c.url.startsWith(self.registration.scope))
    if (app) { app.postMessage({ box800Go: link }); return app.focus() }
    return self.clients.openWindow(self.registration.scope + '#' + link)
  })())
})
