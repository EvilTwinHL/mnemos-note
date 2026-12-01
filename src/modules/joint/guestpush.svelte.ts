// Сповіщення на телефоні людини за посиланням: підписка пристрою й найближчі нагадування про події йдуть на
// сервер із кодом посилання, а push приходить, і коли сторінку закрито. Без коду блокнота.
import { jointPushEvents, jointPushKey, jointPushSubscribe, jointPushUnsubscribe } from '../../shared/api'
import type { Item } from '../../core/joint'
import { addDays, isoOf, occurrences, remindAt } from './events'
import { jt } from './words'

const KEY = 'mynote.joint.push'

export const guestPush = $state({ on: false, busy: false, error: '' })

let link: { token: string; url: string } | null = null
let lastSent = ''

const b64uToBytes = (s: string): Uint8Array => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))

export const guestPushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** iPhone дає сповіщення лише сторінці, доданій на екран «Початок» */
export function guestPushNeedsInstall(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
  return ios && !standalone
}

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted'
  } catch {
    return false
  }
}

/** Сторінка відкрилась: запам'ятовуємо посилання й стан сповіщень */
export function startGuestPush(token: string, url: string) {
  link = { token, url }
  guestPush.on = guestPushSupported() && stored()
  try {
    // Щоб сповіщення відкрило саме посилання, а не блокнот
    localStorage.setItem('mynote.joint.link', location.hash)
  } catch {
    /* сховище може бути недоступним */
  }
}

async function subscription(create: boolean): Promise<PushSubscription | null> {
  if (!link) return null
  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing || !create) return existing
  const { key } = await jointPushKey(link.url)
  if (!key) throw new Error(jt('pushNoServer'))
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) as BufferSource })
}

export async function enableGuestPush(): Promise<void> {
  if (!link || guestPush.busy) return
  guestPush.error = ''
  if (!guestPushSupported()) return void (guestPush.error = jt('pushUnsupported'))
  if (guestPushNeedsInstall()) return void (guestPush.error = jt('pushInstall'))
  guestPush.busy = true
  try {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error(jt('pushDenied'))
    const sub = await subscription(true)
    if (!sub) throw new Error(jt('failed'))
    await jointPushSubscribe(link.token, link.url, sub.toJSON())
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* сховище може бути недоступним */
    }
    lastSent = ''
    guestPush.on = true
  } catch (e) {
    guestPush.error = e instanceof Error ? e.message : jt('failed')
  } finally {
    guestPush.busy = false
  }
}

export async function disableGuestPush(): Promise<void> {
  guestPush.on = false
  try {
    localStorage.removeItem(KEY)
    const sub = await subscription(false)
    if (sub && link) {
      await jointPushUnsubscribe(link.token, link.url, sub.endpoint).catch(() => {})
      await sub.unsubscribe()
    }
  } catch {
    /* ігноруємо */
  }
}

const text = (e: Item) => (e.emoji ? e.emoji + ' ' : '') + e.text

/** Нагадування на найближчі 15 днів; сервер замінює ними попередній список */
export function syncGuestPush(days: Record<string, Item[]>) {
  if (!link || !guestPush.on) return
  const now = Date.now()
  const items = [...occurrences(days, isoOf(new Date()), isoOf(addDays(new Date(), 15))).values()]
    .flat()
    .filter((o) => !o.ev.done && remindAt(o) !== null)
    .map((o) => ({ k: 'joint|' + o.ev.id + '|' + o.iso, at: remindAt(o)!, t: text(o.ev) + (o.ev.time ? ' · ' + o.ev.time : '') }))
    .filter((i) => i.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, 300)
  const sig = JSON.stringify(items)
  if (sig === lastSent) return
  jointPushEvents(link.token, link.url, items).then(
    () => (lastSent = sig),
    () => {
      /* повторимо, коли дні зміняться чи сторінку відкриють знову */
    },
  )
}

/** Браузер міг змінити чи загубити підписку: тихо реєструємо її знову (дозвіл уже є) */
export async function refreshGuestPush(): Promise<void> {
  if (!link || !guestPush.on) return
  try {
    const sub = await subscription(true)
    if (sub) await jointPushSubscribe(link.token, link.url, sub.toJSON())
  } catch {
    /* повторимо під час наступного відкриття */
  }
}
