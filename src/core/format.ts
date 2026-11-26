// Форматування дат, відмінків і фрагментів тексту для інтерфейсу.
import { isCipher } from './lock-crypto'
import { plainChars } from './markdown'
import type { Note } from './types'

import { tt, LOCALE } from './i18n'
const short = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })
const long = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })

export function relDate(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return tt('Сьогодні')
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return tt('Вчора')
  return short.format(d) + (d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '')
}

export function dateTime(ts: number): string {
  return `${relDate(ts).toLowerCase()}, ${time.format(new Date(ts))}`
}

export function longDate(ts: number): string {
  return long.format(new Date(ts))
}

/** plural(5, ['нотатка', 'нотатки', 'нотаток']) → «нотаток» */
export function plural(n: number, forms: [string, string, string]): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return forms[0]
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1]
  return forms[2]
}

export const notesWord = (n: number) => `${n} ${plural(n, [tt('нотатка'), tt('нотатки'), tt('нотаток')])}`

/** Короткий опис нотатки для карток: без заголовка й службової розмітки */
export function snippet(n: Note): string {
  if (isCipher(n.text)) return tt('🔒 Нотатка заблокована паролем')
  const lines = n.text.split('\n').filter((l) => l.trim())
  if (!n.title.trim()) lines.shift()
  return plainChars(lines.join(' '))
    .replace(/!\[((?:🎙|📎)[^\]]*)\]\([^)]*\)/g, ' $1 ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ' + tt('[картинка]') + ' ')
    .replace(/[#>*`~]+/g, '')
    .replace(/\[([ xX])\]/g, '')
    .replace(/\[\[|\]\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180)
}
