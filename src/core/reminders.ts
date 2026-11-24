// Нагадування для нотаток. Час зберігається в самій нотатці (meta.remind), тож синхронізується між пристроями.
// Сповіщення показує той пристрій, на якому застосунок відкритий: Windows-застосунок (також згорнутий) чи вкладка/PWA.
// Коли застосунок на телефоні закритий повністю, iOS сповіщень не покаже: для цього потрібні push-повідомлення з сервера.
import { app, notify, openNote, updateNote } from './store.svelte'
import type { Note } from './types'

import { tt } from './i18n'
export interface Reminder {
  at: number
  /** Нагадування вже показано */
  fired?: boolean
}

export const remindOf = (n: Note): Reminder | undefined => {
  const r = n.meta?.remind as Reminder | undefined
  return r && typeof r.at === 'number' ? r : undefined
}

const inTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>
const tauriInvoke = async (): Promise<Invoke> => (await import('@tauri-apps/api/core')).invoke as Invoke

/**
 * У Windows-застосунку дозвіл питаємо в самої системи (команди плагіна), а не в Notification веб-вікна:
 * WebView2 відповідає на веб-запит «відхилено», і плагін потім вважає сповіщення забороненими.
 */
async function tauriGranted(): Promise<boolean> {
  try {
    return !!(await (await tauriInvoke())<boolean | null>('plugin:notification|is_permission_granted'))
  } catch {
    return false
  }
}

export type NotifyState = { state: 'granted' | 'denied' | 'default' | 'unsupported'; where: 'windows' | 'web' }

/** Стан системних сповіщень для налаштувань */
export async function notifyState(): Promise<NotifyState> {
  if (inTauri()) return { state: (await tauriGranted()) ? 'granted' : 'default', where: 'windows' }
  if (typeof window === 'undefined' || !('Notification' in window)) return { state: 'unsupported', where: 'web' }
  return { state: Notification.permission, where: 'web' }
}

/** Просить дозвіл на сповіщення (викликати після дії користувача). Повертає, чи є дозвіл */
export async function ensureNotifyPermission(): Promise<boolean> {
  try {
    if (inTauri()) {
      if (await tauriGranted()) return true
      const r = await (await tauriInvoke())<string>('plugin:notification|request_permission')
      return r === 'granted'
    }
    if (!('Notification' in window)) return false
    if (Notification.permission === 'granted') return true
    if (Notification.permission === 'denied') return false
    return (await Notification.requestPermission()) === 'granted'
  } catch {
    return false
  }
}

async function showSystem(title: string, body: string, onClick: () => void): Promise<string | null> {
  try {
    if (inTauri()) {
      if (!(await tauriGranted())) return tt('У Windows вимкнені сповіщення для Mnemos Note (Параметри → Система → Сповіщення)')
      const n = await import('@tauri-apps/plugin-notification')
      n.sendNotification({ title, body })
      return null
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration()
      if (reg) await reg.showNotification(title, { body, tag: 'mynote-remind' })
      else {
        const nt = new Notification(title, { body })
        nt.onclick = () => {
          window.focus()
          onClick()
        }
      }
      return null
    }
    return tt('Системні сповіщення не дозволено в цьому браузері')
  } catch (e) {
    return e instanceof Error ? e.message : tt('Не вдалося показати сповіщення')
  }
}

/** Пробне сповіщення для налаштувань: повертає пояснення, якщо не вийшло */
export async function testNotification(): Promise<string | null> {
  const ok = await ensureNotifyPermission()
  if (!ok) return inTauri() ? tt('Windows не дозволяє сповіщення для Mnemos Note') : tt('Браузер не дозволив сповіщення: дозвольте їх у налаштуваннях сайту')
  return showSystem('Mnemos Note', tt('Це пробне сповіщення. Нагадування працюватимуть так само.'), () => {})
}
/** Додаткові перевірки (наприклад, події щоденника): виконуються разом з нагадуваннями нотаток */
export const reminderChecks = new Set<() => void>()

/** Показує системне сповіщення й повідомлення всередині застосунку */
export function showReminder(title: string, body: string, onClick: () => void) {
  void showSystem(tt('Mnemos Note: нагадування'), body ? `${title}: ${body}` : title, onClick).then((why) => {
    // Усередині застосунку видно завжди; якщо системне сповіщення не вийшло, пояснюємо чому
    notify(why ? tt('Нагадування: {title}. {why}', { title, why }) : tt('Нагадування: {title}', { title }))
  })
}

/** Показує нагадування й позначає його виконаним */
function fire(n: Note) {
  const r = remindOf(n)
  if (!r || r.fired) return
  updateNote(n.id, { meta: { ...n.meta, remind: { ...r, fired: true } } })
  showReminder(n.title.trim() || tt('Нагадування'), '', () => openNote(n.id))
}

function check() {
  if (!app.ready) return
  const now = Date.now()
  for (const n of app.notes) {
    if (n.deletedAt !== null) continue
    const r = remindOf(n)
    if (r && !r.fired && r.at <= now) fire(n)
  }
  for (const fn of reminderChecks) {
    try {
      fn()
    } catch (e) {
      console.error(e)
    }
  }
}

let timer: ReturnType<typeof setInterval> | undefined

/** Перевіряє нагадування кожні 15 с, а також при поверненні у вікно */
export function startReminders(): () => void {
  check()
  timer = setInterval(check, 15_000)
  const onVis = () => document.visibilityState === 'visible' && check()
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('focus', check)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVis)
    window.removeEventListener('focus', check)
  }
}

export function setReminder(noteId: string, at: number | null) {
  const n = app.notes.find((x) => x.id === noteId)
  if (!n) return
  const { remind: _old, ...rest } = n.meta
  updateNote(noteId, { meta: at === null ? rest : { ...rest, remind: { at } satisfies Reminder } })
}
