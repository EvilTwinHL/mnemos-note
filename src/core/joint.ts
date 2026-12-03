// «Спільні»: простір двох людей. Кожен день — службова нотатка (joint-day-РРРР-ММ-ДД) зі списком записів
// у meta.joint, а книга рецептів та імена — у нотатці joint-space. Записи зливаються по одному (новіша зміна
// перемагає), тож обоє можуть писати одночасно. Спільне для застосунку, сторінки гостя й сервера, без залежностей.

export type Kind = 'task' | 'shop' | 'menu' | 'note' | 'event' | 'recipe' | 'money' | 'fcat' | 'fopen' | 'loan' | 'lplan' | 'weigh' | 'wgoal'
/** Записи книги (без дня): рецепти й налаштування фінансів. Решта живе в днях */
export const BOOK_KINDS: Kind[] = ['recipe', 'fcat', 'fopen', 'loan', 'lplan', 'wgoal']
/** o: власник, g: людина за посиланням */
export type Who = 'o' | 'g'

/** Що зробили з записом; створення видно з by й created */
export type Act = 'done' | 'undone' | 'note' | 'edit' | 'move'
export interface Deed {
  w: Who
  a: Act
  t: number
}

export interface Item {
  id: string
  kind: Kind
  text: string
  /** Уточнення справи, склад і приготування страви (Markdown), опис події */
  more?: string
  /** Те саме другою мовою: показується нижче */
  alt?: string
  emoji?: string
  /** Фінанси. money: сума в копійках (куруш), валюта, прихід чи витрата, категорія, звідки;
   * fopen: початковий стан (amount: рахунок, debt: борг картки, limit: ліміт картки, on: з якого дня) */
  amount?: number
  cur?: string
  flow?: 'in' | 'out'
  cat?: string
  via?: 'acc' | 'card'
  debt?: number
  limit?: number
  on?: string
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
  /** Дні (за часовим поясом події), на які цей повтор скасовано */
  skip?: string[]
  /** loan: amount — вся сума, step — звичайний платіж на місяць, on — перший місяць. lplan: платіж за місяць on (cat — кредит), done — сплачено */
  step?: number
  /** money: які покупки оплачено цією витратою (їхні id); on — день того списку */
  buys?: string[]
  /** weigh: чия вага (who), кг, жир у % і кг, ІМТ. wgoal (у книзі): ціль у кг, зріст у см і бажаний термін (on) */
  who?: Who
  kg?: number
  fat?: number
  fatKg?: number
  bmi?: number
  goal?: number
  height?: number
  count?: number
  done?: boolean
  by: Who
  doneBy?: Who
  /** Останні дії над записом: хто, що і коли */
  log?: Deed[]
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
export const LOG_MAX = 8
const ACTS: Act[] = ['done', 'undone', 'note', 'edit', 'move']
/** Та сама дія тієї самої людини за цей час записується один раз */
const SAME_DEED = 5 * 60_000
export const FILE_ID = /^jf-[a-z0-9]{10,40}$/
export const ITEMS_MAX = 400

const KINDS: Kind[] = ['task', 'shop', 'menu', 'note', 'event', 'recipe', 'money', 'fcat', 'fopen', 'loan', 'lplan', 'weigh', 'wgoal']
export const WEIGHT_MIN = 20
export const WEIGHT_MAX = 350
export const MONEY_MAX = 100_000_000_000
const line = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)
const block = (v: unknown, max: number) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, '').trim().slice(0, max)

/** Запис, яким його можна зберігати; null, якщо це не запис. Замітки можуть мати кілька рядків */
export function cleanItem(raw: unknown): Item | null {
  const r = raw as Partial<Item> | null
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{4,40}$/.test(r.id) || !KINDS.includes(r.kind as Kind)) return null
  const text = r.kind === 'note' ? block(r.text, MORE_MAX) : line(r.text, TEXT_MAX)
  if (!text && !r.del) return null
  if (r.kind === 'money' && !r.del && !cents(r.amount, 1)) return null
  if (r.kind === 'weigh' && !r.del && !within(r.kg, WEIGHT_MIN, WEIGHT_MAX)) return null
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
  if (item.kind === 'money' || item.kind === 'fopen' || item.kind === 'loan' || item.kind === 'lplan') cleanMoney(item, r)
  if (item.kind === 'weigh' || item.kind === 'wgoal') cleanWeight(item, r)
  if (r.done) {
    item.done = true
    item.doneBy = r.doneBy === 'g' ? 'g' : 'o'
  }
  if (r.del) item.del = true
  const log = Array.isArray(r.log) ? r.log.filter((d) => d && (d.w === 'o' || d.w === 'g') && ACTS.includes(d.a) && Number.isFinite(d.t)).slice(-LOG_MAX) : []
  if (log.length) item.log = log.map((d) => ({ w: d.w, a: d.a, t: d.t }))
  return item
}

/** Сума в копійках: ціле число; у прийомі від гостя некоректна сума відкидає весь запис */
const cents = (v: unknown, min: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= MONEY_MAX

function cleanMoney(item: Item, r: Partial<Item>) {
  item.cur = typeof r.cur === 'string' && /^[A-Z]{3}$/.test(r.cur) ? r.cur : 'TRY'
  if (item.kind === 'money') {
    item.amount = cents(r.amount, 1) ? r.amount : 0
    item.flow = r.flow === 'in' ? 'in' : 'out'
    if (typeof r.cat === 'string' && /^[A-Za-z0-9_-]{2,40}$/.test(r.cat)) item.cat = r.cat
    if (r.via === 'card') item.via = 'card'
    const buys = Array.isArray(r.buys) ? [...new Set(r.buys.filter((x) => typeof x === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(x)))].slice(0, 100) : []
    if (buys.length && item.flow === 'out' && isIsoDay(r.on)) {
      item.buys = buys
      item.on = r.on
    }
    return
  }
  if (item.kind === 'loan' || item.kind === 'lplan') {
    item.amount = typeof r.amount === 'number' && Number.isInteger(r.amount) && r.amount >= 0 && r.amount <= MONEY_MAX ? r.amount : 0
    if (cents(r.step, 0)) item.step = r.step
    if (isIsoDay(r.on)) item.on = r.on
    if (typeof r.cat === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(r.cat)) item.cat = r.cat
    return
  }
  item.amount = typeof r.amount === 'number' && Number.isInteger(r.amount) && Math.abs(r.amount) <= MONEY_MAX ? r.amount : 0
  if (cents(r.debt, 0)) item.debt = r.debt
  if (cents(r.limit, 0)) item.limit = r.limit
  if (isIsoDay(r.on)) item.on = r.on
}

const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

function cleanWeight(item: Item, r: Partial<Item>) {
  item.who = r.who === 'g' ? 'g' : 'o'
  if (item.kind === 'wgoal') {
    if (within(r.goal, WEIGHT_MIN, WEIGHT_MAX)) item.goal = r.goal
    if (within(r.height, 100, 250)) item.height = r.height
    if (isIsoDay(r.on)) item.on = r.on
    return
  }
  if (within(r.kg, WEIGHT_MIN, WEIGHT_MAX)) item.kg = r.kg
  if (within(r.fat, 1, 80)) item.fat = r.fat
  if (within(r.fatKg, 0.5, 200)) item.fatKg = r.fatKg
  if (within(r.bmi, 8, 90)) item.bmi = r.bmi
}

const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const whole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

/** Поля події: ті самі, що в щоденнику */
function cleanEvent(item: Item, r: Partial<Item>) {
  const skip = Array.isArray(r.skip) ? [...new Set(r.skip.filter(isIsoDay))].sort().slice(-200) : []
  if (skip.length) item.skip = skip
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

/** Однаковий запис дає однаковий рядок, хоч у якому порядку поля (разом із вкладеними) */
const key = (v: unknown): string =>
  v === null || typeof v !== 'object'
    ? String(JSON.stringify(v))
    : Array.isArray(v)
      ? `[${v.map(key).join()}]`
      : `{${Object.keys(v)
          .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
          .sort()
          .map((k) => `${k}:${key((v as Record<string, unknown>)[k])}`)
          .join()}}`

/** Дії з обох версій запису, найдавніші перші */
function mergeLog(a: Deed[] = [], b: Deed[] = []): Deed[] {
  const all = new Map([...a, ...b].map((d) => [`${d.t}|${d.w}|${d.a}`, d]))
  return [...all.keys()].sort().map((k) => all.get(k)!).slice(-LOG_MAX)
}

/**
 * Дії після зміни запису. before: яким він був (під час перенесення: той самий запис у попередньому дні).
 * Перегляд і перестановка рядків дією не вважаються.
 */
export function deeds(before: Item | undefined, next: Item, who: Who, now: number, moved: boolean): Deed[] {
  let log = [...(before?.log ?? [])]
  if (next.del) return log
  const add = (a: Act) => {
    log = [...log.filter((d) => !(d.w === who && d.a === a && now - d.t < SAME_DEED)), { w: who, a, t: now }]
  }
  if (moved) add('move')
  if (before && !before.del) {
    if (!!next.done !== !!before.done) add(next.done ? 'done' : 'undone')
    if ((next.more ?? '') !== (before.more ?? '')) add('note')
    const face = (i: Item) => key([i.text, i.alt ?? '', i.emoji ?? '', i.imgs ?? [], i.time ?? '', i.end ?? ''])
    if (face(next) !== face(before)) add('edit')
  }
  return log.slice(-LOG_MAX)
}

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
    if (!have) byId.set(it.id, it)
    else {
      const log = mergeLog(have.log, it.log)
      byId.set(it.id, log.length ? { ...winner(have, it), log } : winner(have, it))
    }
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
  // Історію складає той, хто записує: надіслану гостем не беремо
  const log = deeds(origin ?? prev, item, who, item.t, !!origin)
  if (log.length) item.log = log
  else delete item.log
  return { ...data, items: prev ? data.items.map((i) => (i.id === item.id ? item : i)) : [...data.items, item] }
}
