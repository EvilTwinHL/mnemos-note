// Події «Спільних»: те саме, що в щоденнику (типи, повтори, нагадування), але запис лежить серед записів дня.
// Повтор лежить у дні, де подію створено, а в інші дні показується обчисленням.
import type { Item } from '../../core/joint'
import { addDays, isoOf, matches, parseIso } from '../diary/repeat'

export { addDays, isoOf, parseIso }

export interface Occurrence {
  ev: Item
  /** День цього повтору */
  iso: string
  /** День, у якому подію записано */
  source: string
}

/** Події за період: день → повтори, спершу на весь день, далі за часом */
export function occurrences(days: Record<string, Item[]>, from: string, to: string): Map<string, Occurrence[]> {
  const out = new Map<string, Occurrence[]>()
  const range: Date[] = []
  for (let d = parseIso(from); isoOf(d) <= to; d = addDays(d, 1)) range.push(d)
  const push = (o: Occurrence) => {
    const list = out.get(o.iso)
    if (list) list.push(o)
    else out.set(o.iso, [o])
  }
  for (const [source, items] of Object.entries(days)) {
    for (const ev of items) {
      if (ev.kind !== 'event' || ev.del) continue
      if (source >= from && source <= to) push({ ev, iso: source, source })
      if (!ev.repeat) continue
      const start = parseIso(source)
      for (const d of range) if (matches(ev, start, d)) push({ ev, iso: isoOf(d), source })
    }
  }
  for (const list of out.values()) list.sort((a, b) => (a.ev.time ?? '').localeCompare(b.ev.time ?? '') || a.ev.created - b.ev.created)
  return out
}

/** Коли нагадати: час початку (для події на весь день 09:00) мінус вказані хвилини */
export function remindAt(o: Occurrence): number | null {
  if (o.ev.remind === undefined) return null
  const [h, m] = (o.ev.time ?? '09:00').split(':').map(Number)
  const d = parseIso(o.iso)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime() - o.ev.remind * 60_000
}
