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
  /** Уточнення справи, склад і приготування страви (Markdown), опис події */
  more?: string
  /** Те саме другою мовою: показується нижче */
  alt?: string
  emoji?: string
  /** Фото страви: ідентифікатори файлів «jf-…» */
  imgs?: string[]
  /** Час початку події, 18:30 */
  time?: string
  end?: string
  /** Часовий пояс, у якому вказано час (Europe/Istanbul) */
  tz?: string
  /** Тип події: без значення звичайна */
  etype?: 'reminder' | 'task' | 'birthday'
  color?: string
  place?: string
  /** За скільки хвилин нагадати власникові */
  remind?: number
  repeat?: 'daily' | 'weekly' | 'monthly' | 'yearly'
  every?: number
  weekdays?: number[]
  until?: string
  count?: number
  done?: boolean
  by: Who
  doneBy?: Who
  created: number
  /** Місце в списку після перетягування; без нього записи йдуть за часом створення */
  order?: number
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

/** Місто для часу й погоди; спільний список задає власник */
export interface Place {
  name: string
  region?: string
  lat: number
  lon: number
  tz?: string
}

export interface JointData {
  items: Item[]
  names?: Names
  cities?: { list: Place[]; t: number }
}

export const SPACE_ID = 'joint-space'
export const ROOT_COLLECTION = 'joint-root'
/** Службові нотатки й теки простору: вони не показуються серед нотаток */
export const isJointId = (id: string): boolean => id.startsWith('joint-')
export const dayId = (iso: string): string => `joint-day-${iso}`
export const dayOfId = (id: string): string | null => /^joint-day-(\d{4}-\d{2}-\d{2})$/.exec(id)?.[1] ?? null
export const isIsoDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)

export const TEXT_MAX = 500
export const MORE_MAX = 8000
export const PHOTOS_MAX = 6
export const FILE_ID = /^jf-[a-z0-9]{10,40}$/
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
  if (typeof r.order === 'number' && Number.isFinite(r.order)) item.order = r.order
  const more = block(r.more, MORE_MAX)
  if (more) item.more = more
  const alt = item.kind === 'note' ? block(r.alt, MORE_MAX) : line(r.alt, TEXT_MAX)
  if (alt) item.alt = alt
  const emoji = line(r.emoji, 16)
  if (emoji) item.emoji = emoji
  const imgs = Array.isArray(r.imgs) ? r.imgs.filter((x) => typeof x === 'string' && FILE_ID.test(x)).slice(0, PHOTOS_MAX) : []
  if (imgs.length) item.imgs = imgs
  if (isTime(r.time)) item.time = r.time
  if (item.kind === 'event') cleanEvent(item, r)
  if (r.done) {
    item.done = true
    item.doneBy = r.doneBy === 'g' ? 'g' : 'o'
  }
  if (r.del) item.del = true
  return item
}

const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const whole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

/** Поля події: ті самі, що в щоденнику */
function cleanEvent(item: Item, r: Partial<Item>) {
  if (item.time && typeof r.tz === 'string' && r.tz.length <= 64 && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(r.tz)) item.tz = r.tz
  if (item.time && isTime(r.end)) item.end = r.end
  if (r.etype === 'reminder' || r.etype === 'task' || r.etype === 'birthday') item.etype = r.etype
  if (typeof r.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.color)) item.color = r.color
  const place = line(r.place, 200)
  if (place) item.place = place
  if (whole(r.remind, 0, 10080)) item.remind = r.remind
  if (r.repeat === 'daily' || r.repeat === 'weekly' || r.repeat === 'monthly' || r.repeat === 'yearly') {
    item.repeat = r.repeat
    if (whole(r.every, 2, 99)) item.every = r.every
    const days = Array.isArray(r.weekdays) ? [...new Set(r.weekdays.filter((d) => whole(d, 0, 6)))].sort() : []
    if (r.repeat === 'weekly' && days.length) item.weekdays = days
    if (isIsoDay(r.until)) item.until = r.until
    else if (whole(r.count, 2, 999)) item.count = r.count
  }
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
  const cities = !a.cities ? b.cities : !b.cities ? a.cities : a.cities.t >= b.cities.t ? a.cities : b.cities
  return { items, ...(names ? { names } : {}), ...(cities ? { cities } : {}) }
}

export function sameJoint(a: JointData | undefined, b: JointData | undefined): boolean {
  if (!a || !b) return a === b
  if (a.items.length !== b.items.length || key(a.names) !== key(b.names) || (a.cities?.t ?? 0) !== (b.cities?.t ?? 0)) return false
  const other = new Map(b.items.map((i) => [i.id, key(i)]))
  return a.items.every((i) => other.get(i.id) === key(i))
}

const place = (i: Item) => i.order ?? i.created

/** Записи, яким треба дати нове місце, щоб рядок from опинився на позиції to */
export function moveItems(list: Item[], from: number, to: number): Item[] {
  if (from === to || !list[from] || to < 0 || to >= list.length) return []
  const next = [...list]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  const before = next[to - 1]
  const after = next[to + 1]
  const order = !before ? place(after) - 1000 : !after ? place(before) + 1000 : (place(before) + place(after)) / 2
  if ((!before || place(before) < order) && (!after || order < place(after))) return [{ ...moved, order }]
  // Між сусідами не лишилося місця (однаковий час створення): нумеруємо весь список заново
  const base = Math.min(...list.map(place))
  return next.map((item, i) => ({ ...item, order: base + i * 1000 })).filter((item) => list.find((x) => x.id === item.id)!.order !== item.order)
}

/** Записи одного виду без видалених; події за часом */
export function listOf(items: Item[], kind: Kind): Item[] {
  const out = items.filter((i) => i.kind === kind && !i.del)
  return kind === 'event' ? out.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.created - b.created) : out.sort((a, b) => place(a) - place(b) || a.id.localeCompare(b.id))
}

export const hasContent = (items: Item[] | undefined): boolean => !!items?.some((i) => !i.del)

/** Вносить зміну гостя: автор і час створення не міняються, час зміни ставить сервер. null, якщо місця немає */
export function putItem(data: JointData, raw: Item, who: Who, now: number, origin?: Item): JointData | null {
  const prev = data.items.find((i) => i.id === raw.id)
  if (!prev && data.items.length >= ITEMS_MAX) return null
  // origin: той самий запис у дні, звідки його перенесли; автор і виконавець лишаються
  const base = prev ?? origin
  const item = cleanItem({ ...raw, by: base?.by ?? who, created: base?.created ?? now, t: Math.max(now, (prev?.t ?? 0) + 1) })
  if (!item || (prev && prev.kind !== item.kind)) return null
  if (item.done) item.doneBy = base?.done ? base.doneBy : who
  return { ...data, items: prev ? data.items.map((i) => (i.id === item.id ? item : i)) : [...data.items, item] }
}
