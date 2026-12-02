// Сервіс-воркер веб-версії: після першого відкриття застосунок працює без інтернету.
// Windows-застосунок (Tauri) у ньому не потребує: файли й так лежать локально, тому там воркер
// сам себе вимикає й чистить кеш (щоб старий кеш не показував застарілу сторінку).
const CACHE = 'mynote-v4'
const IN_APP = /(^|\.)tauri\.localhost$/.test(self.location.hostname) || self.location.protocol === 'tauri:'

self.addEventListener('install', () => self.skipWaiting())

if (IN_APP) {
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        for (const key of await caches.keys()) await caches.delete(key)
        await self.registration.unregister()
        for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
      })(),
    )
  })
} else {
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()),
    )
  })

  // Web Push: нагадування приходить, навіть коли застосунок закрито (iPhone PWA, Chrome)
  self.addEventListener('push', (event) => {
    let d = {}
    try {
      d = event.data ? event.data.json() : {}
    } catch {
      /* не JSON */
    }
    const uk = (self.navigator.language || '').toLowerCase().startsWith('uk')
    const title = uk ? 'Нагадування' : 'Reminder'
    event.waitUntil(self.registration.showNotification(title, { body: d.t || (uk ? 'У вас є нагадування' : 'You have a reminder'), tag: 'mynote-remind-' + (d.id || Date.now()), data: { id: d.id || '', g: d.g ? 1 : 0 } }))
  })

  self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    // Сповіщення людини за посиланням «Спільних» відкриває сторінку посилання, а не блокнот
    const page = event.notification.data && event.notification.data.g ? './shared.html' : './'
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
        for (const c of list) if ('focus' in c) return c.focus()
        return self.clients.openWindow(page)
      }),
    )
  })

  self.addEventListener('fetch', (event) => {
    const req = event.request
    const url = new URL(req.url)
    if (req.method !== 'GET' || url.origin !== self.location.origin) return
    // Файл версії завжди беремо з мережі, інакше вкладка ніколи не дізнається про оновлення
    if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/shared-version.json')) return

    // Сторінка: спершу мережа (завжди свіжа версія), без інтернету беремо з кешу
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(req, copy))
            }
            return res
          })
          .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match('./')) || Response.error()),
      )
      return
    }

    // Решта файлів мають хеш в імені: беремо з кешу, а в тлі оновлюємо.
    // HTML замість скрипта (відповідь-заглушка для відсутнього файлу) не кешуємо.
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true })
        const network = fetch(req)
          .then((res) => {
            const type = res.headers.get('content-type') || ''
            if (res.ok && !type.includes('text/html')) cache.put(req, res.clone())
            return res
          })
          .catch(() => cached)
        return cached || network
      }),
    )
  })
}
