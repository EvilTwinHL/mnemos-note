// Події «Спільних»: те саме, що в щоденнику (типи, повтори, нагадування), але запис лежить серед записів дня.
// Повтор лежить у дні, де подію створено, а в інші дні показується обчисленням.
// Час події записаний у часовому поясі ev.tz; кожен бачить його у своєму (перехід на літній час враховано).
import type { Item } from '../../core/joint'
import { addDays, isoOf, matches, parseIso } from '../diary/repeat'

export { addDays, isoOf, parseIso }

export interface Occurrence {
  ev: Item
  /** День і час, як їх бачить той, хто дивиться */
  iso: string
  time?: string
  end?: string
  /** День, у якому подію записано */
  source: string
  /** День цього повтору в часовому поясі події */
  own: string
}

const two = (n: number) => String(n).padStart(2, '0')
const clock = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`

/** Стара назва поясу Києва, яку досі віддають деякі пристрої */
export const zoneName = (tz: string): string => (tz === 'Europe/Kiev' ? 'Europe/Kyiv' : tz)
export const deviceZone = (): string => zoneName(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')

/** На скільки пояс випереджає UTC у цей момент, мс */
function offset(tz: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - Math.floor(at / 60_000) * 60_000
}

/** Момент часу для «дата й година в поясі tz»; невідомий пояс рахується як місцевий */
export function momentOf(iso: string, time: string, tz?: string): number {
  const [h, m] = time.split(':').map(Number)
  const d = parseIso(iso)
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime()
  if (!tz) return local
  try {
    const wall = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), h, m)
    const first = wall - offset(tz, wall)
    return wall - offset(tz, first)
  } catch {
    return local
  }
}

/** Повтор, що випав на день own, очима того, хто дивиться */
export function occurrenceOn(ev: Item, source: string, own: string): Occurrence {
  if (!ev.time || !ev.tz) return { ev, source, own, iso: own, time: ev.time, end: ev.end }
  const start = new Date(momentOf(own, ev.time, ev.tz))
  const end = ev.end ? clock(new Date(momentOf(own, ev.end, ev.tz))) : undefined
  return { ev, source, own, iso: isoOf(start), time: clock(start), end }
}

/** Дні після from: count днів підряд або лише будні (пн–пт) */
export function nextDays(from: string, count: number, weekdaysOnly: boolean): string[] {
  const out: string[] = []
  for (let d = addDays(parseIso(from), 1); out.length < count && isoOf(d) < '9999'; d = addDays(d, 1)) {
    if (!weekdaysOnly || (d.getDay() !== 0 && d.getDay() !== 6)) out.push(isoOf(d))
  }
  return out
}

/** Події за період: день → повтори, спершу на весь день, далі за часом */
export function occurrences(days: Record<string, Item[]>, from: string, to: string): Map<string, Occurrence[]> {
  const out = new Map<string, Occurrence[]>()
  // Із запасом на добу: різниця поясів може перенести подію на сусідній день
  const first = isoOf(addDays(parseIso(from), -1))
  const last = isoOf(addDays(parseIso(to), 1))
  const range: Date[] = []
  for (let d = parseIso(first); isoOf(d) <= last; d = addDays(d, 1)) range.push(d)
  const push = (o: Occurrence) => {
    if (o.iso < from || o.iso > to) return
    const list = out.get(o.iso)
    if (list) list.push(o)
    else out.set(o.iso, [o])
  }
  for (const [source, items] of Object.entries(days)) {
    for (const ev of items) {
      if (ev.kind !== 'event' || ev.del) continue
      if (source >= first && source <= last) push(occurrenceOn(ev, source, source))
      if (!ev.repeat) continue
      const start = parseIso(source)
      for (const d of range) if (matches(ev, start, d)) push(occurrenceOn(ev, source, isoOf(d)))
    }
  }
  for (const [iso, list] of out) out.set(iso, arrange(list))
  return out
}

/**
 * Порядок подій дня: за часом, а переставлені вручну тримаються свого порядку.
 * Нова подія стає перед першою переставленою з пізнішим часом.
 */
function arrange(list: Occurrence[]): Occurrence[] {
  const byTime = (a: Occurrence, b: Occurrence) => (a.time ?? '').localeCompare(b.time ?? '') || a.ev.created - b.ev.created
  const out = list.filter((o) => o.ev.order !== undefined).sort((a, b) => a.ev.order! - b.ev.order! || byTime(a, b))
  for (const o of list.filter((x) => x.ev.order === undefined).sort(byTime)) {
    const at = out.findIndex((x) => byTime(o, x) < 0)
    out.splice(at < 0 ? out.length : at, 0, o)
  }
  return out
}

/** Коли нагадати: час початку (для події на весь день 09:00) мінус вказані хвилини */
export function remindAt(o: Occurrence): number | null {
  if (o.ev.remind === undefined || o.ev.skip?.includes(o.own)) return null
  return momentOf(o.own, o.ev.time ?? '09:00', o.ev.time ? o.ev.tz : undefined) - o.ev.remind * 60_000
}
