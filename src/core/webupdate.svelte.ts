// Самооновлення веб-версії: відкрита вкладка (або PWA на iPhone) сама дізнається про нову збірку.
// Без цього стара вкладка могла місяцями жити зі старим кодом.
import { flushPending } from './store.svelte'
import { isTauri } from './version'

export const webUpdate = $state({
  available: false,
  version: '',
  dismissed: false,
  /** Опис нового для сторінки за посиланням */
  news: [] as unknown[],
})

let busy = false

async function check() {
  if (busy || webUpdate.available) return
  busy = true
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const remote = (await res.json()) as { version?: string; build?: string; news?: unknown[] }
    if (remote.build && remote.build !== __BUILD_DATE__) {
      webUpdate.available = true
      webUpdate.version = remote.version ?? ''
      webUpdate.news = Array.isArray(remote.news) ? remote.news : []
    }
  } catch {
    /* без інтернету перевірка просто пропускається */
  } finally {
    busy = false
  }
}

/** Зберігає незбережене, чистить кеш і перезавантажує сторінку вже з новою версією */
export async function applyWebUpdate() {
  flushPending()
  // Запис в IndexedDB іде у фоні: даємо йому закінчитися перед перезавантаженням
  await new Promise((r) => setTimeout(r, 400))
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
    for (const key of await caches.keys()) await caches.delete(key)
  } catch {
    /* ігноруємо */
  }
  location.reload()
}

export function startWebUpdateChecks(): () => void {
  if (isTauri || import.meta.env.DEV) return () => {}
  const first = setTimeout(check, 3000)
  const every = setInterval(check, 10 * 60 * 1000)
  const onVisible = () => {
    if (document.visibilityState === 'visible') check()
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
