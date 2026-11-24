// Автооновлення Windows-застосунку (Tauri). У браузері нічого не робить: веб-версія оновлюється сама.
// Застосунок перевіряє файл latest.json на сервері, і якщо там новіша версія, пропонує встановити її.
// Інсталятор завжди повний, тому оновлення кумулятивне: з будь-якої старої версії одразу на останню.
import type { Update } from '@tauri-apps/plugin-updater'
import { flushPending } from './store.svelte'
import { syncNow } from './sync.svelte'
import { isTauri } from './version'

import { tt } from './i18n'
export type UpdateStatus = 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'error'

export const updater = $state({
  status: 'idle' as UpdateStatus,
  /** Версія, яку пропонують встановити */
  version: '',
  notes: '',
  /** 0..1, поки завантажується */
  progress: 0,
  /** Завантажено, іде збереження й встановлення */
  installing: false,
  error: '',
  lastChecked: 0,
  /** Користувач натиснув «Пізніше» для цієї версії */
  dismissed: '',
})

let pending: Update | null = null

function message(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e)
  if (/network|failed to fetch|could not fetch|error sending request|dns|connect/i.test(text)) return tt('Немає зв\'язку із сервером оновлень')
  return text
}

/** Перевіряє, чи є нова версія. Помилки показуємо лише при ручній перевірці */
export async function checkForUpdate(manual = false): Promise<void> {
  if (!isTauri || updater.status === 'downloading') return
  updater.status = 'checking'
  updater.error = ''
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const found = await check()
    updater.lastChecked = Date.now()
    if (found) {
      pending = found
      updater.version = found.version
      updater.notes = found.body ?? ''
      updater.status = 'available'
    } else {
      pending = null
      updater.status = 'none'
    }
  } catch (e) {
    updater.status = manual ? 'error' : 'idle'
    if (manual) updater.error = message(e)
  }
}

/** Завантажує, перевіряє підпис і ставить оновлення; Windows сама закриє застосунок на час встановлення */
export async function installUpdate(): Promise<void> {
  if (!pending) return
  updater.status = 'downloading'
  updater.progress = 0
  updater.error = ''
  let total = 0
  let received = 0
  try {
    await pending.download((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0
      else if (event.event === 'Progress') {
        received += event.data.chunkLength
        // Без відомого розміру показуємо рух смужки (progress = -1), а не майже порожню смужку
        updater.progress = total ? Math.min(1, received / total) : -1
      } else if (event.event === 'Finished') updater.progress = 1
    })
    // Перед самим встановленням зберігаємо незбережений текст і надсилаємо зміни на сервер (не довше 8 с)
    updater.progress = 1
    updater.installing = true
    flushPending()
    await new Promise((r) => setTimeout(r, 400))
    await Promise.race([syncNow(), new Promise((r) => setTimeout(r, 8000))])
    await pending.install()
    const { relaunch } = await import('@tauri-apps/plugin-process')
    await relaunch()
  } catch (e) {
    updater.installing = false
    updater.status = 'error'
    updater.error = message(e)
  }
}

export function dismissUpdate() {
  updater.dismissed = updater.version
}

/** Перевірка при запуску (через кілька секунд, щоб не гальмувати старт) і далі раз на кілька годин */
export function startUpdateChecks(): () => void {
  if (!isTauri) return () => {}
  const first = setTimeout(() => checkForUpdate(false), 5000)
  const every = setInterval(() => checkForUpdate(false), 4 * 60 * 60 * 1000)
  return () => {
    clearTimeout(first)
    clearInterval(every)
  }
}
