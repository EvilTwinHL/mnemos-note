// Власник простору: записи живуть у його службових нотатках (офлайн, синхронізуються як усі),
// а в теках «Спільні / рік / місяць», яких серед звичайних нотаток не видно.
import { nowStamp } from '../../core/clock'
import { dayId, dayOfId, deeds, jointOf, ROOT_COLLECTION, SPACE_ID, type Item, type JointData, type Names, type Place } from '../../core/joint'
import { app, createNote, ensureCollection, updateNote } from '../../core/store.svelte'

export function ownDays(): Record<string, Item[]> {
  const out: Record<string, Item[]> = {}
  for (const n of app.notes) {
    const iso = n.deletedAt === null ? dayOfId(n.id) : null
    const data = iso ? jointOf(n.meta) : undefined
    if (iso && data) out[iso] = data.items
  }
  return out
}

export const spaceData = (): JointData => jointOf(app.notes.find((n) => n.id === SPACE_ID)?.meta) ?? { items: [] }

function monthFolder(iso: string): string {
  const year = iso.slice(0, 4)
  const month = iso.slice(0, 7)
  ensureCollection({ id: ROOT_COLLECTION, name: 'Спільні', parentId: null })
  ensureCollection({ id: `joint-${year}`, name: year, parentId: ROOT_COLLECTION })
  return ensureCollection({ id: `joint-${month}`, name: month.slice(5), parentId: `joint-${year}` }).id
}

/** Записує зміну в службову нотатку; нова нотатка дня з'являється лише разом із першим записом */
function write(id: string, title: string, folder: () => string, change: (data: JointData) => JointData) {
  const note = app.notes.find((n) => n.id === id)
  if (!note) {
    createNote({ id, title, collectionId: folder(), meta: { joint: change({ items: [] }) } })
    return
  }
  updateNote(id, { deletedAt: null, meta: { ...note.meta, joint: change(jointOf(note.meta) ?? { items: [] }) } })
}

export const ensureSpace = () => ensureCollection({ id: ROOT_COLLECTION, name: 'Спільні', parentId: null }).id

export function ownPut(day: string | null, raw: Item, from?: string) {
  // Перенесення з іншого дня: історію беремо з запису, який там лежить
  const origin = from ? ownDays()[from]?.find((i) => i.id === raw.id) : undefined
  const change = (data: JointData): JointData => {
    const prev = data.items.find((i) => i.id === raw.id)
    // Копія без реактивних обгорток; час зміни за годинником сервера
    const item: Item = JSON.parse(JSON.stringify({ ...raw, t: Math.max(nowStamp(), (prev?.t ?? 0) + 1) }))
    const log = deeds(origin ?? prev, item, 'o', item.t, !!origin)
    if (log.length) item.log = JSON.parse(JSON.stringify(log))
    else delete item.log
    return { ...data, items: prev ? data.items.map((i) => (i.id === item.id ? item : i)) : [...data.items, item] }
  }
  if (day === null) write(SPACE_ID, 'Спільні', ensureSpace, change)
  else write(dayId(day), day, () => monthFolder(day), change)
}

export function setCities(list: Place[]) {
  const cities = { list: JSON.parse(JSON.stringify(list)) as Place[], t: nowStamp() }
  write(SPACE_ID, 'Спільні', ensureSpace, (data) => ({ ...data, cities }))
}

export function setNames(o: string, g: string) {
  const names: Names = { o: o.trim().slice(0, 40), g: g.trim().slice(0, 40), t: nowStamp() }
  write(SPACE_ID, 'Спільні', ensureSpace, (data) => ({ ...data, names }))
}
