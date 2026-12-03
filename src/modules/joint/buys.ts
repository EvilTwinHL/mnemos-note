// Зв'язок покупок і витрат. Зберігається лише у витраті: buys (які покупки оплачено) та on (день того списку),
// тож видалена витрата сама звільняє покупки. Без Svelte: рахується й перевіряється окремо.
import type { Item } from '../../core/joint'
import type { Entry } from './fin'

/** Той самий порядок, що й у списку покупок: за часом додання (або як переставили руками) */
const inOrder = (a: Item, b: Item): number => (a.order ?? a.created) - (b.order ?? b.created) || a.id.localeCompare(b.id)

/** Яка витрата оплатила кожну покупку */
export function boughtIndex(days: Record<string, Item[]>): Map<string, Entry> {
  const out = new Map<string, Entry>()
  for (const [day, items] of Object.entries(days)) {
    for (const item of items) if (item.kind === 'money' && !item.del) for (const id of item.buys ?? []) out.set(id, { item, day })
  }
  return out
}

/** Покупка разом із днем, де вона лежить: у своєму дні, інакше там, куди її перенесли, інакше позначка видалення */
export function findShop(days: Record<string, Item[]>, on: string, id: string): Entry | undefined {
  const own = days[on]?.find((i) => i.id === id && i.kind === 'shop')
  if (own && !own.del) return { item: own, day: on }
  for (const [day, items] of Object.entries(days)) {
    const live = items.find((i) => i.id === id && i.kind === 'shop' && !i.del)
    if (live) return { item: live, day }
  }
  return own ? { item: own, day: on } : undefined
}

/** Покупки, які оплатила ця витрата */
export const buysOf = (days: Record<string, Item[]>, money: Item): Entry[] => (money.buys ?? []).flatMap((id) => findShop(days, money.on ?? '', id) ?? []).sort((a, b) => inOrder(a.item, b.item))

/** Покупки дня, ще не прив'язані до жодної витрати (або прив'язані до цієї) */
export const freeShop = (days: Record<string, Item[]>, day: string, index: Map<string, Entry>, money?: string): Item[] =>
  (days[day] ?? []).filter((i) => i.kind === 'shop' && !i.del && (!index.has(i.id) || index.get(i.id)!.item.id === money)).sort(inOrder)

/** Дні, зі списків яких ще є що прив'язати, найновіші перші */
export const listDays = (days: Record<string, Item[]>, index: Map<string, Entry>, money?: string): string[] =>
  Object.keys(days)
    .filter((d) => freeShop(days, d, index, money).length)
    .sort()
    .reverse()
    .slice(0, 40)

/** Витрати, що оплатили щось із цього списку (кожна один раз) */
export function paidFor(list: Item[], index: Map<string, Entry>): Entry[] {
  const out = new Map<string, Entry>()
  for (const i of list) {
    const e = index.get(i.id)
    if (e) out.set(e.item.id, e)
  }
  return [...out.values()].sort((a, b) => a.item.created - b.item.created)
}
