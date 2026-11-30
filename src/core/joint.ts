// «Спільні»: простір двох людей. Кожен день — службова нотатка (joint-day-РРРР-ММ-ДД) зі списком записів
// у meta.joint, а книга рецептів та імена — у нотатці joint-space. Записи зливаються по одному (новіша зміна
// перемагає), тож обоє можуть писати одночасно. Спільне для застосунку, сторінки гостя й сервера, без залежностей.

export type Kind = 'task' | 'shop' | 'menu' | 'note' | 'event' | 'recipe'
/** o: власник, g: людина за посиланням */
export type Who = 'o' | 'g'

export interface Item {
  id: string
  kind: Kind
  text: string
  /** Уточнення справи, склад і приготування страви */
  more?: string
  /** Час події, 18:30 */
  time?: string
  done?: boolean
  by: Who
  doneBy?: Who
  created: number
  /** Час останньої зміни */
  t: number
  /** Видалений запис лишається позначкою, щоб злиття його не повернуло */
  del?: boolean
}

export interface Names {
  o: string
  g: string
  t: number
}

export interface JointData {
  items: Item[]
  names?: Names
}

export const SPACE_ID = 'joint-space'
export const ROOT_COLLECTION = 'joint-root'
/** Службові нотатки й теки простору: вони не показуються серед нотаток */
export const isJointId = (id: string): boolean => id.startsWith('joint-')
export const dayId = (iso: string): string => `joint-day-${iso}`
export const dayOfId = (id: string): string | null => /^joint-day-(\d{4}-\d{2}-\d{2})$/.exec(id)?.[1] ?? null
export const isIsoDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)

export const TEXT_MAX = 500
export const MORE_MAX = 4000
export const ITEMS_MAX = 400

const KINDS: Kind[] = ['task', 'shop', 'menu', 'note', 'event', 'recipe']
const line = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)
const block = (v: unknown, max: number) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, '').trim().slice(0, max)

/** Запис, яким його можна зберігати; null, якщо це не запис. Замітки можуть мати кілька рядків */
export function cleanItem(raw: unknown): Item | null {
  const r = raw as Partial<Item> | null
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{4,40}$/.test(r.id) || !KINDS.includes(r.kind as Kind)) return null
  const text = r.kind === 'note' ? block(r.text, MORE_MAX) : line(r.text, TEXT_MAX)
  if (!text && !r.del) return null
  const item: Item = { id: r.id, kind: r.kind as Kind, text, by: r.by === 'g' ? 'g' : 'o', created: Number(r.created) || 0, t: Number(r.t) || 0 }
  const more = block(r.more, MORE_MAX)
  if (more) item.more = more
  if (typeof r.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) item.time = r.time
  if (r.done) {
    item.done = true
    item.doneBy = r.doneBy === 'g' ? 'g' : 'o'
  }
  if (r.del) item.del = true
  return item
}

export function jointOf(meta: unknown): JointData | undefined {
  const j = (meta as { joint?: JointData } | undefined)?.joint
  return j && Array.isArray(j.items) ? j : undefined
}

const key = (v: unknown) => JSON.stringify(v, Object.keys((v ?? {}) as object).sort())

/** Котра з двох версій запису перемагає: новіша; за однакового часу видалення, далі однаково на всіх пристроях */
function winner(a: Item, b: Item): Item {
  if (a.t !== b.t) return a.t > b.t ? a : b
  if (!!a.del !== !!b.del) return a.del ? a : b
  return key(a) >= key(b) ? a : b
}

export function mergeJoint(a: JointData, b: JointData): JointData {
  const byId = new Map<string, Item>()
  for (const it of [...a.items, ...b.items]) {
    const have = byId.get(it.id)
    byId.set(it.id, have ? winner(have, it) : it)
  }
  const items = [...byId.values()].sort((x, y) => x.created - y.created || x.id.localeCompare(y.id))
  const names = !a.names ? b.names : !b.names ? a.names : a.names.t >= b.names.t ? a.names : b.names
  return names ? { items, names } : { items }
}

export function sameJoint(a: JointData | undefined, b: JointData | undefined): boolean {
  if (!a || !b) return a === b
  if (a.items.length !== b.items.length || key(a.names) !== key(b.names)) return false
  const other = new Map(b.items.map((i) => [i.id, key(i)]))
  return a.items.every((i) => other.get(i.id) === key(i))
}

/** Записи одного виду без видалених; події за часом */
export function listOf(items: Item[], kind: Kind): Item[] {
  const out = items.filter((i) => i.kind === kind && !i.del)
  return kind === 'event' ? out.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.created - b.created) : out
}

export const hasContent = (items: Item[] | undefined): boolean => !!items?.some((i) => !i.del)

/** Вносить зміну гостя: автор і час створення не міняються, час зміни ставить сервер. null, якщо місця немає */
export function putItem(data: JointData, raw: Item, who: Who, now: number): JointData | null {
  const prev = data.items.find((i) => i.id === raw.id)
  if (!prev && data.items.length >= ITEMS_MAX) return null
  const item = cleanItem({ ...raw, by: prev?.by ?? who, created: prev?.created ?? now, t: Math.max(now, (prev?.t ?? 0) + 1) })
  if (!item || (prev && prev.kind !== item.kind)) return null
  if (item.done) item.doneBy = prev?.done ? prev.doneBy : who
  return { ...data, items: prev ? data.items.map((i) => (i.id === item.id ? item : i)) : [...data.items, item] }
}
