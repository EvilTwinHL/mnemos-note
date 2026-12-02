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
  { id: 'home', emoji: '🏠', flow: 'out', word: 'cHome' },
  { id: 'transport', emoji: '🚌', flow: 'out', word: 'cTransport' },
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
  const out: Entry[] = []
  for (const [day, items] of Object.entries(days)) {
    if (day < from || day > to) continue
    for (const item of items) if (item.kind === 'money' && !item.del && item.amount) out.push({ item, day })
  }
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

/** Стан рахунку й картки у лірах: початковий стан плюс усі записи від його дня */
export function positionOf(open: Item | undefined, days: Record<string, Item[]>): Position {
  const pos: Position = { account: open?.amount ?? 0, debt: open?.debt ?? 0, limit: open?.limit ?? 0 }
  for (const { item } of entriesOf(days, open?.on ?? '0000-01-01', '9999-12-31')) {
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
