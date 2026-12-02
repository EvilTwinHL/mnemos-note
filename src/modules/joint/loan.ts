// «Кредит від батьків»: загальна сума, звичайний платіж на місяць і план по місяцях, який можна правити.
// Місяць, якого немає серед записів «lplan», платиться звичайною сумою; запис дозволяє змінити суму
// (0 = цього місяця не платити) і позначити «сплачено». Без Svelte: рахується й перевіряється окремо.
import type { Item } from '../../core/joint'

export interface LoanRow {
  /** РРРР-ММ */
  month: string
  /** Сума за місяць: сплачена або запланована (остання урізається до залишку боргу) */
  amount: number
  done: boolean
  /** Суму змінено вручну */
  custom: boolean
  /** Скільки лишиться боргу після цього місяця */
  after: number
  /** Запис, що зберігає зміни цього місяця */
  item?: Item
}

export interface LoanPlan {
  rows: LoanRow[]
  paid: number
  left: number
  /** Місяць останнього платежу; null, якщо за цим планом борг не закривається */
  end: string | null
}

const LIMIT = 240

export const loansOf = (book: Item[]): Item[] => book.filter((i) => i.kind === 'loan' && !i.del).sort((a, b) => a.created - b.created)

export function monthAfter(key: string, by = 1): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return d.toISOString().slice(0, 7)
}

/** План виплат: від першого місяця, поки борг не закриється */
export function planOf(loan: Item, book: Item[]): LoanPlan {
  const total = loan.amount ?? 0
  const step = loan.step ?? 0
  const start = (loan.on ?? new Date().toISOString().slice(0, 10)).slice(0, 7)
  const byMonth = new Map<string, Item>()
  for (const i of book) {
    if (i.kind !== 'lplan' || i.del || i.cat !== loan.id || !i.on) continue
    const k = i.on.slice(0, 7)
    const old = byMonth.get(k)
    if (!old || i.t > old.t) byMonth.set(k, i)
  }
  const last = [...byMonth.keys()].sort().pop() ?? start
  const paid = [...byMonth.values()].filter((i) => i.done).reduce((s, i) => s + (i.amount ?? 0), 0)
  const rows: LoanRow[] = []
  let rest = total
  let end: string | null = null
  for (let n = 0; n < LIMIT && rest > 0; n++) {
    const month = monthAfter(start, n)
    const it = byMonth.get(month)
    // Без звичайного платежу далі за останній змінений місяць нічого не планується
    if (!it && !step && month > last) break
    const want = it ? (it.amount ?? 0) : step
    const amount = it?.done ? want : Math.min(want, rest)
    rest = Math.max(0, rest - amount)
    rows.push({ month, amount, done: !!it?.done, custom: !!it, after: rest, item: it })
    if (rest === 0 && amount > 0) end = month
  }
  return { rows, paid, left: Math.max(0, total - paid), end }
}
