// Інструменти ШІ для «Спільних»: прочитати дні, заповнити (меню, покупки, справи, події, рецепти) і доповнити
// (наприклад, перекладом у полі другої мови). Видаляти ШІ не може. Окремий дозвіл «shared», вимкнений спершу.
import { dayId, dayOfId, isIsoDay, jointOf, putItem, ROOT_COLLECTION, SPACE_ID, type Item, type JointData, type Kind } from '../../src/core/joint'
import { harmless, ToolError, type AiNoteData, type AiStore } from './ai-tools'

const MAX_ITEMS = 60
const RANGE_DAYS = 62
const KINDS: Kind[] = ['task', 'shop', 'menu', 'note', 'event', 'recipe']

async function space(store: AiStore): Promise<{ note: AiNoteData; data: JointData }> {
  const note = await store.note(SPACE_ID)
  const data = note && !note.deletedAt ? jointOf(note.meta) : undefined
  if (!note || !data) throw new ToolError('The Shared module has no space yet: the user has to open it and create it first')
  return { note, data }
}

/** Запис без службових полів: те, що потрібно, щоб читати й доповнювати */
const view = (i: Item) => ({
  id: i.id, kind: i.kind, text: i.text, ...(i.alt ? { second_language: i.alt } : {}), ...(i.more ? { details: i.more.slice(0, 4000) } : {}),
  ...(i.emoji ? { emoji: i.emoji } : {}), ...(i.done ? { done: true } : {}), ...(i.time ? { time: i.time } : {}), ...(i.end ? { end: i.end } : {}),
  ...(i.tz ? { timezone: i.tz } : {}), ...(i.repeat ? { repeat: i.repeat } : {}), ...(i.place ? { place: i.place } : {}),
})

export async function readShared(store: AiStore, from: string, to: string) {
  if (!isIsoDay(from) || !isIsoDay(to) || to < from || Date.parse(to) - Date.parse(from) > RANGE_DAYS * 86_400_000) throw new ToolError(`Give dates as YYYY-MM-DD, at most ${RANGE_DAYS} days apart`)
  const { data } = await space(store)
  const days: Record<string, unknown[]> = {}
  const repeating: unknown[] = []
  for (const n of await store.notes()) {
    const day = n.deletedAt ? null : dayOfId(n.id)
    const items = day ? jointOf(n.meta)?.items.filter((i) => !i.del && i.kind !== 'weigh') : undefined
    if (!day || !items?.length) continue
    if (day >= from && day <= to) days[day] = items.map(view)
    else if (day < from) for (const e of items) if (e.kind === 'event' && e.repeat) repeating.push({ since: day, ...view(e) })
  }
  return {
    people: data.names ? { owner: data.names.o, partner: data.names.g } : undefined,
    cities: data.cities?.list.map((c) => ({ name: c.name, timezone: c.tz })),
    days: Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b))),
    recipes: data.items.filter((i) => i.kind === 'recipe' && !i.del).map(view),
    earlierRepeatingEvents: repeating.slice(0, 100),
  }
}

interface Wish {
  id?: unknown
  day?: unknown
  kind?: unknown
  text?: unknown
  second_language?: unknown
  details?: unknown
  emoji?: unknown
  done?: unknown
  time?: unknown
  end?: unknown
  timezone?: unknown
}

/** Лише поля, які ШІ має право задавати; текст без зовнішніх картинок і вбудованого вмісту */
function fields(w: Wish): Partial<Item> {
  const out: Partial<Item> = {}
  const clean = (v: unknown) => (typeof v === 'string' ? harmless(v) : undefined)
  if (w.text !== undefined) out.text = clean(w.text) ?? ''
  if (w.second_language !== undefined) out.alt = clean(w.second_language)
  if (w.details !== undefined) out.more = clean(w.details)
  if (w.emoji !== undefined) out.emoji = clean(w.emoji)
  if (typeof w.done === 'boolean') out.done = w.done
  if (typeof w.time === 'string') out.time = w.time
  if (typeof w.end === 'string') out.end = w.end
  if (typeof w.timezone === 'string') out.tz = w.timezone
  return out
}

const list = (v: unknown): Wish[] => {
  if (!Array.isArray(v) || !v.length) throw new ToolError('"items" must be a non-empty list')
  if (v.length > MAX_ITEMS) throw new ToolError(`At most ${MAX_ITEMS} items in one call`)
  return v as Wish[]
}

/** День запису; рецепт живе в книзі, тобто без дня */
function place(w: Wish, recipe: boolean, now: number): string | null {
  if (recipe) return null
  const year = new Date(now).getUTCFullYear()
  if (!isIsoDay(w.day) || Number(w.day.slice(0, 4)) < year - 2 || Number(w.day.slice(0, 4)) > year + 5) throw new ToolError('Every item except a recipe needs "day" as YYYY-MM-DD, near the present')
  return w.day
}

/** Службова нотатка дня (чи книга): наявна або нова */
async function noteFor(store: AiStore, day: string | null): Promise<{ note: AiNoteData; previous: AiNoteData | null }> {
  const previous = await store.note(day === null ? SPACE_ID : dayId(day))
  const now = store.now()
  const note: AiNoteData = previous ?? { id: dayId(day!), title: day!, text: '', created: now, updated: now, source: '', tags: [], collectionId: ROOT_COLLECTION, lang: '', pinned: false, archived: false, deletedAt: null, meta: {} }
  return { note, previous }
}

/** Змінює записи по днях: кожна нотатка дня пишеться один раз */
async function apply(store: AiStore, wishes: Wish[], change: (data: JointData, w: Wish, day: string | null, now: number) => { data: JointData; id: string }, recipeOf: (w: Wish) => boolean) {
  await space(store)
  const byDay = new Map<string | null, Wish[]>()
  for (const w of wishes) {
    const day = place(w, recipeOf(w), store.now())
    byDay.set(day, [...(byDay.get(day) ?? []), w])
  }
  const done: { id: string; day: string | null }[] = []
  const writes: { note: AiNoteData; previous: AiNoteData | null }[] = []
  // Спершу все перевіряємо й готуємо, потім пишемо: помилка в одному записі не лишає половину зробленою
  for (const [day, group] of byDay) {
    const { note, previous } = await noteFor(store, day)
    let data: JointData = jointOf(note.meta) ?? { items: [] }
    const now = store.now()
    group.forEach((w, i) => {
      const result = change(data, w, day, now + i)
      data = result.data
      done.push({ id: result.id, day })
    })
    writes.push({ note: { ...note, deletedAt: null, meta: { ...(note.meta ?? {}), joint: data }, updated: Math.max(now, note.updated + 1) }, previous })
  }
  for (const w of writes) await store.save(w.note, w.previous)
  return done
}

export async function addShared(store: AiStore, raw: unknown) {
  const wishes = list(raw)
  for (const w of wishes) if (!KINDS.includes(w.kind as Kind)) throw new ToolError(`"kind" must be one of: ${KINDS.join(', ')}`)
  const zone = (await space(store)).data.cities?.list[0]?.tz
  const added = await apply(
    store,
    wishes,
    (data, w, _day, now) => {
      const id = store.newId().replace(/-/g, '').slice(0, 20)
      const extra = fields(w)
      if (w.kind === 'event' && extra.time && !extra.tz && zone) extra.tz = zone
      const next = putItem(data, { ...extra, id, kind: w.kind as Kind, text: extra.text ?? '' } as Item, 'o', now)
      if (!next) throw new ToolError('Each item needs a non-empty "text", and a day holds a limited number of items')
      return { data: next, id }
    },
    (w) => w.kind === 'recipe',
  )
  return { added }
}

export async function updateShared(store: AiStore, raw: unknown) {
  const wishes = list(raw)
  const updated = await apply(
    store,
    wishes,
    (data, w, day, now) => {
      const item = data.items.find((i) => i.id === w.id && !i.del)
      if (!item) throw new ToolError(`Item ${String(w.id)} was not found ${day ? 'on ' + day : 'in the recipe book'}; read it with get_shared first`)
      const next = putItem(data, { ...item, ...fields(w) }, 'o', now)
      if (!next) throw new ToolError(`Item ${item.id}: "text" cannot be empty`)
      return { data: next, id: item.id }
    },
    // Без дня правиться рецепт
    (w) => w.day === undefined || w.day === null,
  )
  return { updated }
}
