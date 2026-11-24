// Розбір календаря iCalendar (.ics) з Apple Календаря та інших: події, повтори, винятки, нагадування.
// Час переводиться у місцевий час пристрою. Чиста логіка без залежності від застосунку (див. worker/test/ics-test.ts).
import type { Repeat } from './repeat'

import { tt } from '../../core/i18n'
export interface IcsEvent {
  uid: string
  title: string
  desc?: string
  place?: string
  /** День першої події (місцевий): 2026-11-24 */
  date: string
  /** Час початку «ГГ:ХХ» (місцевий); без нього подія на весь день */
  start?: string
  end?: string
  repeat?: Repeat
  every?: number
  weekdays?: number[]
  until?: string
  count?: number
  /** Дні (місцеві), коли повтор скасовано або перенесено */
  exdates: string[]
  /** За скільки хвилин до початку нагадати (з VALARM) */
  remind?: number
  /** Складне правило повтору (наприклад, «другий вівторок місяця»): береться лише перша подія */
  partial?: boolean
}

interface Prop {
  name: string
  params: Record<string, string>
  value: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const isoParts = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`

function unfold(text: string): string[] {
  return text.replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n')
}

function parseLine(line: string): Prop | null {
  // NAME;PARAM=значення;PARAM="з двокрапкою":значення
  let i = 0
  let inQuote = false
  for (; i < line.length; i++) {
    const c = line[i]
    if (c === '"') inQuote = !inQuote
    else if (c === ':' && !inQuote) break
  }
  if (i >= line.length) return null
  const head = line.slice(0, i)
  const value = line.slice(i + 1)
  const parts: string[] = []
  let cur = ''
  inQuote = false
  for (const c of head) {
    if (c === '"') inQuote = !inQuote
    if (c === ';' && !inQuote) {
      parts.push(cur)
      cur = ''
    } else cur += c
  }
  parts.push(cur)
  const params: Record<string, string> = {}
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=')
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '')
  }
  return { name: parts[0].toUpperCase(), params, value }
}

const unescapeText = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')

/** Зсув часової зони tz відносно UTC у мс для моменту ts */
function zoneOffset(ts: number, tz: string): number {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
  const p: Record<string, number> = {}
  for (const x of f.formatToParts(new Date(ts))) if (x.type !== 'literal') p[x.type] = Number(x.value)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ts / 1000) * 1000
}

/** Настінний час у зоні tz → момент (мс) */
function instantOf(y: number, mo: number, d: number, h: number, mi: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  let t = guess - zoneOffset(guess, tz)
  t = guess - zoneOffset(t, tz)
  return t
}

function validZone(tz: string | undefined): string | undefined {
  if (!tz) return undefined
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return undefined
  }
}

interface Local {
  date: string
  time?: string
  allDay: boolean
}

/** Значення DTSTART/DTEND/EXDATE → місцева дата й час */
function toLocal(value: string, params: Record<string, string>, localZone?: string): Local | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim())
  if (!m) return null
  const [y, mo, d] = [+m[1], +m[2], +m[3]]
  if (m[4] === undefined || params.VALUE === 'DATE') return { date: isoParts(y, mo, d), allDay: true }
  const h = +m[4]
  const mi = +m[5]
  const zone = validZone(params.TZID)
  let instant: number | null = null
  if (m[7]) instant = Date.UTC(y, mo - 1, d, h, mi)
  else if (zone) instant = instantOf(y, mo, d, h, mi, zone)
  if (instant === null) return { date: isoParts(y, mo, d), time: `${pad2(h)}:${pad2(mi)}`, allDay: false } // «плаваючий» час
  const lz = validZone(localZone)
  const f = new Intl.DateTimeFormat('en-US', { timeZone: lz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
  const p: Record<string, number> = {}
  for (const x of f.formatToParts(new Date(instant))) if (x.type !== 'literal') p[x.type] = Number(x.value)
  return { date: isoParts(p.year, p.month, p.day), time: `${pad2(p.hour)}:${pad2(p.minute)}`, allDay: false }
}

const addDaysIso = (iso: string, n: number): string => {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return isoParts(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}
const daysBetween = (a: string, b: string): number => {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5)
}

const DAY_CODE: Record<string, number> = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 }
const FREQ: Record<string, Repeat> = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' }

/** «-PT15M», «-PT1H», «-P1D», «-P1DT9H» → хвилини до початку (лише відносно початку) */
function triggerMinutes(v: string): number | undefined {
  const m = /^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim())
  if (!m) return undefined
  const mins = (+m[2] || 0) * 10080 + (+m[3] || 0) * 1440 + (+m[4] || 0) * 60 + (+m[5] || 0)
  // «+PT0S» чи додатний зсув означає нагадування після початку: не підтримуємо
  return m[1] === '-' || mins === 0 ? mins : undefined
}

interface Raw {
  props: Prop[]
  alarms: number[]
}

export function parseIcs(text: string, opts: { localZone?: string } = {}): IcsEvent[] {
  const lines = unfold(text)
  const raws: Raw[] = []
  let cur: Raw | null = null
  let alarm = false
  for (const line of lines) {
    const up = line.trim().toUpperCase()
    if (up === 'BEGIN:VEVENT') {
      cur = { props: [], alarms: [] }
      alarm = false
    } else if (up === 'END:VEVENT') {
      if (cur) raws.push(cur)
      cur = null
    } else if (!cur) continue
    else if (up === 'BEGIN:VALARM') alarm = true
    else if (up === 'END:VALARM') alarm = false
    else {
      const p = parseLine(line)
      if (!p) continue
      if (alarm) {
        if (p.name === 'TRIGGER' && p.params.RELATED?.toUpperCase() !== 'END' && p.params.VALUE?.toUpperCase() !== 'DATE-TIME') {
          const mins = triggerMinutes(p.value)
          if (mins !== undefined) cur.alarms.push(mins)
        }
      } else cur.props.push(p)
    }
  }

  const masters: IcsEvent[] = []
  const overrides: { uid: string; rid: string; ev: IcsEvent }[] = []
  for (const r of raws) {
    const get = (n: string) => r.props.find((p) => p.name === n)
    if (get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED') continue
    const uid = get('UID')?.value.trim() || `${get('DTSTART')?.value}-${get('SUMMARY')?.value}`
    const ds = get('DTSTART')
    if (!ds) continue
    const st = toLocal(ds.value, ds.params, opts.localZone)
    if (!st) continue
    const de = get('DTEND')
    const en = de ? toLocal(de.value, de.params, opts.localZone) : null
    const ev: IcsEvent = {
      uid,
      title: unescapeText(get('SUMMARY')?.value ?? '').trim() || tt('(без назви)'),
      date: st.date,
      exdates: [],
    }
    const desc = unescapeText(get('DESCRIPTION')?.value ?? '').trim()
    if (desc) ev.desc = desc.slice(0, 2000)
    const place = unescapeText(get('LOCATION')?.value ?? '').trim()
    if (place) ev.place = place.slice(0, 200)
    if (!st.allDay) {
      ev.start = st.time
      if (en && !en.allDay && en.date === st.date && en.time && en.time > (st.time ?? '')) ev.end = en.time
    }
    if (r.alarms.length) ev.remind = Math.max(...r.alarms)

    const rr = get('RRULE')
    if (rr) {
      const rule: Record<string, string> = {}
      for (const part of rr.value.split(';')) {
        const eq = part.indexOf('=')
        if (eq > 0) rule[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).toUpperCase()
      }
      const freq = FREQ[rule.FREQ ?? '']
      const hardMonthly = freq === 'monthly' && (rule.BYDAY || rule.BYSETPOS || (rule.BYMONTHDAY && rule.BYMONTHDAY !== String(+st.date.slice(8))))
      const hardYearly = freq === 'yearly' && (rule.BYDAY || rule.BYSETPOS || (rule.BYMONTH && rule.BYMONTH !== String(+st.date.slice(5, 7))))
      const hardDaily = freq === 'daily' && rule.BYDAY
      if (!freq || hardMonthly || hardYearly || hardDaily || rule.BYHOUR || rule.BYMINUTE) ev.partial = true
      else {
        ev.repeat = freq
        const every = Number(rule.INTERVAL)
        if (every > 1) ev.every = Math.min(99, Math.floor(every))
        if (freq === 'weekly' && rule.BYDAY) {
          const wd = rule.BYDAY.split(',').map((c) => DAY_CODE[c.replace(/^[+-]?\d*/, '')]).filter((n) => n !== undefined)
          if (wd.length) ev.weekdays = [...new Set(wd)].sort()
        }
        if (rule.COUNT && Number(rule.COUNT) > 0) ev.count = Number(rule.COUNT)
        // Межа повтору: беремо її дату як є (без зсуву зони), щоб «до 31 грудня» не стало «до 1 січня»
        const u = /^(\d{4})(\d{2})(\d{2})/.exec(rule.UNTIL ?? '')
        if (u) ev.until = isoParts(+u[1], +u[2], +u[3])
      }
    }
    for (const x of r.props.filter((p) => p.name === 'EXDATE')) {
      for (const v of x.value.split(',')) {
        const l = toLocal(v, x.params, opts.localZone)
        if (l) ev.exdates.push(l.date)
      }
    }
    // Подія на кілька днів на весь день: окремі події на кожен день (до двох тижнів)
    const span = st.allDay && en?.allDay ? daysBetween(st.date, en.date) : 1
    const rid = get('RECURRENCE-ID')
    if (rid) {
      const l = toLocal(rid.value, rid.params, opts.localZone)
      overrides.push({ uid, rid: l?.date ?? st.date, ev })
      continue
    }
    if (span > 1 && !ev.repeat) {
      for (let i = 0; i < Math.min(span, 14); i++) masters.push({ ...ev, uid: `${uid}#${i}`, date: addDaysIso(st.date, i), title: i === 0 ? ev.title : tt('{title} (день {n}/{min})', { title: ev.title, n: i + 1, min: Math.min(span, 14) }) })
    } else masters.push(ev)
  }
  // Перенесений чи змінений повтор: оригінал цього дня прибираємо, зміну додаємо окремою подією
  for (const o of overrides) {
    const base = masters.find((m) => m.uid === o.uid)
    if (base) base.exdates.push(o.rid)
    masters.push({ ...o.ev, uid: `${o.uid}@${o.rid}`, repeat: undefined, every: undefined, weekdays: undefined, until: undefined, count: undefined, exdates: [] })
  }
  return masters
}

/** Адреса календаря: webcal:// → https:// */
export const icsUrl = (u: string): string => u.trim().replace(/^webcal:\/\//i, 'https://')
