// Фінанси «Спільних»: рахунки й підсумки. Записи (kind 'money') лежать у днях, налаштування (категорії, початковий
// стан) у книзі. Суми в копійках (куруш), щоб не плутати дробові числа. Без Svelte: рахується й перевіряється окремо.
import type { Item } from '../../core/joint'
import type { Word } from './words'

export interface Entry {
  item: Item
  day: string
}

export interface BuiltinCat {
  id: string
  emoji: string
  flow: 'in' | 'out'
  word: Word
}

/** Готові категорії; свої додаються записами «fcat» у книзі. «cardpay» гасить борг картки й не є витратою */
export const BUILTIN: BuiltinCat[] = [
  { id: 'food', emoji: '🛒', flow: 'out', word: 'cFood' },
  { id: 'delivery', emoji: '🛵', flow: 'out', word: 'cDelivery' },
  { id: 'restaurant', emoji: '🍽️', flow: 'out', word: 'cRestaurant' },
  { id: 'home', emoji: '🏠', flow: 'out', word: 'cHome' },
  { id: 'transport', emoji: '🚌', flow: 'out', word: 'cTransport' },
  { id: 'taxi', emoji: '🚕', flow: 'out', word: 'cTaxi' },
  { id: 'health', emoji: '💊', flow: 'out', word: 'cHealth' },
  { id: 'clothes', emoji: '👗', flow: 'out', word: 'cClothes' },
  { id: 'fun', emoji: '🎬', flow: 'out', word: 'cFun' },
  { id: 'gifts', emoji: '🎁', flow: 'out', word: 'cGifts' },
  { id: 'subs', emoji: '🔁', flow: 'out', word: 'cSubs' },
  { id: 'rent', emoji: '🔑', flow: 'out', word: 'cRent' },
  { id: 'other', emoji: '🧾', flow: 'out', word: 'cOther' },
  { id: 'cardpay', emoji: '💳', flow: 'out', word: 'cCardpay' },
  { id: 'salary', emoji: '💼', flow: 'in', word: 'cSalary' },
  { id: 'otherin', emoji: '➕', flow: 'in', word: 'cOtherIn' },
]

export const CARDPAY = 'cardpay'

/** Наступний день за РРРР-ММ-ДД; без дати це найраніший день */
export function nextIso(iso?: string): string {
  if (!iso) return '0000-01-01'
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** Знімки стану (початковий і тижневі оновлення) від старого до нового */
export const snapshots = (book: Item[]): Item[] => book.filter((i) => i.kind === 'fopen' && !i.del).sort((a, b) => (a.on ?? '').localeCompare(b.on ?? '') || a.t - b.t)

/** Остання неділя о 18:00 (або сьогодні, якщо вже минуло) як мить, після якої стан мали оновити */
export function lastSunday(now: Date): number {
  const d = new Date(now)
  d.setHours(18, 0, 0, 0)
  d.setDate(d.getDate() - d.getDay())
  if (d.getTime() > now.getTime()) d.setDate(d.getDate() - 7)
  return d.getTime()
}

/** Чи час нагадати про оновлення: з неділі 18:00 немає жодного знімка */
export const updateDue = (book: Item[], now: Date): boolean => {
  const snaps = snapshots(book)
  return snaps.length > 0 && Math.max(...snaps.map((s) => s.t)) < lastSunday(now)
}

/** «1 234,56», «1234.5», «12» → копійки; null, якщо це не сума */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[\s ]/g, '').replace(',', '.')
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(clean)) return null
  const cents = Math.round(Number(clean) * 100)
  return cents > 0 ? cents : null
}

/** Копійки для поля введення: 123456 → «1234.56» */
export const amountText = (cents: number): string => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100))

export function formatMoney(cents: number, cur: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: cur }).format(cents / 100)
  } catch {
    return `${(cents / 100).toFixed(2)} ${cur}`
  }
}

/** Записи-гроші днів від from до to включно (дні як РРРР-ММ-ДД) */
export function entriesOf(days: Record<string, Item[]>, from: string, to: string): Entry[] {
  // Той самий запис на двох днях (після перенесення дати) береться один раз: новіший
  const newest = new Map<string, Entry>()
  for (const [day, items] of Object.entries(days)) {
    for (const item of items) {
      if (item.kind !== 'money' || item.del) continue
      const have = newest.get(item.id)
      if (!have || item.t > have.item.t) newest.set(item.id, { item, day })
    }
  }
  const out = [...newest.values()].filter(({ item, day }) => item.amount && day >= from && day <= to)
  return out.sort((a, b) => b.day.localeCompare(a.day) || a.item.created - b.item.created)
}

export const monthKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const monthBounds = (key: string): [string, string] => [`${key}-01`, `${key}-31`]

export interface Totals {
  cur: string
  income: number
  spent: number
}

/** Дохід і витрати по кожній валюті; погашення картки витратою не вважається */
export function totalsOf(entries: Entry[]): Totals[] {
  const by = new Map<string, Totals>()
  for (const { item } of entries) {
    const cur = item.cur ?? 'TRY'
    const t = by.get(cur) ?? { cur, income: 0, spent: 0 }
    if (item.flow === 'in') t.income += item.amount!
    else if (item.cat !== CARDPAY) t.spent += item.amount!
    by.set(cur, t)
  }
  return [...by.values()].sort((a, b) => a.cur.localeCompare(b.cur))
}

/** Витрати за категоріями, найбільші першими (одна валюта) */
export function byCategory(entries: Entry[], cur: string): { cat: string; sum: number }[] {
  const by = new Map<string, number>()
  for (const { item } of entries) {
    if (item.flow === 'in' || item.cat === CARDPAY || (item.cur ?? 'TRY') !== cur) continue
    by.set(item.cat ?? 'other', (by.get(item.cat ?? 'other') ?? 0) + item.amount!)
  }
  return [...by.entries()].map(([cat, sum]) => ({ cat, sum })).sort((a, b) => b.sum - a.sum)
}

export interface Position {
  /** Гроші на рахунку (може бути від'ємним) */
  account: number
  /** Скільки винні за карткою */
  debt: number
  /** Ліміт картки; 0, якщо не заданий */
  limit: number
}

/** Стан рахунку й картки у лірах: стан на кінець дня «on» плюс усі записи після нього */
export function positionOf(open: Item | undefined, days: Record<string, Item[]>): Position {
  const pos: Position = { account: open?.amount ?? 0, debt: open?.debt ?? 0, limit: open?.limit ?? 0 }
  for (const { item } of entriesOf(days, nextIso(open?.on), '9999-12-31')) {
    if ((item.cur ?? 'TRY') !== (open?.cur ?? 'TRY')) continue
    const sum = item.amount!
    if (item.flow === 'in') pos.account += sum
    else if (item.cat === CARDPAY) {
      pos.account -= sum
      pos.debt -= sum
    } else if (item.via === 'card') pos.debt += sum
    else pos.account -= sum
  }
  return pos
}

export interface Overview {
  spent: number
  prev: number
  perDay: number
  top: { cat: string; sum: number; pct: number } | null
  biggest: Item | null
  viaCard: number
  viaAccount: number
}

/** Огляд місяця в одній валюті: скільки витрачено, проти минулого місяця, у середньому за день, найбільша стаття й витрата, звідки платили */
export function overview(entries: Entry[], prev: Entry[], cur: string, dayCount: number): Overview {
  const outs = entries.filter(({ item }) => item.flow !== 'in' && item.cat !== CARDPAY && (item.cur ?? 'TRY') === cur)
  const sum = (list: { item: Item }[]) => list.reduce((s, { item }) => s + item.amount!, 0)
  const spent = sum(outs)
  const top = byCategory(entries, cur)[0]
  const biggest = outs.reduce<Item | null>((b, { item }) => (!b || item.amount! > b.amount! ? item : b), null)
  const viaCard = sum(outs.filter(({ item }) => item.via === 'card'))
  return {
    spent,
    prev: sum(prev.filter(({ item }) => item.flow !== 'in' && item.cat !== CARDPAY && (item.cur ?? 'TRY') === cur)),
    perDay: dayCount > 0 ? Math.round(spent / dayCount) : 0,
    top: top && spent ? { ...top, pct: Math.round((top.sum / spent) * 100) } : null,
    biggest,
    viaCard,
    viaAccount: spent - viaCard,
  }
}
