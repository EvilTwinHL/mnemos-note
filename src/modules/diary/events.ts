// Події й прикріплені нотатки щоденника. Усе зберігається в самій нотатці дня (meta.diary),
// тож синхронізується між пристроями разом з нотаткою, а текст дня лишається вільним.
import { nowStamp } from '../../core/clock'
import { logDayChanges, type DayData } from '../../core/daymerge'
import { showReminder } from '../../core/reminders'
import { app, newId, openNote, updateNote } from '../../core/store.svelte'
import type { Note } from '../../core/types'
import { showDayTitle } from '../../core/daytitle'
import type { DayWeather } from './weather.svelte'
import { diaryEntries, isoDay, openDailyNote } from './daily'
import { externalFired, externalOccs, markExternalFired } from './external.svelte'
import { addDays, matches, parseIso, type Repeat } from './repeat'
export { applyPreset, describeRepeat, presetOf, REPEAT_PRESETS, type Repeat, type RepeatPreset } from './repeat'
export { parseIso } from './repeat'

import { tt, LOCALE } from '../../core/i18n'
export type EventKind = 'event' | 'reminder' | 'task' | 'birthday'

export interface DiaryEvent {
  id: string
  title: string
  kind: EventKind
  emoji?: string
  /** Колір (hex зі світлої палітри тек) */
  color?: string
  /** Час початку «ГГ:ХХ»; без нього подія на весь день */
  start?: string
  end?: string
  /** За скільки хвилин до початку нагадати; без значення нагадування немає. Для події на весь день відлік від 09:00 */
  remind?: number
  /** Пов'язана нотатка (наприклад, меню ресторану) */
  noteId?: string
  place?: string
  /** Опис події (наприклад, запис, з якого її зроблено) */
  desc?: string
  /** Текст у пов'язаній нотатці, який підсвічується як «запланована подія» */
  src?: string
  /** Група подій (id теки в службовому корені груп): задає колір */
  group?: string
  done?: boolean
  repeat?: Repeat
  /** Крок повтору: раз на скільки днів, тижнів, місяців чи років (за замовчуванням 1) */
  every?: number
  /** Для тижневого повтору: дні тижня (0 = понеділок … 6 = неділя); без них повтор у той самий день тижня */
  weekdays?: number[]
  /** Повтор триває до цієї дати включно (2026-12-31) */
  until?: string
  /** Або всього стільки разів (разом із першою подією) */
  count?: number
  /** Дати повторів, для яких нагадування вже показано */
  fired?: string[]
}

/** Дані заголовка дня (час, курс НБУ, погода): показуються чипами в рядку властивостей, а не текстом у нотатці */
export interface DayHeader {
  time?: string
  usd?: number
  eur?: number
  weather?: DayWeather
  weather2?: DayWeather
}

export interface DayMeta {
  events: DiaryEvent[]
  /** Нотатки, прикріплені до дня */
  attached: string[]
  header?: DayHeader
  /** Настрій дня: 1–5 (трекер настрою) */
  mood?: number
  /** Звички, виконані цього дня (id зі списку звичок) */
  habits?: string[]
}

/** Одне входження події в конкретний день (для повторюваних їх багато) */
export interface Occ {
  ev: DiaryEvent
  /** Нотатка дня, у якій подію створено */
  noteId: string
  /** День входження */
  iso: string
  /** День, у якому подію створено */
  sourceIso: string
  /** Подія із зовнішнього календаря (Apple та інші): лише для читання */
  ext?: { name: string }
}

export const KINDS: { key: EventKind; label: string; plural: string }[] = [
  { key: 'event', label: tt('Подія'), plural: tt('Події') },
  { key: 'reminder', label: tt('Нагадування'), plural: tt('Нагадування') },
  { key: 'task', label: tt('Справа'), plural: tt('Справи') },
  { key: 'birthday', label: tt('День народження'), plural: tt('Дні народження') },
]

/** Колір за замовчуванням для типу (hex з палітри тек, у темній темі береться темний відповідник) */
export const KIND_COLOR: Record<EventKind, string> = {
  event: '#5E8FD6',
  reminder: '#E0792E',
  task: '#3E9B6B',
  birthday: '#DE6FA6',
}

export const REMIND_OPTIONS: { v: number | undefined; label: string }[] = [
  { v: undefined, label: tt('Без нагадування') },
  { v: 0, label: tt('У момент початку') },
  { v: 5, label: tt('За 5 хвилин') },
  { v: 15, label: tt('За 15 хвилин') },
  { v: 30, label: tt('За 30 хвилин') },
  { v: 60, label: tt('За годину') },
  { v: 120, label: tt('За 2 години') },
  { v: 1440, label: tt('За день') },
]

export const REPEAT_OPTIONS: { v: Repeat | undefined; label: string }[] = [
  { v: undefined, label: tt('Не повторювати') },
  { v: 'daily', label: tt('Щодня') },
  { v: 'weekly', label: tt('Щотижня') },
  { v: 'monthly', label: tt('Щомісяця') },
  { v: 'yearly', label: tt('Щороку') },
]

export const dayMeta = (n: Note | undefined): DayMeta => {
  const m = n?.meta?.diary as Partial<DayMeta> | undefined
  return {
    events: Array.isArray(m?.events) ? m!.events! : [],
    attached: Array.isArray(m?.attached) ? m!.attached! : [],
    header: m?.header && typeof m.header === 'object' ? m.header : undefined,
    // Поля мусять бути тут: зміни пишуться саме з цього об'єкта
    mood: typeof m?.mood === 'number' ? m.mood : undefined,
    habits: Array.isArray(m?.habits) ? m.habits : undefined,
  }
}

const byTime = (a: Occ, b: Occ) => {
  const ta = a.ev.start ?? ''
  const tb = b.ev.start ?? ''
  if (!ta !== !tb) return ta ? 1 : -1 // події на весь день зверху
  return ta.localeCompare(tb) || a.ev.title.localeCompare(b.ev.title, LOCALE)
}

/** Події за період (включно): день → входження, відсортовані за часом */
export function eventsInRange(from: Date, to: Date): Map<string, Occ[]> {
  const out = new Map<string, Occ[]>()
  const f = isoDay(from)
  const t = isoDay(to)
  const push = (iso: string, o: Occ) => {
    const list = out.get(iso)
    if (list) list.push(o)
    else out.set(iso, [o])
  }
  const days: Date[] = []
  for (let d = from; isoDay(d) <= t; d = addDays(d, 1)) days.push(d)
  for (const [sourceIso, note] of diaryEntries()) {
    const { events } = dayMeta(note)
    if (!events.length) continue
    const source = parseIso(sourceIso)
    for (const ev of events) {
      if (sourceIso >= f && sourceIso <= t) push(sourceIso, { ev, noteId: note.id, iso: sourceIso, sourceIso })
      if (ev.repeat) {
        for (const d of days) {
          const iso = isoDay(d)
          if (matches(ev, source, d)) push(iso, { ev, noteId: note.id, iso, sourceIso })
        }
      }
    }
  }
  // Події календарів, підключених для читання
  for (const [iso, list] of externalOccs(from, to)) {
    const cur = out.get(iso)
    if (cur) cur.push(...list)
    else out.set(iso, list)
  }
  for (const list of out.values()) list.sort(byTime)
  return out
}

export const eventsOn = (d: Date): Occ[] => eventsInRange(d, d).get(isoDay(d)) ?? []

// ---------- Зміни ----------

function writeMeta(noteId: string, fn: (m: DayMeta) => DayMeta) {
  const n = app.notes.find((x) => x.id === noteId)
  if (!n) return
  const raw = (n.meta?.diary ?? {}) as object
  const before = JSON.parse(JSON.stringify({ ...raw, ...dayMeta(n) })) as DayMeta
  const next = fn(JSON.parse(JSON.stringify(before)) as DayMeta)
  // Що й коли змінено: за цим пристрої зливають одну сторінку без втрат
  updateNote(noteId, { meta: { ...n.meta, diary: logDayChanges(before as unknown as DayData, next as unknown as DayData, nowStamp()) } })
}

export const setMood = (noteId: string, mood: number | undefined) => writeMeta(noteId, (m) => ({ ...m, mood }))

export const toggleHabit = (noteId: string, id: string) =>
  writeMeta(noteId, (m) => ({ ...m, habits: m.habits?.includes(id) ? m.habits.filter((h) => h !== id) : [...(m.habits ?? []), id] }))

/** Додає подію в сторінку дня (сторінку створює, якщо її ще немає). Повертає подію */
export function addEvent(day: Date, init: Partial<DiaryEvent> & { title: string }): DiaryEvent {
  const noteId = openDailyNote(day)
  const kind = init.kind ?? 'event'
  const ev: DiaryEvent = { ...init, id: newId(), kind }
  if (!ev.color) ev.color = KIND_COLOR[kind]
  if (kind === 'birthday') {
    ev.start = undefined
    ev.repeat ??= 'yearly'
    ev.emoji ??= '🎂'
  }
  writeMeta(noteId, (m) => ({ ...m, events: [...m.events, ev] }))
  return ev
}

export function saveEvent(noteId: string, ev: DiaryEvent) {
  writeMeta(noteId, (m) => ({ ...m, events: m.events.map((e) => (e.id === ev.id ? ev : e)) }))
}

export function removeEvent(noteId: string, evId: string) {
  writeMeta(noteId, (m) => ({ ...m, events: m.events.filter((e) => e.id !== evId) }))
}

/** Переносить подію на інший день (з усім повтором і нагадуванням) */
export function moveEvent(fromNoteId: string, ev: DiaryEvent, to: Date): string {
  const toNoteId = openDailyNote(to)
  if (toNoteId === fromNoteId) return toNoteId
  removeEvent(fromNoteId, ev.id)
  writeMeta(toNoteId, (m) => ({ ...m, events: [...m.events, { ...ev, fired: [] }] }))
  return toNoteId
}

export function toggleDone(noteId: string, ev: DiaryEvent) {
  saveEvent(noteId, { ...ev, done: !ev.done })
}

/** Записує дані заголовка дня (час, курс) у нотатку дня */
export function setHeader(noteId: string, header: DayHeader) {
  writeMeta(noteId, (m) => ({ ...m, header }))
}

export function attachNote(day: Date, noteId: string) {
  const dayNoteId = openDailyNote(day)
  if (dayNoteId === noteId) return
  writeMeta(dayNoteId, (m) => (m.attached.includes(noteId) ? m : { ...m, attached: [...m.attached, noteId] }))
}

export function detachNote(dayNoteId: string, noteId: string) {
  writeMeta(dayNoteId, (m) => ({ ...m, attached: m.attached.filter((x) => x !== noteId) }))
}

/** Дні, до яких прикріплена нотатка або подія з нею пов'язана */
export function daysWithNote(noteId: string): string[] {
  const out: string[] = []
  for (const [iso, n] of diaryEntries()) {
    const m = dayMeta(n)
    if (m.attached.includes(noteId) || m.events.some((e) => e.noteId === noteId)) out.push(iso)
  }
  return out.sort()
}

/** Сторінки дня в тому ж числі й місяці за минулі роки («цей день у минулому») */
export function pastYears(day: Date): { year: number; note: Note }[] {
  const tail = isoDay(day).slice(4)
  const out: { year: number; note: Note }[] = []
  for (const [iso, n] of diaryEntries()) {
    if (iso.slice(4) === tail && iso < isoDay(day)) out.push({ year: +iso.slice(0, 4), note: n })
  }
  return out.sort((a, b) => b.year - a.year)
}

/** Місяць як книга: Markdown з усіма днями, подіями, самопочуттям і текстом записів */
export function monthBook(year: number, month: number): string {
  const title = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(new Date(year, month, 1))
  const out: string[] = [`# ${title}`, '']
  const days = [...diaryEntries()].filter(([iso]) => +iso.slice(0, 4) === year && +iso.slice(5, 7) === month + 1).sort((a, b) => a[0].localeCompare(b[0]))
  const ref = (n: Note | undefined) => (n && n.title.trim() ? `[[${n.title.trim()}]]` : '')
  for (const [iso, n] of days) {
    const m = dayMeta(n)
    out.push(`## ${showDayTitle(n.title || iso)}`, '')
    for (const ev of m.events) {
      const link = ref(ev.noteId ? app.notes.find((x) => x.id === ev.noteId) : undefined)
      out.push(`- ${ev.start ? ev.start + ' ' : tt('(весь день) ')}${ev.emoji ? ev.emoji + ' ' : ''}${ev.title}${ev.place ? ', ' + ev.place : ''}${link ? ' ' + link : ''}`)
      if (ev.desc?.trim()) out.push(...ev.desc.trim().split('\n').map((l) => `  > ${l}`))
    }
    if (m.events.length) out.push('')
    const att = m.attached.map((id) => ref(app.notes.find((x) => x.id === id))).filter(Boolean)
    if (att.length) out.push(tt('Прикріплено: {join}', { join: att.join(', ') }), '')
    if (n.text.trim()) out.push(n.text.trim(), '')
  }
  return out.join('\n')
}

// ---------- Швидкий ввід ----------

const PICTO = /^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*/u

/** «14:00 обід у ресторані» → час і назва; «14:00-15:30 …» → ще й кінець; емодзі на початку назви стає значком */
export function parseQuick(text: string): { title: string; start?: string; end?: string; emoji?: string } | null {
  let s = text.trim()
  if (!s) return null
  const out: { title: string; start?: string; end?: string; emoji?: string } = { title: '' }
  const t = /^(\d{1,2})[:.](\d{2})(?:\s*[-–—]\s*(\d{1,2})[:.](\d{2}))?\s*/.exec(s)
  const pad = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`
  if (t && +t[1] < 24 && +t[2] < 60) {
    out.start = pad(t[1], t[2])
    if (t[3] && +t[3] < 24 && +t[4] < 60) out.end = pad(t[3], t[4])
    s = s.slice(t[0].length)
  }
  const e = PICTO.exec(s)
  if (e) {
    out.emoji = e[1]
    s = s.slice(e[0].length)
  }
  out.title = s.trim()
  return out.title ? out : null
}

/** Події, пов'язані з нотаткою (з її тексту чи кнопкою): за днем і часом від ранку до вечора */
export function eventsForNote(noteId: string): Occ[] {
  const out: Occ[] = []
  for (const [sourceIso, n] of diaryEntries()) {
    for (const ev of dayMeta(n).events) if (ev.noteId === noteId) out.push({ ev, noteId: n.id, iso: sourceIso, sourceIso })
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso) || (a.ev.start ?? '').localeCompare(b.ev.start ?? ''))
}

/** Старі сторінки дня мали курс і час першим рядком тексту (*🕘 16:33 · 💱 USD 41,35 · EUR 44,12*): переносимо їх у чипи й прибираємо з тексту */
export function repairDiary() {
  const num = (s: string | undefined) => (s ? parseFloat(s.replace(',', '.')) : undefined)
  for (const n of diaryEntries().values()) {
    const dm = JSON.parse(JSON.stringify(dayMeta(n))) as DayMeta
    let changed = false
    // Події без id (були створені з вікна в ранніх бета-версіях) отримують id
    for (const ev of dm.events) {
      if (!ev.id) {
        ev.id = newId()
        changed = true
      }
    }
    let text = n.text
    const m = /^\s*[*_]([^*_\n]*(?:🕘|💱)[^*_\n]*)[*_][ \t]*(?:\n+|$)/.exec(n.text)
    if (m) {
      const line = m[1]
      const header: DayHeader = { ...dm.header }
      const t = /🕘\s*(\d{1,2}:\d{2})/.exec(line)
      if (t) header.time = t[1]
      const usd = num(/USD\s*([\d.,]+)/.exec(line)?.[1])
      const eur = num(/EUR\s*([\d.,]+)/.exec(line)?.[1])
      if (usd) header.usd = usd
      if (eur) header.eur = eur
      dm.header = header
      text = n.text.slice(m[0].length)
      changed = true
    }
    if (changed) updateNote(n.id, { text, meta: { ...n.meta, diary: dm } })
  }
}

/** Наступні заплановані події (без виконаних) від сьогодні на найближчі дні */
export function upcoming(from: Date, days = 60, limit = 8): Occ[] {
  const map = eventsInRange(from, addDays(from, days))
  const out: Occ[] = []
  for (const iso of [...map.keys()].sort()) for (const o of map.get(iso)!) if (!o.ev.done) out.push(o)
  return out.slice(0, limit)
}

const MD_PREFIX = /^\s*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|>\s*)/

/** Чернетка події із записаних слів: перший рядок стає назвою, решта описом; усе підсвічується в нотатці-джерелі */
export function draftFromText(text: string, note: Note): Partial<DiaryEvent> {
  const lines = text
    .split('\n')
    .map((l) => l.replace(MD_PREFIX, '').trim())
    .filter(Boolean)
  const parsed = parseQuick(lines[0] ?? '') // «14:00 обід…» у першому рядку задає час
  const title = (parsed?.title ?? lines[0] ?? note.title ?? '').slice(0, 90)
  return {
    title,
    start: parsed?.start,
    end: parsed?.end,
    emoji: parsed?.emoji,
    desc: lines.join('\n') || undefined,
    src: lines.slice(0, 6).join('\n'),
    noteId: note.id,
  }
}

// ---------- Нагадування про події ----------

const occTime = (o: Occ): number | null => {
  const d = parseIso(o.iso)
  const [h, m] = o.ev.start ? o.ev.start.split(':').map(Number) : [9, 0]
  if (o.ev.remind === undefined) return null
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime() - o.ev.remind * 60_000
}

/** Майбутні нагадування на найближчі дні для серверу (push з закритим застосунком). Минулі не передаємо: їх сервер уже розіслав */
export function eventPushItems(days = 14): { k: string; at: number; t: string }[] {
  const now = Date.now()
  const today = new Date()
  const items: { k: string; at: number; t: string }[] = []
  for (const list of eventsInRange(today, addDays(today, days)).values()) {
    for (const o of list) {
      const key = `${o.ev.id}|${o.iso}`
      if (o.ev.done || o.ev.fired?.includes(o.iso) || (o.ext && externalFired(key))) continue
      const at = occTime(o)
      if (at === null || at <= now) continue
      const when = o.ev.start ? ` · ${o.ev.start}` : ''
      items.push({ k: key, at, t: `${o.ev.emoji ? o.ev.emoji + ' ' : ''}${o.ev.title}${when}${o.ev.place ? ` · ${o.ev.place}` : ''}` })
    }
  }
  return items.sort((a, b) => a.at - b.at).slice(0, 300)
}

/** Показує нагадування про події, час яких настав (перевіряється разом з нагадуваннями нотаток) */
export function checkEventReminders() {
  if (!app.ready) return
  const now = Date.now()
  const today = new Date()
  const map = eventsInRange(addDays(today, -1), addDays(today, 2))
  for (const list of map.values()) {
    for (const o of list) {
      const key = `${o.ev.id}|${o.iso}`
      if (o.ev.done || o.ev.fired?.includes(o.iso) || (o.ext && externalFired(key))) continue
      const at = occTime(o)
      if (at === null || at > now || now - at > 12 * 3_600_000) continue
      const when = o.ev.start ?? tt('сьогодні')
      if (o.ext) markExternalFired(key)
      else saveEvent(o.noteId, { ...o.ev, fired: [...(o.ev.fired ?? []).slice(-8), o.iso] })
      showReminder(`${o.ev.emoji ? o.ev.emoji + ' ' : ''}${o.ev.title}`, `${when}${o.ev.place ? ` · ${o.ev.place}` : ''}`, () => {
        if (o.ev.noteId) openNote(o.ev.noteId)
        else if (o.noteId) openNote(o.noteId)
      })
    }
  }
}
