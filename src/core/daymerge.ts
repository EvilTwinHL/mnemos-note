// Злиття даних сторінки щоденника (meta.diary) з двох пристроїв: події, прикріплені нотатки, звички й настрій
// об'єднуються по одному, а не «перемагає вся сторінка». Інакше пристрій, який лише дописав погоду в стару копію,
// стирав би події, додані на іншому. Спільне для клієнта й сервера, тому без залежностей.

export interface DayChange {
  /** Коли змінено */
  t: number
  /** false: прибрано */
  on: boolean
}

export interface DayData {
  events?: { id: string; [key: string]: unknown }[]
  attached?: string[]
  habits?: string[]
  mood?: number
  header?: Record<string, unknown>
  /** Що й коли міняли: «e:подія», «a:нотатка», «h:звичка», «m» (настрій) */
  log?: Record<string, DayChange>
  [key: string]: unknown
}

const list = <T>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : [])

/** Позначає в log, що змінилось між двома станами (нагадування «вже показано» зміною не вважається) */
export function logDayChanges(before: DayData, after: DayData, now: number): DayData {
  const log = { ...(after.log ?? {}) }
  const mark = (key: string, on: boolean) => (log[key] = { t: now, on })
  const plain = (e: object) => stable({ ...(e as Record<string, unknown>), fired: undefined })
  const old = new Map(list(before.events).map((e) => [e.id, e]))
  for (const e of list(after.events)) {
    const was = old.get(e.id)
    if (!was || plain(was) !== plain(e)) mark(`e:${e.id}`, true)
    old.delete(e.id)
  }
  for (const id of old.keys()) mark(`e:${id}`, false)
  for (const [prefix, field] of [['a', 'attached'], ['h', 'habits']] as const) {
    const a = new Set(list(before[field]))
    const b = new Set(list(after[field]))
    for (const v of b) if (!a.has(v)) mark(`${prefix}:${v}`, true)
    for (const v of a) if (!b.has(v)) mark(`${prefix}:${v}`, false)
  }
  if (before.mood !== after.mood) mark('m', after.mood !== undefined)
  return Object.keys(log).length ? { ...after, log } : after
}

/** newer: з новішої версії сторінки, older: зі старішої. Те, про що немає позначок, вирішує новіша, як раніше */
export function mergeDay(newer: DayData | undefined, older: DayData | undefined): DayData | undefined {
  if (!newer || !older) return newer ?? older
  const log: Record<string, DayChange> = { ...(older.log ?? {}) }
  for (const [k, c] of Object.entries(newer.log ?? {})) if (!log[k] || c.t >= log[k].t) log[k] = c
  const present = (key: string, inNewer: boolean) => (log[key] ? log[key].on : inNewer)
  /** Чий вміст свіжіший для цього пункту */
  const olderWins = (key: string) => (older.log?.[key]?.t ?? 0) > (newer.log?.[key]?.t ?? 0)

  const mine = new Map(list(newer.events).map((e) => [e.id, e]))
  const theirs = new Map(list(older.events).map((e) => [e.id, e]))
  const events = [...new Set([...mine.keys(), ...theirs.keys()])]
    .filter((id) => present(`e:${id}`, mine.has(id)))
    .map((id) => {
      const a = mine.get(id)
      const b = theirs.get(id)
      if (!a || !b) return (a ?? b)!
      const pick = olderWins(`e:${id}`) ? b : a
      // Показані нагадування об'єднуються, щоб не повторювались
      const fired = [...new Set([...list(a.fired as string[]), ...list(b.fired as string[])])].sort().slice(-9)
      return fired.length ? { ...pick, fired } : pick
    })
  const ids = (prefix: string, a: string[], b: string[]) => [...new Set([...a, ...b])].filter((v) => present(`${prefix}:${v}`, a.includes(v)))
  const habits = ids('h', list(newer.habits), list(older.habits))

  const out: DayData = { ...older, ...newer, events, attached: ids('a', list(newer.attached), list(older.attached)) }
  if (habits.length || newer.habits || older.habits) out.habits = habits
  const mood = log.m ? (olderWins('m') ? older.mood : newer.mood) : newer.mood
  if (mood === undefined) delete out.mood
  else out.mood = mood
  if (newer.header || older.header) out.header = { ...older.header, ...newer.header }
  if (Object.keys(log).length) out.log = log
  return out
}

/** Запис, однаковий за змістом, дає однаковий рядок, хоч би в якому порядку йшли поля й пункти */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).sort().join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

const norm = (d: DayData | undefined) => stable(d ? { ...d, events: list(d.events), attached: list(d.attached), habits: list(d.habits) } : null)
export const sameDay = (a: DayData | undefined, b: DayData | undefined): boolean => norm(a) === norm(b)
