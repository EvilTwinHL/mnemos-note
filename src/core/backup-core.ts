// Правила автоматичних копій без бази й інтерфейсу (щоб їх можна було перевірити тестом):
// які копії лишати та чим копія відрізняється від того, що є зараз.

export interface BackupInfo {
  id: string
  at: number
  /** auto: щоденна; manual: на прохання; before: перед відновленням */
  kind: 'auto' | 'manual' | 'before'
}

const dayKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}
/** Тиждень з понеділка: номер понеділка в днях */
const weekKey = (t: number) => {
  const d = new Date(t)
  return String(Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime() / 864e5))
}

export const KEEP_DAYS = 7
export const KEEP_WEEKS = 4
const KEEP_OTHER = 3

/**
 * Які копії лишити: по найновішій за кожен з 7 останніх днів, коли копії були, далі по одній за тиждень
 * (ще 4 тижні), і 3 останні зроблені на прохання чи перед відновленням.
 */
export function copiesToKeep(list: BackupInfo[]): Set<string> {
  const sorted = [...list].sort((a, b) => b.at - a.at)
  const keep = new Set<string>()
  for (const c of sorted.filter((c) => c.kind !== 'auto').slice(0, KEEP_OTHER)) keep.add(c.id)
  const days = new Set<string>()
  const weeks = new Set<string>()
  let older = 0
  for (const c of sorted.filter((c) => c.kind === 'auto')) {
    const day = dayKey(c.at)
    if (days.has(day)) continue
    if (days.size < KEEP_DAYS) {
      days.add(day)
      weeks.add(weekKey(c.at))
      keep.add(c.id)
    } else if (older < KEEP_WEEKS && !weeks.has(weekKey(c.at))) {
      weeks.add(weekKey(c.at))
      older++
      keep.add(c.id)
    }
  }
  return keep
}

interface Comparable {
  id: string
  title: string
  text: string
  tags: string[]
  collectionId: string
  deletedAt: number | null
  meta?: Record<string, unknown>
}

export interface Difference<T> {
  /** deleted: зараз нотатки немає чи вона в кошику; changed: вона інша */
  state: 'deleted' | 'changed'
  note: T
}

/** Те, що людина вважає вмістом: без службових позначок і даних заголовка дня (час, курс, погода) */
function content(n: Comparable): string {
  const meta = JSON.parse(JSON.stringify(n.meta ?? {})) as { diary?: { header?: unknown; events?: unknown[]; attached?: unknown[] } }
  if (meta.diary) {
    delete meta.diary.header
    if (!meta.diary.events?.length) delete meta.diary.events
    if (!meta.diary.attached?.length) delete meta.diary.attached
    if (!Object.keys(meta.diary).length) delete meta.diary
  }
  return JSON.stringify([n.title, n.text.trimEnd(), n.tags, n.collectionId, meta])
}

/** Нотатки копії, яких зараз немає або які відрізняються */
export function differences<T extends Comparable>(copy: T[], current: T[]): Difference<T>[] {
  const now = new Map(current.map((n) => [n.id, n]))
  const out: Difference<T>[] = []
  for (const note of copy) {
    if (note.deletedAt !== null) continue
    const cur = now.get(note.id)
    if (!cur || cur.deletedAt !== null) out.push({ state: 'deleted', note })
    else if (content(cur) !== content(note)) out.push({ state: 'changed', note })
  }
  // Спершу зниклі: їх шукають найчастіше
  return out.sort((a, b) => (a.state === b.state ? 0 : a.state === 'deleted' ? -1 : 1))
}
