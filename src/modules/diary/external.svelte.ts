// Календарі, підключені до щоденника для читання (Apple Календар через «Публічний календар», Google, будь-який iCalendar).
// Список календарів синхронізується з профілем, а самі події кожен пристрій завантажує сам (сервер читає календар
// за посиланням, бо браузер через CORS не може). Події показуються в календарі й розкладі, їх не можна змінити тут.
import { lang } from '../../core/i18n'
import { activeProfileId } from '../../core/profiles'
import { serverCall } from '../../core/sync.svelte'
import type { DiaryEvent, Occ } from './events'
import { icsUrl, parseIcs, type IcsEvent } from './ics'
import { addDays, isoOf, matches, parseIso } from './repeat'

import { tt } from '../../core/i18n'
export interface CalSub {
  id: string
  name: string
  url: string
  color: string
  enabled: boolean
  /** Лише державні свята (без неофіційних і релігійних): для календарів свят */
  official?: boolean
}

interface SubData {
  fetched: number
  events: IcsEvent[]
  error?: string
}

const sfx = activeProfileId() ?? 'guest'
const SUBS_KEY = `mynote.diary.cals.${sfx}`
const DATA_KEY = `mynote.diary.calcache.${sfx}`
const FIRED_KEY = `mynote.diary.calfired.${sfx}`
const REFRESH_MS = 10 * 60_000
const KEEP_BACK_DAYS = 62

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    return v ?? fallback
  } catch {
    return fallback
  }
}

export const external = $state({
  subs: readJson<CalSub[]>(SUBS_KEY, []),
  data: readJson<Record<string, SubData>>(DATA_KEY, {}),
  busy: false,
})

function saveSubs() {
  try {
    localStorage.setItem(SUBS_KEY, JSON.stringify(external.subs))
  } catch {
    /* ігноруємо */
  }
}
function saveData() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(external.data))
  } catch {
    // Не вмістилось у сховище: лишаємо події лише в пам'яті до наступного оновлення
  }
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8))

/** Країни, для яких є публічний календар свят Google (назви подій українською) */
const HOLIDAYS_UK: { id: string; label: string }[] = [
  { id: 'uk.ukrainian', label: tt('Україна') },
  { id: 'uk.turkish', label: tt('Туреччина') },
  { id: 'uk.usa', label: tt('США') },
  { id: 'uk.canadian', label: tt('Канада') },
  { id: 'uk.uk', label: tt('Велика Британія') },
  { id: 'uk.irish', label: tt('Ірландія') },
  { id: 'uk.polish', label: tt('Польща') },
  { id: 'uk.german', label: tt('Німеччина') },
  { id: 'uk.austrian', label: tt('Австрія') },
  { id: 'uk.french', label: tt('Франція') },
  { id: 'uk.italian', label: tt('Італія') },
  { id: 'uk.spain', label: tt('Іспанія') },
  { id: 'uk.portuguese', label: tt('Португалія') },
  { id: 'uk.dutch', label: tt('Нідерланди') },
  { id: 'uk.czech', label: tt('Чехія') },
  { id: 'uk.slovak', label: tt('Словаччина') },
  { id: 'uk.hungarian', label: tt('Угорщина') },
  { id: 'uk.romanian', label: tt('Румунія') },
  { id: 'uk.bulgarian', label: tt('Болгарія') },
  { id: 'uk.greek', label: tt('Греція') },
  { id: 'uk.lithuanian', label: tt('Литва') },
  { id: 'uk.latvian', label: tt('Латвія') },
  { id: 'uk.swedish', label: tt('Швеція') },
  { id: 'uk.norwegian', label: tt('Норвегія') },
  { id: 'uk.finnish', label: tt('Фінляндія') },
  { id: 'uk.danish', label: tt('Данія') },
  { id: 'uk.japanese', label: tt('Японія') },
  { id: 'uk.china', label: tt('Китай') },
  { id: 'uk.south_korea', label: tt('Південна Корея') },
  { id: 'uk.indian', label: tt('Індія') },
  { id: 'uk.brazilian', label: tt('Бразилія') },
  { id: 'uk.mexican', label: tt('Мексика') },
  { id: 'en.australian', label: tt('Австралія') },
]
/** Ідентифікатор календаря свят Google починається з мови назв свят: uk. або en. */
export const HOLIDAY_COUNTRIES = HOLIDAYS_UK.map((c) => ({ ...c, id: c.id.replace(/^uk\./, lang + '.') }))

const holidayUrl = (id: string) => `https://calendar.google.com/calendar/ical/${id}%23holiday%40group.v.calendar.google.com/public/basic.ics`

/** Додає календар державних свят країни. Повертає false, якщо він уже підключений */
export function addHolidayCalendar(id: string): boolean {
  const c = HOLIDAY_COUNTRIES.find((x) => x.id === id)
  if (!c) return false
  const url = holidayUrl(id)
  if (external.subs.some((s) => s.url === url)) return false
  const sub = addCalendar(tt('Свята: {label}', { label: c.label }), url, '#DE6FA6')
  patchCalendar(sub.id, { official: true })
  return true
}

/** Державне свято, а не неофіційне чи релігійне: за описом події в календарях свят Google */
const isOfficial = (e: IcsEvent): boolean => !e.desc || /^(Державне свято|Public holiday)(?! in )/i.test(e.desc)
export const isHolidayUrl = (url: string): boolean => /holiday(%40|@)group\.v\.calendar\.google\.com/i.test(url) || /%23holiday/i.test(url)

export function addCalendar(name: string, url: string, color: string): CalSub {
  const sub: CalSub = { id: newId(), name: name.trim() || tt('Календар'), url: url.trim(), color, enabled: true }
  external.subs.push(sub)
  saveSubs()
  void refreshCalendar(sub.id)
  return sub
}

export function removeCalendar(id: string) {
  external.subs = external.subs.filter((s) => s.id !== id)
  delete external.data[id]
  saveSubs()
  saveData()
}

export function patchCalendar(id: string, patch: Partial<Pick<CalSub, 'name' | 'color' | 'enabled' | 'official'>>) {
  const s = external.subs.find((x) => x.id === id)
  if (!s) return
  Object.assign(s, patch)
  saveSubs()
}

/** Список календарів, який прийшов з профілю (події лишаються з кешу, нові завантажуються) */
export function applySubs(list: CalSub[]) {
  if (!Array.isArray(list)) return
  const known = new Set(external.subs.map((s) => s.id))
  external.subs = list.filter((s) => s && typeof s.id === 'string' && typeof s.url === 'string').map((s) => ({ id: s.id, name: String(s.name ?? tt('Календар')), url: s.url, color: s.color || '#5E8FD6', enabled: s.enabled !== false, official: s.official === true }))
  for (const id of Object.keys(external.data)) if (!external.subs.some((s) => s.id === id)) delete external.data[id]
  saveSubs()
  saveData()
  for (const s of external.subs) if (!known.has(s.id)) void refreshCalendar(s.id)
}

/** Завантажує один календар і оновлює кеш; помилку зберігає, а старі події лишає */
export async function refreshCalendar(id: string): Promise<void> {
  const sub = external.subs.find((s) => s.id === id)
  if (!sub) return
  try {
    const res = await serverCall<{ text: string }>('/ics/fetch', { url: icsUrl(sub.url) })
    const all = parseIcs(res.text)
    const limit = isoOf(addDays(new Date(), -KEEP_BACK_DAYS))
    // Давні одноразові події не тримаємо: вони не показуються й займають місце
    const events = all.filter((e) => e.repeat || e.date >= limit || (e.until ?? '') >= limit).slice(0, 3000)
    external.data[id] = { fetched: Date.now(), events }
  } catch (e) {
    external.data[id] = { fetched: external.data[id]?.fetched ?? 0, events: external.data[id]?.events ?? [], error: e instanceof Error ? e.message : String(e) }
  }
  saveData()
}

export async function refreshAll(): Promise<void> {
  if (external.busy) return
  external.busy = true
  try {
    await Promise.all(external.subs.filter((s) => s.enabled).map((s) => refreshCalendar(s.id)))
  } finally {
    external.busy = false
  }
}

let timer: ReturnType<typeof setInterval> | undefined

/** Автоматичне оновлення: одразу й далі кожні 10 хвилин, поки застосунок відкритий */
export function startExternal(): () => void {
  const tick = () => {
    if (external.subs.some((s) => s.enabled) && typeof document !== 'undefined' && document.visibilityState === 'visible') void refreshAll()
  }
  const first = setTimeout(tick, 2000)
  timer = setInterval(tick, REFRESH_MS)
  const onVis = () => {
    const stale = external.subs.some((s) => s.enabled && Date.now() - (external.data[s.id]?.fetched ?? 0) > REFRESH_MS)
    if (document.visibilityState === 'visible' && stale) tick()
  }
  document.addEventListener('visibilitychange', onVis)
  return () => {
    clearTimeout(first)
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVis)
  }
}

const toEvent = (sub: CalSub, e: IcsEvent): DiaryEvent => ({
  id: `x:${sub.id}:${e.uid}`,
  title: e.title,
  kind: 'event',
  color: sub.color,
  start: e.start,
  end: e.end,
  place: e.place,
  desc: e.desc,
  remind: e.remind,
})

/** Входження подій зовнішніх календарів за період: день → події (час, повтори, винятки враховано) */
export function externalOccs(from: Date, to: Date): Map<string, Occ[]> {
  const out = new Map<string, Occ[]>()
  const days: Date[] = []
  const last = isoOf(to)
  for (let d = from; isoOf(d) <= last; d = addDays(d, 1)) days.push(d)
  for (const sub of external.subs) {
    if (!sub.enabled) continue
    for (const e of external.data[sub.id]?.events ?? []) {
      if (sub.official && !isOfficial(e)) continue
      const source = parseIso(e.date)
      for (const d of days) {
        const iso = isoOf(d)
        if (e.exdates.includes(iso)) continue
        if (iso === e.date || (e.repeat && matches(e, source, d))) {
          const list = out.get(iso)
          const occ: Occ = { ev: toEvent(sub, e), noteId: '', iso, sourceIso: e.date, ext: { name: sub.name } }
          if (list) list.push(occ)
          else out.set(iso, [occ])
        }
      }
    }
  }
  return out
}

// Нагадування про події зовнішніх календарів: що вже показано, пам'ятаємо на пристрої
const fired = new Set<string>(readJson<string[]>(FIRED_KEY, []))
export const externalFired = (key: string) => fired.has(key)
export function markExternalFired(key: string) {
  fired.add(key)
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify([...fired].slice(-300)))
  } catch {
    /* ігноруємо */
  }
}