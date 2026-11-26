// Записи щоденника: назва запису починається з дати, лежать у теки «Щоденник».
import { app, createNote, deleteCollection, ensureCollection, restoreNote, setNoteCollection } from '../../core/store.svelte'
import { hasDayContent } from '../../core/daypage'
import { INBOX_ID, type Note } from '../../core/types'
import { ensureHeader } from './header'

import { tt, LOCALE } from '../../core/i18n'
/** Сторінка дня починається порожньою: назва з датою й днем тижня, далі вільний запис (події й прикріплені нотатки живуть у meta) */
const DIARY_BODY = ``

const fillDate = (text: string, d: Date): string =>
  text
    .replace(/\{\{\s*(дата|date)\s*\}\}/gi, d.toLocaleDateString(LOCALE))
    .replace(/\{\{\s*(час|time)\s*\}\}/gi, d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }))
    .replace(/\{\{\s*(назва|name)\s*\}\}/gi, '')

const pad2 = (n: number) => String(n).padStart(2, '0')
/** Дата у вигляді 2026-11-21 */
export const isoDay = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

/** Назва запису дня: «2026-11-21, субота» */
export function dailyTitle(d: Date): string {
  return `${isoDay(d)}, ${d.toLocaleDateString(LOCALE, { weekday: 'long' })}`
}

/** Теки щоденника, найдавніша перша (зазвичай одна) */
const diaryFolders = () => app.collections.filter((c) => c.parentId === null && c.name === 'Щоденник').sort((a, b) => a.created - b.created)
const diaryCollection = () => diaryFolders()[0]
/** Тека зі сталим id: пристрої, що створюють її незалежно, отримують ту саму, а не двійника */
const newDiaryCollection = () => ensureCollection({ id: 'diary-root', name: 'Щоденник', parentId: null })

/** Зливає зайві теки «Щоденник» у найдавнішу: записи переносяться, порожня тека видаляється */
export function mergeDiaryFolders() {
  const [keep, ...extra] = diaryFolders()
  for (const col of extra) {
    for (const n of app.notes.filter((n) => n.collectionId === col.id)) setNoteCollection(n.id, keep.id)
    if (!app.collections.some((c) => c.parentId === col.id)) deleteCollection(col.id)
  }
}

/** Записи щоденника за датою: ключ 2026-11-21 (назва запису починається з дати) */
export function diaryEntries(): Map<string, Note> {
  const folders = new Set(diaryFolders().map((c) => c.id))
  const map = new Map<string, Note>()
  if (!folders.size) return map
  for (const n of app.notes) {
    if (n.deletedAt !== null || !folders.has(n.collectionId)) continue
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(n.title)
    // Дві сторінки одного дня: показуємо ту, на якій щось є
    if (m && (!map.has(m[1]) || (!hasDayContent(map.get(m[1])!) && hasDayContent(n)))) map.set(m[1], n)
  }
  return map
}

/** Постійний id сторінки дня: пристрої, що створили її одночасно, дають одну нотатку, а не дві */
export const dailyId = (d: Date): string => `diary-${isoDay(d)}`

const emptyDiaryMeta = () => ({ diary: { events: [], attached: [] } })

/** Запис дня: наявний повертає, інакше створює порожню сторінку дня в теці «Щоденник». Повертає id */
export function openDailyNote(d: Date = new Date()): string {
  const existing = diaryEntries().get(isoDay(d))
  if (existing) return existing.id
  const id = dailyId(d)
  // Сторінку з цим id колись видаляли в кошик: повертаємо її замість створення двійника
  if (app.notes.some((n) => n.id === id)) {
    restoreNote(id)
    return id
  }
  const col = diaryCollection() ?? newDiaryCollection()
  const note = createNote({ id, title: dailyTitle(d), text: fillDate(DIARY_BODY, d), collectionId: col?.id ?? INBOX_ID, meta: emptyDiaryMeta() })
  void ensureHeader(note.id, d)
  return note.id
}

const PAGES_KEY = 'mynote.diary.autopages'
export const yearPagesOn = (): boolean => {
  try {
    return localStorage.getItem(PAGES_KEY) !== '0'
  } catch {
    return true
  }
}
export function setYearPages(on: boolean) {
  try {
    localStorage.setItem(PAGES_KEY, on ? '1' : '0')
  } catch {
    /* ігноруємо */
  }
}

let filling = false

/** Створює порожні сторінки днів від сьогодні до 31 грудня поточного року (нового року далі так само). Повертає, скільки створено */
export async function ensureYearPages(): Promise<number> {
  if (filling || !app.ready || !yearPagesOn()) return 0
  filling = true
  try {
    const today = new Date()
    const have = new Set(diaryEntries().keys())
    const taken = new Set(app.notes.map((n) => n.id))
    const todo: Date[] = []
    for (let d = new Date(today.getFullYear(), today.getMonth(), today.getDate()); d.getFullYear() === today.getFullYear(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      if (!have.has(isoDay(d)) && !taken.has(dailyId(d))) todo.push(d)
    }
    if (!todo.length) return 0
    // Сторінка на сьогодні створюється звичайним способом: з часом і курсом у заголовку
    if (isoDay(todo[0]) === isoDay(today)) openDailyNote(todo.shift()!)
    const col = diaryCollection() ?? newDiaryCollection()
    // Порціями, щоб застосунок не підвисав
    for (let i = 0; i < todo.length; i += 30) {
      for (const d of todo.slice(i, i + 30)) {
        createNote({ id: dailyId(d), title: dailyTitle(d), text: '', collectionId: col?.id ?? INBOX_ID, meta: emptyDiaryMeta() })
      }
      await new Promise((r) => setTimeout(r, 60))
    }
    return todo.length
  } finally {
    filling = false
  }
}
