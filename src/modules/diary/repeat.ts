import { tt } from '../../core/i18n'
// Повтор подій: кожні N днів, тижнів, місяців чи років, дні тижня, закінчення за датою чи кількістю.
// Чисті функції без залежності від застосунку (їх перевіряє worker/test/repeat-test.ts).
export type Repeat = 'daily' | 'weekly' | 'monthly' | 'yearly'

export interface RepeatRule {
  repeat?: Repeat
  every?: number
  weekdays?: number[]
  until?: string
  count?: number
}

const pad2 = (n: number) => String(n).padStart(2, '0')
export const isoOf = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export const parseIso = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const diffDays = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5)

const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))

/** Чи випадає повтор на цей день (без урахування «всього N разів») */
function matchesBase(ev: RepeatRule, source: Date, day: Date): boolean {
  if (!ev.repeat) return false
  const n = diffDays(source, day)
  if (n <= 0) return false
  if (ev.until && isoOf(day) > ev.until) return false
  const every = Math.max(1, Math.floor(ev.every ?? 1))
  switch (ev.repeat) {
    case 'daily':
      return n % every === 0
    case 'weekly': {
      if (!ev.weekdays?.length) return n % (7 * every) === 0
      const wd = (day.getDay() + 6) % 7
      const weeks = diffDays(mondayOf(source), mondayOf(day)) / 7
      return ev.weekdays.includes(wd) && weeks % every === 0
    }
    case 'monthly': {
      const months = (day.getFullYear() - source.getFullYear()) * 12 + day.getMonth() - source.getMonth()
      return months > 0 && months % every === 0 && day.getDate() === Math.min(source.getDate(), daysIn(day.getFullYear(), day.getMonth()))
    }
    case 'yearly': {
      const years = day.getFullYear() - source.getFullYear()
      return years > 0 && years % every === 0 && day.getMonth() === source.getMonth() && day.getDate() === Math.min(source.getDate(), daysIn(day.getFullYear(), source.getMonth()))
    }
  }
}

export function matches(ev: RepeatRule, source: Date, day: Date): boolean {
  if (!matchesBase(ev, source, day)) return false
  if (ev.count && ev.count > 0) {
    // Скільки повторів уже було до цього дня включно: разом із першою подією їх не більше за count
    let done = 0
    for (let d = addDays(source, 1); d <= day; d = addDays(d, 1)) if (matchesBase(ev, source, d)) done++
    return done <= ev.count - 1
  }
  return true
}

export type RepeatPreset = 'none' | 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthly' | 'yearly' | 'custom'

export const REPEAT_PRESETS: { key: RepeatPreset; label: string }[] = [
  { key: 'none', label: tt('Не повторювати') },
  { key: 'daily', label: tt('Щодня') },
  { key: 'weekdays', label: tt('У будні (пн–пт)') },
  { key: 'weekly', label: tt('Щотижня') },
  { key: 'biweekly', label: tt('Раз на два тижні') },
  { key: 'monthly', label: tt('Щомісяця') },
  { key: 'yearly', label: tt('Щороку') },
  { key: 'custom', label: tt('Інакше…') },
]

/** Який із готових варіантів відповідає повтору події (інакше custom) */
export function presetOf(ev: RepeatRule): RepeatPreset {
  if (!ev.repeat) return 'none'
  const every = ev.every ?? 1
  const wd = ev.weekdays ?? []
  if (ev.repeat === 'daily' && every === 1) return 'daily'
  if (ev.repeat === 'weekly' && every === 1 && wd.length === 5 && [0, 1, 2, 3, 4].every((d) => wd.includes(d))) return 'weekdays'
  if (ev.repeat === 'weekly' && !wd.length && every === 1) return 'weekly'
  if (ev.repeat === 'weekly' && !wd.length && every === 2) return 'biweekly'
  if (ev.repeat === 'monthly' && every === 1) return 'monthly'
  if (ev.repeat === 'yearly' && every === 1) return 'yearly'
  return 'custom'
}

/** Застосовує готовий варіант повтору (межі повтору лишаються) */
export function applyPreset(ev: RepeatRule, p: RepeatPreset) {
  if (p === 'none') {
    ev.repeat = undefined
    ev.every = undefined
    ev.weekdays = undefined
    ev.until = undefined
    ev.count = undefined
    return
  }
  ev.every = undefined
  ev.weekdays = undefined
  if (p === 'daily') ev.repeat = 'daily'
  else if (p === 'weekdays') {
    ev.repeat = 'weekly'
    ev.weekdays = [0, 1, 2, 3, 4]
  } else if (p === 'weekly') ev.repeat = 'weekly'
  else if (p === 'biweekly') {
    ev.repeat = 'weekly'
    ev.every = 2
  } else if (p === 'monthly') ev.repeat = 'monthly'
  else if (p === 'yearly') ev.repeat = 'yearly'
  else ev.repeat ??= 'weekly'
}

const DAY_NAMES = [tt('пн'), tt('вт'), tt('ср'), tt('чт'), tt('пт'), tt('сб'), tt('нд')]
const UNIT: Record<Repeat, [string, string, string]> = {
  daily: [tt('день'), tt('дні'), tt('днів')],
  weekly: [tt('тиждень'), tt('тижні'), tt('тижнів')],
  monthly: [tt('місяць'), tt('місяці'), tt('місяців')],
  yearly: [tt('рік'), tt('роки'), tt('років')],
}
const plural3 = (n: number, f: [string, string, string]) => (n % 10 === 1 && n % 100 !== 11 ? f[0] : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? f[1] : f[2])

/** Повтор словами: «Щотижня: пн, ср», «Раз на 3 місяці, до 31.12.2027», «Ще 5 разів» */
export function describeRepeat(ev: RepeatRule): string {
  if (!ev.repeat) return ''
  const every = ev.every ?? 1
  const p = presetOf(ev)
  let s: string
  if (p === 'weekdays') s = tt('У будні (пн–пт)')
  else if (every === 1) {
    s = { daily: tt('Щодня'), weekly: tt('Щотижня'), monthly: tt('Щомісяця'), yearly: tt('Щороку') }[ev.repeat]
    if (ev.repeat === 'weekly' && ev.weekdays?.length) s += `: ${[...ev.weekdays].sort().map((d) => DAY_NAMES[d]).join(', ')}`
  } else {
    s = tt('Раз на {every} {plural3}', { every, plural3: plural3(every, UNIT[ev.repeat]) })
    if (ev.repeat === 'weekly' && ev.weekdays?.length) s += `: ${[...ev.weekdays].sort().map((d) => DAY_NAMES[d]).join(', ')}`
  }
  if (ev.until) s += tt(', до {slice}.{slice2}.{slice3}', { slice: ev.until.slice(8), slice2: ev.until.slice(5, 7), slice3: ev.until.slice(0, 4) })
  else if (ev.count) s += tt(', усього {count} {plural3}', { count: ev.count, plural3: plural3(ev.count, [tt('раз'), tt('рази'), tt('разів')]) })
  return s
}

