// Оновлення сторінки за посиланням. У неї власна версія (перший запис news.json): вікно з'являється лише тоді,
// коли змінилося саме «Спільне», а не щоразу, як оновлюється блокнот.

export const sharedUpdate = $state({
  available: false,
  version: '',
  dismissed: false,
  /** Опис нового з сервера */
  news: [] as unknown[],
})

let busy = false

async function check() {
  if (busy || sharedUpdate.available) return
  busy = true
  try {
    const res = await fetch(`shared-version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const remote = (await res.json()) as { version?: string; news?: unknown[] }
    if (remote.version && remote.version !== __SHARED_VERSION__) {
      sharedUpdate.news = Array.isArray(remote.news) ? remote.news : []
      sharedUpdate.version = remote.version
      sharedUpdate.available = true
    }
  } catch {
    /* без інтернету перевірка пропускається */
  } finally {
    busy = false
  }
}

/** Чистить кеш і перезавантажує сторінку вже з новою версією */
export async function applySharedUpdate() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
    for (const key of await caches.keys()) await caches.delete(key)
  } catch {
    /* ігноруємо */
  }
  location.reload()
}

export function startSharedUpdateChecks(): () => void {
  if (import.meta.env.DEV) return () => {}
  const first = setTimeout(check, 3000)
  const every = setInterval(check, 10 * 60 * 1000)
  const onVisible = () => {
    if (document.visibilityState === 'visible') void check()
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  return () => {
    clearTimeout(first)
    clearInterval(every)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
  }
}
