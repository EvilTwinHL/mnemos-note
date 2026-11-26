// Автоматичні копії нотаток на цьому пристрої: раз на день, в окремій базі, для кожного профілю свої.
// Відновлення повертає лише обрані нотатки, а перед ним робиться ще одна копія, тож крок можна відкотити.
import { copiesToKeep, differences, type BackupInfo, type Difference } from './backup-core'
import { nowStamp } from './clock'
import { activeDbName } from './profiles'
import { app, bulkPut, flushPending, updateNote } from './store.svelte'
import type { Collection, Note } from './types'

export interface Backup extends BackupInfo {
  db: string
  count: number
  notes: Note[]
  collections: Collection[]
}

const STORE = 'copies'
let opened: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('mnemos-backups', 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return opened
}

async function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = act(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/** Копії активного профілю, найновіша перша */
export async function listBackups(): Promise<Backup[]> {
  const mine = activeDbName()
  const all = await run<Backup[]>('readonly', (s) => s.getAll())
  return all.filter((b) => b.db === mine).sort((a, b) => b.at - a.at)
}

export async function makeBackup(kind: BackupInfo['kind']): Promise<void> {
  flushPending()
  const notes = JSON.parse(JSON.stringify(app.notes)) as Note[]
  if (!notes.length) return
  const at = Date.now()
  const db = activeDbName()
  const record: Backup = { id: `${db}:${at}`, db, at, kind, count: notes.filter((n) => n.deletedAt === null).length, notes, collections: JSON.parse(JSON.stringify(app.collections)) }
  await run('readwrite', (s) => s.put(record))
  const list = await listBackups()
  const keep = copiesToKeep(list)
  for (const old of list.filter((b) => !keep.has(b.id))) await run('readwrite', (s) => s.delete(old.id))
}

/** Щоденна копія: якщо сьогодні ще не було й щось змінилось від попередньої */
export async function dailyBackup(): Promise<void> {
  if (!app.ready || !app.notes.length) return
  const last = (await listBackups()).find((b) => b.kind === 'auto')
  if (last && new Date(last.at).toDateString() === new Date().toDateString()) return
  if (last && last.notes.length === app.notes.length && !app.notes.some((n) => n.updated > last.at)) return
  await makeBackup('auto')
}

/** Перевіряє невдовзі після запуску й далі щогодини; повертає функцію зупинки */
export function startBackups(): () => void {
  const check = () => void dailyBackup().catch((e) => console.error(e))
  const first = setTimeout(check, 15_000)
  const timer = setInterval(check, 60 * 60_000)
  return () => {
    clearTimeout(first)
    clearInterval(timer)
  }
}

export const backupDifferences = (copy: Backup): Difference<Note>[] => differences(copy.notes, app.notes)

/** Повертає обрані нотатки такими, якими вони були в копії */
export async function restoreFromBackup(copy: Backup, ids: string[]): Promise<number> {
  await makeBackup('before')
  const wanted = new Set(ids)
  const notes = copy.notes.filter((n) => wanted.has(n.id))
  // Теки, яких уже немає, повертаються разом із батьківськими
  const folders: Collection[] = []
  const need = (id: string | null) => {
    if (!id || app.collections.some((c) => c.id === id) || folders.some((c) => c.id === id)) return
    const col = copy.collections.find((c) => c.id === id)
    if (!col) return
    need(col.parentId)
    folders.push({ ...col, updated: nowStamp() })
  }
  for (const n of notes) need(n.collectionId)
  if (folders.length) await bulkPut([], folders)

  const back: Note[] = []
  for (const old of notes) {
    if (app.notes.some((n) => n.id === old.id)) {
      const { title, text, tags, collectionId, meta, icon, pinned, source, lang } = old
      updateNote(old.id, { title, text, tags, collectionId, meta, icon, pinned, source, lang, deletedAt: null })
    } else back.push({ ...old, updated: nowStamp(), deletedAt: null })
  }
  if (back.length) await bulkPut(back, [])
  flushPending()
  return notes.length
}
