// Шар доступу до локального сховища (IndexedDB).
// Решта програми не знає, що під ним: пізніше його можна замінити на SQLite або сервер.

import { activeDbName } from './profiles'

export type StoreName = 'notes' | 'collections' | 'tombstones' | 'files'

/** Запис про видалений об'єкт: потрібен синхронізації, щоб видалення дійшло до інших пристроїв */
export interface Tombstone {
  id: string
  kind: 'note' | 'collection' | 'file'
  at: number
}

/** Файл-вкладення (зображення, документ тощо). Зберігається разом з нотатками. */
export interface StoredFile {
  id: string
  name: string
  type: string
  size: number
  noteId: string | null
  created: number
  blob: Blob
  /** Файл уже надіслано на сервер синхронізації */
  synced?: boolean
}

const DB_NAME = activeDbName()
const DB_VERSION = 2
const STORES: StoreName[] = ['notes', 'collections', 'tombstones', 'files']

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function getAll<T>(name: StoreName): Promise<T[]> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = db.transaction(name).objectStore(name).getAll()
    req.onsuccess = () => resolve(req.result as T[])
    req.onerror = () => reject(req.error)
  })
}

export async function getOne<T>(name: StoreName, id: string): Promise<T | undefined> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = db.transaction(name).objectStore(name).get(id)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => reject(req.error)
  })
}

export async function putMany(name: StoreName, items: object[]): Promise<void> {
  if (!items.length) return
  const db = await open()
  const tx = db.transaction(name, 'readwrite')
  const store = tx.objectStore(name)
  for (const item of items) store.put(item)
  await finished(tx)
}

export async function removeMany(name: StoreName, ids: string[]): Promise<void> {
  if (!ids.length) return
  const db = await open()
  const tx = db.transaction(name, 'readwrite')
  const store = tx.objectStore(name)
  for (const id of ids) store.delete(id)
  await finished(tx)
}
