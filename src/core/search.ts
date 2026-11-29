// Пошук нотаток: звичайні слова плюс фільтри в самому запиті.
//   #тег               тег (вкладені теги: #проєкт знаходить і #проєкт/назва)
//   колекція:Назва     нотатки з колекції (також in:), назва в лапках, якщо з пробілами
//   є:чекліст          є чекліст | таблиця | посилання | картинка | закріплена | архів  (також has:)
//   змінено:7д         змінено за останні N днів; також сьогодні, тиждень, місяць (створено: так само)
//   "точна фраза"      слова саме в такому порядку
// Це чиста логіка без залежностей від стану застосунку: її використовують і список, і палітра, і розумні папки.
import { isCipher } from './lock-crypto'
import type { Note } from './types'

export interface ParsedQuery {
  terms: string[]
  tags: string[]
  collections: string[]
  has: string[]
  modifiedSince?: number
  createdSince?: number
}

const DAY = 86_400_000

function periodStart(value: string, now: number): number | undefined {
  const v = value.toLowerCase()
  if (v === 'сьогодні' || v === 'today') return new Date(new Date(now).setHours(0, 0, 0, 0)).getTime()
  if (v === 'тиждень' || v === 'week') return now - 7 * DAY
  if (v === 'місяць' || v === 'month') return now - 30 * DAY
  const m = /^(\d+)\s*(д|дн|днів|d|days?)?$/.exec(v)
  return m ? now - Number(m[1]) * DAY : undefined
}

/** Розбиває на слова, зберігаючи фрагменти в лапках разом */
function tokenize(q: string): string[] {
  const out: string[] = []
  const re = /(?:[^\s"]+:)?"[^"]*"|\S+/g
  for (const m of q.matchAll(re)) out.push(m[0])
  return out
}

const unquote = (s: string) => s.replace(/^"|"$/g, '')

export function parseQuery(q: string, now = Date.now()): ParsedQuery {
  const p: ParsedQuery = { terms: [], tags: [], collections: [], has: [] }
  for (const raw of tokenize(q)) {
    const tag = /^#(.+)$/.exec(raw)
    if (tag) {
      p.tags.push(tag[1].toLowerCase())
      continue
    }
    const op = /^([^\s:"]+):(.*)$/.exec(raw)
    if (op) {
      const key = op[1].toLowerCase()
      const val = unquote(op[2]).trim()
      if (val) {
        if (key === 'тека' || key === 'колекція' || key === 'в' || key === 'in') {
          p.collections.push(val.toLowerCase())
          continue
        }
        if (key === 'є' || key === 'has') {
          p.has.push(val.toLowerCase())
          continue
        }
        if (key === 'тег' || key === 'tag') {
          p.tags.push(val.replace(/^#/, '').toLowerCase())
          continue
        }
        if (key === 'змінено' || key === 'modified') {
          const t = periodStart(val, now)
          if (t !== undefined) {
            p.modifiedSince = t
            continue
          }
        }
        if (key === 'створено' || key === 'created') {
          const t = periodStart(val, now)
          if (t !== undefined) {
            p.createdSince = t
            continue
          }
        }
      }
    }
    const term = unquote(raw).toLowerCase()
    if (term) p.terms.push(term)
  }
  return p
}

export const isEmptyQuery = (p: ParsedQuery): boolean =>
  !p.terms.length && !p.tags.length && !p.collections.length && !p.has.length && p.modifiedSince === undefined && p.createdSince === undefined

const HAS: Record<string, (n: Note) => boolean> = {
  чекліст: (n) => /^\s*[-*+] \[[ xX]\]/m.test(n.text),
  checklist: (n) => /^\s*[-*+] \[[ xX]\]/m.test(n.text),
  task: (n) => /^\s*[-*+] \[[ xX]\]/m.test(n.text),
  таблиця: (n) => /^\s*\|.+\|\s*$/m.test(n.text),
  table: (n) => /^\s*\|.+\|\s*$/m.test(n.text),
  посилання: (n) => /https?:\/\/|\[\[[^\]]+\]\]/.test(n.text),
  link: (n) => /https?:\/\/|\[\[[^\]]+\]\]/.test(n.text),
  картинка: (n) => /!\[[^\]]*\]\([^)]+\)/.test(n.text),
  image: (n) => /!\[[^\]]*\]\([^)]+\)/.test(n.text),
  закріплена: (n) => n.pinned,
  pinned: (n) => n.pinned,
  улюблена: (n) => !!n.fav,
  улюблені: (n) => !!n.fav,
  fav: (n) => !!n.fav,
  архів: (n) => n.archived,
  archived: (n) => n.archived,
}

/** Прочитаний текст прикріпленого файлу; low: той самий у нижньому регістрі */
export interface FileText {
  name: string
  text: string
  low: string
}

/**
 * pathNames: назви колекцій від кореня до колекції нотатки (у нижньому регістрі).
 * files: тексти прикріплених файлів; питаємо, лише коли слова немає в самій нотатці
 */
export function matchesQuery(n: Note, p: ParsedQuery, pathNames: (collectionId: string) => string[], files?: (n: Note) => FileText[]): boolean {
  if (p.modifiedSince !== undefined && n.updated < p.modifiedSince) return false
  if (p.createdSince !== undefined && n.created < p.createdSince) return false
  for (const t of p.tags) {
    if (!n.tags.some((x) => {
      const g = x.toLowerCase()
      return g === t || g.startsWith(t + '/')
    })) return false
  }
  if (p.collections.length) {
    const names = pathNames(n.collectionId)
    for (const c of p.collections) if (!names.some((x) => x.includes(c))) return false
  }
  for (const h of p.has) {
    const test = HAS[h]
    if (!test || !test(n)) return false
  }
  if (p.terms.length) {
    // Зашифрований текст не шукаємо: це лише набір символів
    const hay = `${n.title}\n${isCipher(n.text) ? '' : n.text}\n${n.tags.join(' ')}\n${n.source}`.toLowerCase()
    let docs: FileText[] | undefined
    if (!p.terms.every((t) => hay.includes(t) || (docs ??= files?.(n) ?? []).some((d) => d.low.includes(t)))) return false
  }
  return true
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

/**
 * Уривок тексту навколо першого збігу з підсвіченими словами (безпечний HTML).
 * Повертає порожній рядок, якщо слів для пошуку немає. Якщо в тексті нотатки слів немає, а є в прикріпленому
 * файлі, уривок береться з файлу й починається з його назви.
 */
export function highlightSnippet(n: Note, terms: string[], files?: (n: Note) => FileText[], radius = 70): string {
  if (!terms.length || isCipher(n.text)) return ''
  const own = `${n.title}
${n.text}`.toLowerCase()
  const doc = terms.some((t) => own.includes(t)) ? undefined : files?.(n).find((d) => terms.some((t) => d.low.includes(t)))
  const flat = (doc ? doc.text : n.text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*`~|]+/g, ' ')
    .replace(/\[([ xX])\]/g, ' ')
    .replace(/\[\[|\]\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const low = flat.toLowerCase()
  let at = -1
  for (const t of terms) {
    const i = low.indexOf(t)
    if (i !== -1 && (at === -1 || i < at)) at = i
  }
  // Назва файлу вже займає місце в рядку, тож перед знайденим словом лишаємо менше
  const start = at === -1 ? 0 : Math.max(0, at - (doc ? 12 : radius / 2))
  let part = flat.slice(start, start + radius * 2)
  if (!part) return ''
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  part = part
    .split(re)
    .map((piece, i) => (i % 2 ? `<mark>${esc(piece)}</mark>` : esc(piece)))
    .join('')
  return (doc ? `📎 ${esc(doc.name)}: ` : '') + (start > 0 ? '…' : '') + part + (start + radius * 2 < flat.length ? '…' : '')
}

// ---------- Вкладені теги ----------

export interface TagNode {
  name: string
  /** Повний шлях: проєкт/назва */
  path: string
  /** Нотатки з цим тегом разом із вкладеними */
  count: number
  children: TagNode[]
}

/** Теги з «/» утворюють дерево: #проєкт/назва лежить усередині #проєкт */
export function buildTagTree(tags: { tag: string; count: number }[]): TagNode[] {
  const roots: TagNode[] = []
  const find = (list: TagNode[], path: string, name: string): TagNode => {
    let node = list.find((x) => x.path === path)
    if (!node) {
      node = { name, path, count: 0, children: [] }
      list.push(node)
    }
    return node
  }
  for (const { tag, count } of tags) {
    const parts = tag.split('/').filter(Boolean)
    let level = roots
    let acc = ''
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part
      const node = find(level, acc, part)
      node.count += count
      level = node.children
    }
  }
  const sort = (list: TagNode[]) => {
    list.sort((a, b) => a.name.localeCompare(b.name, 'uk'))
    for (const x of list) sort(x.children)
  }
  sort(roots)
  return roots
}

// ---------- Зворотні посилання ----------

/** Назви, на які посилається текст через [[Назва]] */
export function wikiTargets(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/\[\[([^\]\n]+)\]\]/g)) out.push(m[1].split('|')[0].trim().toLowerCase())
  return out
}
