// Стан наскрізного шифрування на цьому пристрої: ключ, облік записів журналу, шифрування нотаток і тек.
// Запити до сервера (увімкнення, розблокування) живуть у sync.svelte.ts: там єдина функція api().
import { mergeNote, type Entity } from '../../worker/src/merge'
import { fromB64, toB64 } from './crdt-core'
import { decryptJson, encryptJson, fromRecoveryKey, importKey, toRecoveryKey } from './e2e-crypto'
import { activeProfileId } from './profiles'
import type { Collection, Note } from './types'

/** off: профіль без шифрування; locked: на сервері шифрування, а ключа на цьому пристрої немає; on: працює */
export type E2EStatus = 'off' | 'locked' | 'on'

const who = () => activeProfileId() ?? 'guest'
const KEY_STORE = () => `mynote.e2e.key.${who()}`
const SEEN_STORE = () => `mynote.e2e.seen.${who()}`
const PURGE_STORE = () => `mynote.e2e.purge.${who()}`
const DISMISS_STORE = () => `mynote.e2e.dismissed.${who()}`

const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    /* сховище може бути недоступним */
  }
}

let raw: Uint8Array | null = null
let key: CryptoKey | null = null

export const e2e = $state({
  /** Якщо ключ уже збережено на пристрої, вважаємо шифрування ввімкненим, доки сервер не скаже інакше */
  status: (read(KEY_STORE()) ? 'on' : 'off') as E2EStatus,
  /** Сервер підказує пропонувати шифрування новим профілям (публічний сервер) */
  suggest: false,
})

/** Завантажує збережений ключ у пам'ять; false, якщо його немає */
export async function loadKey(): Promise<boolean> {
  if (key) return true
  const stored = read(KEY_STORE())
  if (!stored) return false
  try {
    raw = fromB64(stored)
    key = await importKey(raw)
    return true
  } catch {
    write(KEY_STORE(), null)
    raw = null
    key = null
    return false
  }
}

export async function storeKey(master: Uint8Array): Promise<void> {
  raw = master
  key = await importKey(master)
  write(KEY_STORE(), toB64(master))
}

export function forgetKey() {
  raw = null
  key = null
  write(KEY_STORE(), null)
  write(SEEN_STORE(), null)
}

export const storedMaster = (): Uint8Array | null => raw
export const recoveryKeyText = (): string | null => (raw ? toRecoveryKey(raw) : null)
export { fromRecoveryKey }

export const purgePending = (): boolean => read(PURGE_STORE()) === '1'
export const setPurgePending = (v: boolean) => write(PURGE_STORE(), v ? '1' : null)
export const promptDismissed = (): boolean => read(DISMISS_STORE()) === '1'
export const dismissPrompt = () => write(DISMISS_STORE(), '1')

// ---------- Облік записів журналу: які стани нотатки цей пристрій уже злив у свій ----------
let seen: Record<string, string[]> | null = null
const seenMap = (): Record<string, string[]> => {
  if (!seen) {
    try {
      seen = JSON.parse(read(SEEN_STORE()) ?? '{}') as Record<string, string[]>
    } catch {
      seen = {}
    }
  }
  return seen
}
const saveSeen = () => write(SEEN_STORE(), JSON.stringify(seen ?? {}))

/** Записи, які надіслані вперше, ще не підтверджені сервером: їх треба закріпити після успішного запиту */
const pending = new Map<string, { eid: string }>()

export interface SealedNote {
  id: string
  eid: string
  updated: number
  enc: string
  supersedes: string[]
  remind?: number
}

const newEid = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 24) : Math.random().toString(36).slice(2, 14) + Date.now().toString(36))

/** Шифрує нотатку (весь її стан разом з CRDT) у запис журналу */
export async function sealNote(n: Note): Promise<SealedNote> {
  if (!key) throw new Error('no key')
  const eid = newEid()
  const r = n.meta?.remind as { at?: number; fired?: boolean } | undefined
  pending.set(n.id, { eid })
  return {
    id: n.id,
    eid,
    updated: n.updated,
    enc: await encryptJson(key, n, n.id),
    supersedes: [...(seenMap()[n.id] ?? [])],
    remind: r && typeof r.at === 'number' && !r.fired ? r.at : undefined,
  }
}

/** Сервер прийняв надіслане: нові записи витісняють ті, що вони злили */
export function commitSent() {
  const m = seenMap()
  for (const [id, { eid }] of pending) m[id] = [eid]
  pending.clear()
  saveSeen()
}
export const dropSent = () => pending.clear()

export interface EntryIn {
  id: string
  eid: string
  enc: string
  updated: number
}

/** Розшифровує записи журналу; кілька станів однієї нотатки зливаються тим самим CRDT, що й на сервері до шифрування */
export async function openEntries(entries: EntryIn[]): Promise<{ notes: Note[]; bad: number }> {
  if (!key) throw new Error('no key')
  const byId = new Map<string, Entity>()
  const m = seenMap()
  let bad = 0
  for (const e of entries) {
    try {
      const n = await decryptJson<Note>(key, e.enc, e.id)
      if (n.id !== e.id) throw new Error('id mismatch')
      n.meta ??= {}
      const prev = byId.get(e.id)
      byId.set(e.id, prev ? (mergeNote(prev, n as unknown as Entity) ?? prev) : (n as unknown as Entity))
      if (!m[e.id]?.includes(e.eid)) (m[e.id] ??= []).push(e.eid)
    } catch {
      bad++
    }
  }
  saveSeen()
  return { notes: [...byId.values()] as unknown as Note[], bad }
}

export async function sealCollection(c: Collection): Promise<{ id: string; updated: number; enc: string }> {
  if (!key) throw new Error('no key')
  return { id: c.id, updated: c.updated ?? c.created, enc: await encryptJson(key, c, c.id) }
}

export async function openCollections(list: { id: string; enc?: string }[]): Promise<{ collections: Collection[]; bad: number }> {
  if (!key) throw new Error('no key')
  const out: Collection[] = []
  let bad = 0
  for (const c of list) {
    if (typeof c.enc !== 'string') continue // відкрита тека зі старих часів: після очищення її не буде
    try {
      const col = await decryptJson<Collection>(key, c.enc, c.id)
      if (col.id !== c.id) throw new Error('id mismatch')
      out.push(col)
    } catch {
      bad++
    }
  }
  return { collections: out, bad }
}

export const cryptoKey = (): CryptoKey | null => key
