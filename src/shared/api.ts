// Зв'язок сторінки за посиланням із сервером. Навмисно без коду блокнота (сховище, синхронізація, вхід):
// сторінка збирається окремо, і зміни в блокноті її не зачіпають.
import { tt } from '../core/i18n'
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

/** Код із адреси (#share=КОД) та сервер, на якому він діє */
function request(kind: 'share'): { token: string; url: string } | null {
  if (typeof location === 'undefined' || !location.hash.includes(`${kind}=`)) return null
  const params = new URLSearchParams(location.hash.slice(1))
  const token = params.get(kind)
  return token ? { token, url: params.get('s') ?? DEFAULT_URL } : null
}
export const readShareRequest = () => request('share')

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
