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

const shift = (day: string, by: number): string => new Date(stamp(day) + by * DAY_MS).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string): number => Math.round((stamp(to) - stamp(from)) / DAY_MS)

export interface Span {
  inside: Weigh[]
  /** Від чого рахується зміна: останнє зважування перед періодом, інакше перше в ньому */
  reference?: Weigh
  /** Те, що малюється: період разом із точкою відліку */
  line: Weigh[]
  change: number | null
}

/** Зважування за останні N днів (0: усі) і зміна відносно останнього перед періодом */
export function rangeOf(list: Weigh[], range: Range, today: string): Span {
  const from = range ? shift(today, 1 - range) : ''
  const inside = list.filter((w) => w.day >= from)
  const before = list.filter((w) => w.day < from).pop()
  const reference = inside.length ? (before ?? inside[0]) : undefined
  const last = inside[inside.length - 1]
  return { inside, reference, line: before && inside.length ? [before, ...inside] : inside, change: reference && last && reference !== last ? last.kg - reference.kg : null }
}

/** Середнє, найменша й найбільша за період */
export function statsOf(list: Weigh[]): { count: number; avg: number; min: Weigh; max: Weigh } | null {
  if (!list.length) return null
  let min = list[0]
  let max = list[0]
  let sum = 0
  for (const w of list) {
    sum += w.kg
    if (w.kg < min.kg) min = w
    if (w.kg > max.kg) max = w
  }
  return { count: list.length, avg: sum / list.length, min, max }
}

export type Grouping = 'week' | 'month' | 'year'

export interface Period {
  /** Перший день періоду */
  start: string
  /** Найновіші перші */
  entries: Weigh[]
  avg: number
  /** Останнє зважування періоду проти останнього перед ним */
  change: number | null
}

const startOf = (day: string, by: Grouping): string => (by === 'year' ? `${day.slice(0, 4)}-01-01` : by === 'month' ? `${day.slice(0, 7)}-01` : shift(day, -((new Date(stamp(day)).getUTCDay() + 6) % 7)))

/** Тижні (з понеділка), місяці чи роки із зважуваннями, найновіші перші */
export function periodsOf(list: Weigh[], by: Grouping): Period[] {
  const groups = new Map<string, Weigh[]>()
  for (const w of list) {
    const key = startOf(w.day, by)
    const have = groups.get(key)
    if (have) have.push(w)
    else groups.set(key, [w])
  }
  let before: Weigh | undefined
  const out: Period[] = []
  for (const [start, items] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const last = items[items.length - 1]
    const from = before ?? (items.length > 1 ? items[0] : undefined)
    out.push({ start, entries: [...items].reverse(), avg: items.reduce((s, w) => s + w.kg, 0) / items.length, change: from ? last.kg - from.kg : null })
    before = last
  }
  return out.reverse()
}

export type Metric = 'kg' | 'bmi' | 'fat' | 'fatKg'

/** Зріст із налаштувань; інакше відновлений з пари «вага + ІМТ», яку дали ваги */
export function heightOf(list: Weigh[], goal?: Item): number | undefined {
  if (goal?.height) return goal.height
  for (let i = list.length - 1; i >= 0; i--) {
    const w = list[i]
    if (!w.item.bmi) continue
    const cm = Math.sqrt(w.kg / w.item.bmi) * 100
    if (cm > 100 && cm < 250) return Math.round(cm * 10) / 10
  }
  return undefined
}

/** Значення показника в одному зважуванні: чого ваги не дали, те рахується, якщо є з чого */
export function metricOf(w: Weigh, metric: Metric, heightCm?: number): number | null {
  if (metric === 'kg') return w.kg
  if (metric === 'bmi') return w.item.bmi ?? bmiOf(w.kg, heightCm)
  if (metric === 'fat') return w.item.fat ?? null
  return w.item.fatKg ?? (w.item.fat ? Math.round(w.kg * w.item.fat) / 100 : null)
}

export const BMI_STOPS = [16, 18.5, 25, 30, 36]
export const BMI_BANDS = ['under', 'normal', 'over', 'obese'] as const
export const bmiBand = (bmi: number): (typeof BMI_BANDS)[number] => BMI_BANDS[bmi < 18.5 ? 0 : bmi < 25 ? 1 : bmi < 30 ? 2 : 3]
export const weightForBmi = (bmi: number, heightCm: number): number => bmi * (heightCm / 100) ** 2

/** Бажаний термін: скільки днів лишилось і скільки треба за тиждень (менше тижня темп не рахується) */
export function deadlineOf(current: number, goal: number, on: string, today: string): { days: number; perWeek: number | null } | null {
  const days = daysBetween(today, on)
  if (days <= 0) return null
  const left = Math.abs(goal - current)
  return { days, perWeek: left >= 0.1 && days >= 7 ? (left / days) * 7 : null }
}

/** Середнє за днями тижня (пн…нд) як відхилення від середнього періоду */
export function weekdaysOf(points: { day: string; v: number }[]): (number | null)[] {
  const sums = Array.from({ length: 7 }, () => ({ sum: 0, n: 0 }))
  for (const p of points) {
    const i = (new Date(stamp(p.day)).getUTCDay() + 6) % 7
    sums[i].sum += p.v
    sums[i].n++
  }
  const avg = sums.map((s) => (s.n ? s.sum / s.n : null))
  const have = avg.filter((v): v is number => v !== null)
  const mean = have.reduce((s, v) => s + v, 0) / (have.length || 1)
  return avg.map((v) => (v === null ? null : v - mean))
}

export function csvOf(list: Weigh[]): string {
  const cell = (v: unknown) => {
    const text = v === undefined || v === null ? '' : String(v)
    // Примітка не повинна стати формулою в таблиці
    const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const rows = list.map((w) => [w.day, w.item.time, w.kg, w.item.bmi, w.item.fat, w.item.fatKg, w.item.more].map(cell).join(','))
  return ['date,time,weight_kg,bmi,body_fat_pct,body_fat_kg,note', ...rows].join('\n')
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
  goalDay?: string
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
  const until = String(data.settings?.goalDate ?? '').slice(0, 10)
  return { weighs: [...byDay.values()], goal: num(data.settings?.goalWeight, WEIGHT_MIN, WEIGHT_MAX), height: num(data.settings?.heightCm, 100, 250), goalDay: isIsoDay(until) ? until : undefined }
}
