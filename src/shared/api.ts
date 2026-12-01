// Зв'язок сторінки за посиланням із сервером. Навмисно без коду блокнота (сховище, синхронізація, вхід):
// сторінка збирається окремо, і зміни в блокноті її не зачіпають.
import { tt } from '../core/i18n'
import type { Item, Names, Place } from '../core/joint'
import type { TaskOp } from '../core/sharetasks'

const DEFAULT_URL: string = import.meta.env.VITE_SYNC_URL || 'https://mynote-sync.mvoron.workers.dev'
const TIMEOUT = 30_000

async function api<T>(url: string, path: string, body: object): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal })
    let data: unknown = null
    try {
      data = await res.json()
    } catch {
      /* відповідь без JSON */
    }
    if (!res.ok) {
      const msg = (data as { error?: string } | null)?.error
      throw Object.assign(new Error(msg ? tt(msg) : tt('Сервер відповів помилкою {status}', { status: res.status })), { status: res.status })
    }
    return data as T
  } finally {
    clearTimeout(timer)
  }
}

/** Код із адреси (#share=КОД чи #joint=КОД) та сервер, на якому він діє */
function request(kind: 'share' | 'joint'): { token: string; url: string } | null {
  if (typeof location === 'undefined' || !location.hash.includes(`${kind}=`)) return null
  const params = new URLSearchParams(location.hash.slice(1))
  const token = params.get(kind)
  return token ? { token, url: params.get('s') ?? DEFAULT_URL } : null
}
export const readShareRequest = () => request('share')
export const readJointRequest = () => (location.hash.startsWith('#joint=') ? request('joint') : null)

// ---------- Знімок нотатки та список завдань ----------

export interface SharedNote {
  title: string
  text: string
  created: number
  expires: number | null
  images: Record<string, { mime: string; data: string }>
  /** Посилання зі списком завдань; updated: час останньої зміни нотатки */
  edit?: boolean
  updated?: number
}

export const fetchShare = (token: string, url = DEFAULT_URL) => api<SharedNote>(url, '/share/get', { token })

/** Список завдань: свіжий стан, якщо нотатка змінилась після since */
export const pollShare = (token: string, url: string, since: number) => api<SharedNote & { same?: boolean }>(url, '/share/get', { token, since })

/** Дія з одним завданням; відповідає новим текстом нотатки */
export const shareTask = (token: string, url: string, op: TaskOp) => api<{ title: string; text: string; updated: number }>(url, '/share/task', { token, op })

// ---------- Спільний простір ----------

export const jointGet = (token: string, url: string, since: number) =>
  api<{ same?: boolean; since?: number; days?: Record<string, Item[]>; recipes?: Item[]; names?: Names | null; cities?: Place[] }>(url, '/joint/get', { token, since })

export const jointPut = (token: string, url: string, day: string | null, item: Item, from?: string) => api<{ items: Item[] }>(url, '/joint/put', { token, day, item, from })

// Сповіщення на телефоні людини за посиланням: ключ сервера, підписка пристрою, найближчі нагадування
export const jointPushKey = (url: string) => api<{ key: string | null }>(url, '/joint/push/key', {})
export const jointPushSubscribe = async (token: string, url: string, sub: object): Promise<void> => {
  await api(url, '/joint/push/subscribe', { ...sub, token })
}
export const jointPushUnsubscribe = async (token: string, url: string, endpoint: string): Promise<void> => {
  await api(url, '/joint/push/unsubscribe', { token, endpoint })
}
export const jointPushEvents = async (token: string, url: string, items: { k: string; at: number; t: string }[]): Promise<void> => {
  await api(url, '/joint/push/events', { token, items })
}

export const jointFilePut = async (token: string, url: string, id: string, mime: string, data: string): Promise<void> => {
  await api(url, '/joint/file/put', { token, id, mime, data })
}

export const jointFileGet = (token: string, url: string, id: string) => api<{ mime: string; data: string }>(url, '/joint/file/get', { token, id })
