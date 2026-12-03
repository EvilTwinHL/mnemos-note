// «Вага» (перенесено з WTrack): одне зважування на день для кожної людини. Записи (kind 'weigh') лежать у днях,
// ціль і зріст (kind 'wgoal') у книзі. Без Svelte: рахується й перевіряється окремо.
import { isIsoDay, WEIGHT_MAX, WEIGHT_MIN, type Item, type Who } from '../../core/joint'

const DAY_MS = 86_400_000

export const weighId = (who: Who): string => `weigh-${who}`
export const goalId = (who: Who): string => `wgoal-${who}`

export interface Weigh {
  day: string
  item: Item
  kg: number
}

const stamp = (day: string): number => Date.parse(`${day}T00:00:00Z`)

/** Зважування людини, найдавніші перші */
export function weighsOf(days: Record<string, Item[]>, who: Who): Weigh[] {
  const out: Weigh[] = []
  for (const [day, items] of Object.entries(days)) {
    const item = items.find((i) => i.kind === 'weigh' && !i.del && (i.who ?? 'o') === who)
    if (item?.kg) out.push({ day, item, kg: item.kg })
  }
  return out.sort((a, b) => a.day.localeCompare(b.day))
}

export const goalOf = (book: Item[], who: Who): Item | undefined => book.find((i) => i.id === goalId(who) && i.kind === 'wgoal' && !i.del)

/** Згладжена лінія: добові коливання ваги це переважно вода. Півперіод у днях, тож пропуски враховано */
export function trendOf(list: Weigh[], halfLifeDays = 7): number[] {
  const out: number[] = []
  list.forEach((w, i) => {
    if (!i) return out.push(w.kg)
    const gap = Math.max(0, (stamp(w.day) - stamp(list[i - 1].day)) / DAY_MS)
    const alpha = 1 - Math.pow(0.5, gap / halfLifeDays)
    out.push(out[i - 1] + alpha * (w.kg - out[i - 1]))
  })
  return out
}

/** Темп у кг за тиждень за останні 28 днів по згладженій лінії; null, якщо даних замало */
export function ratePerWeek(list: Weigh[], windowDays = 28): number | null {
  if (list.length < 2) return null
  const trend = trendOf(list)
  const cutoff = stamp(list[list.length - 1].day) - windowDays * DAY_MS
  const pts = list.map((w, i) => ({ x: stamp(w.day) / DAY_MS, y: trend[i] })).filter((p) => p.x * DAY_MS >= cutoff)
  if (pts.length < 2) return null
  const n = pts.length
  const mx = pts.reduce((s, p) => s + p.x, 0) / n
  const my = pts.reduce((s, p) => s + p.y, 0) / n
  const denom = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0)
  if (denom < 1e-9) return null
  return (pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / denom) * 7
}

/** День, коли ціль буде досягнута за поточним темпом; null, якщо темп веде не туди або надто повільний */
export function goalDay(current: number, goal: number, perWeek: number | null, today: string): string | null {
  const left = goal - current
  if (Math.abs(left) < 0.05) return today
  if (perWeek === null || Math.abs(perWeek) < 0.01) return null
  const weeks = left / perWeek
  if (weeks < 0 || weeks > 520) return null
  return new Date(stamp(today) + Math.round(weeks * 7) * DAY_MS).toISOString().slice(0, 10)
}

export type Range = 7 | 30 | 90 | 365 | 0

/** Зважування за останні N днів (0: усі) і зміна відносно останнього перед періодом */
export function rangeOf(list: Weigh[], range: Range, today: string): { inside: Weigh[]; change: number | null } {
  const from = range ? new Date(stamp(today) - (range - 1) * DAY_MS).toISOString().slice(0, 10) : ''
  const inside = list.filter((w) => w.day >= from)
  const before = list.filter((w) => w.day < from).pop()
  const first = before ?? inside[0]
  const last = inside[inside.length - 1]
  return { inside, change: first && last && first !== last ? last.kg - first.kg : null }
}

export const bmiOf = (kg: number, heightCm?: number): number | null => (heightCm ? Math.round((kg / (heightCm / 100) ** 2) * 10) / 10 : null)

/** «72,4» → 72.4; null, якщо це не число в межах */
export function parseNumber(text: string, min: number, max: number): number | null {
  const clean = text.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(clean)) return null
  const n = Number(clean)
  return n >= min && n <= max ? n : null
}

export interface ImportedWeigh {
  day: string
  time: string
  kg: number
  fat?: number
  fatKg?: number
  bmi?: number
  note?: string
}

export interface Imported {
  weighs: ImportedWeigh[]
  goal?: number
  height?: number
}

const num = (v: unknown, min: number, max: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined)
const two = (n: number) => String(n).padStart(2, '0')

/** Файл «Експорт JSON» з WTrack: з кількох зважувань за день лишається останнє. null, якщо це не він */
export function readWTrack(text: string): Imported | null {
  let data: { measurements?: unknown; settings?: Record<string, unknown> }
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!data || !Array.isArray(data.measurements)) return null
  const rows = (data.measurements as Record<string, unknown>[])
    .map((m) => ({ m, at: new Date(String(m?.measuredAt ?? '')) }))
    .filter((r) => !Number.isNaN(r.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
  const byDay = new Map<string, ImportedWeigh>()
  for (const { m, at } of rows) {
    const kg = num(m.weight, WEIGHT_MIN, WEIGHT_MAX)
    const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`
    if (!kg || !isIsoDay(day)) continue
    const note = typeof m.note === 'string' && m.note.trim() ? m.note.trim() : undefined
    byDay.set(day, { day, time: `${two(at.getHours())}:${two(at.getMinutes())}`, kg, fat: num(m.bodyFatPct, 1, 80), fatKg: num(m.bodyFatKg, 0.5, 200), bmi: num(m.bmi, 8, 90), note })
  }
  return { weighs: [...byDay.values()], goal: num(data.settings?.goalWeight, WEIGHT_MIN, WEIGHT_MAX), height: num(data.settings?.heightCm, 100, 250) }
}
