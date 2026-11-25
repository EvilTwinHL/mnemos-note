// Дії над текстом редактора: форматування, буфер обміну, скасування.
// Редактор показує текст «як у Word» (жирний, чекбокси, списки видно одразу), а в нотатці він
// зберігається як Markdown: так його легко переносити в інші програми й синхронізувати.
import { promptBox } from './ask.svelte'
import type { Editor, JSONContent } from '@tiptap/core'
import type { EditorApi } from './modules.svelte'
import { app, createNote, notify } from './store.svelte'

import { tt } from './i18n'
/** Поточний редактор відкритої нотатки (ставить компонент RichEditor) */
export const ed = $state({
  editor: undefined as Editor | undefined,
  /** Панель «Знайти й замінити» відкрита; replace — з полем заміни (Ctrl+H) */
  findOpen: false,
  findReplace: false,
  /** Заголовки відкритої нотатки (для структури) */
  headings: [] as { level: number; text: string; pos: number }[],
  /** Слів у виділеному фрагменті (0, якщо нічого не виділено) */
  selWords: 0,
  /** Підказки після набору [[ : нотатки, на які можна послатися */
  wiki: { open: false, from: 0, x: 0, y: 0, index: 0, query: '', items: [] as { title: string; create?: boolean }[] },
})

export function closeWiki() {
  ed.wiki.open = false
}

/** Дивиться, чи курсор стоїть одразу після [[текст, і показує перелік нотаток */
export function updateWiki() {
  const e = ed.editor
  if (!e || !e.isEditable || !e.state.selection.empty) return closeWiki()
  const { $from: at } = e.state.selection
  const before = at.parent.textBetween(0, at.parentOffset, undefined, '\0')
  const m = /\[\[([^\[\]\n]*)$/.exec(before)
  if (!m) return closeWiki()
  const q = m[1].trim().toLowerCase()
  const titles = app.notes
    .filter((n) => n.deletedAt === null && n.title.trim() && (!q || n.title.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.title.toLowerCase().startsWith(q)) - Number(a.title.toLowerCase().startsWith(q)) || b.updated - a.updated)
    .slice(0, 6)
    .map((n) => ({ title: n.title.trim() }))
  const unique = titles.filter((t, i) => titles.findIndex((x) => x.title.toLowerCase() === t.title.toLowerCase()) === i)
  const exact = unique.some((t) => t.title.toLowerCase() === q)
  const items = q && !exact ? [...unique, { title: m[1].trim(), create: true }] : unique
  if (!items.length) return closeWiki()
  const c = e.view.coordsAtPos(e.state.selection.from)
  ed.wiki = { open: true, from: e.state.selection.from - m[0].length, x: c.left, y: c.bottom + 6, index: Math.min(ed.wiki.index, items.length - 1), query: m[1], items }
}

/** Вставляє [[Назва]] замість набраного [[текст; для нової назви створює нотатку */
export function acceptWiki(i = ed.wiki.index) {
  const e = ed.editor
  const item = ed.wiki.items[i]
  if (!e || !item) return
  if (item.create) createNote({ title: item.title, collectionId: app.notes.find((n) => n.id === app.selectedId)?.collectionId })
  const to = e.state.selection.from
  e.chain().focus().insertContentAt({ from: ed.wiki.from, to }, '[[' + item.title + ']]').run()
  closeWiki()
}

/** Оновлює список заголовків і лічильник виділеного після зміни тексту чи виділення */
export function refreshOutline() {
  const e = ed.editor
  if (!e) {
    ed.headings = []
    return
  }
  const list: { level: number; text: string; pos: number }[] = []
  e.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') list.push({ level: Number(node.attrs.level) || 1, text: node.textContent.trim(), pos })
    return node.type.name === 'doc'
  })
  ed.headings = list
}

export function refreshSelection() {
  const e = ed.editor
  if (!e) {
    ed.selWords = 0
    return
  }
  const { from, to, empty } = e.state.selection
  const t = empty ? '' : e.state.doc.textBetween(from, to, ' ', ' ').trim()
  ed.selWords = t ? t.split(/\s+/).length : 0
}

/** Переходить до заголовка: ставить курсор і показує його вгорі */
export function goToHeading(pos: number) {
  const e = ed.editor
  if (!e) return
  e.chain().focus().setTextSelection(pos + 1).run()
  const dom = e.view.nodeDOM(pos) as HTMLElement | null
  dom?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

/** Відкриває «Знайти й замінити»; виділений текст одразу стає запитом */
export function openFind(replace = false) {
  ed.findReplace = replace
  ed.findOpen = true
}

export const isInTable = (): boolean => !!ed.editor?.isActive('table')

/**
 * Приводить Markdown з редактора до звичного вигляду: звичайний перенос рядка без двох пробілів
 * і посилання [[Назва]] без екранування.
 */
export function cleanMarkdown(md: string): string {
  return md
    .replace(/ {2}\n/g, '\n')
    .replace(/\\\[\\\[([^\]\\\n]+?)\\\]\\\]/g, '[[$1]]')
    .replace(/\n{3,}(?=\|)/g, '\n\n') // таблиця: зайві порожні рядки до й після
    .replace(/(\|)\n{3,}/g, '$1\n\n')
}

/** Перетворює звичайний текст на вміст редактора: кожен рядок стає абзацом */
function textToContent(text: string): JSONContent[] {
  return text.replace(/\r\n?/g, '\n').split('\n').map((line) => ({
    type: 'paragraph',
    ...(line ? { content: [{ type: 'text', text: line }] } : {}),
  }))
}

export function insertText(text: string) {
  const e = ed.editor
  if (!e) return
  if (!text.includes('\n')) {
    if (text) e.chain().focus().insertContent({ type: 'text', text }).run()
    else e.chain().focus().deleteSelection().run()
    return
  }
  e.chain().focus().insertContent(textToContent(text)).run()
}

/** Виділене як звичайний текст (абзаци розділені порожнім рядком) */
export function selectedText(): string {
  const e = ed.editor
  if (!e) return ''
  const { from, to } = e.state.selection
  return e.state.doc.textBetween(from, to, '\n\n', '\n')
}

/** Виділене як Markdown */
export function selectedMarkdown(): string {
  const e = ed.editor
  if (!e || !e.markdown) return selectedText()
  const { from, to } = e.state.selection
  if (from === to) return ''
  const slice = e.state.doc.slice(from, to)
  return cleanMarkdown(e.markdown.serialize({ type: 'doc', content: slice.content.toJSON() as JSONContent[] })).trim()
}

export const wholePlain = (): string => ed.editor?.state.doc.textBetween(0, ed.editor.state.doc.content.size, '\n\n', '\n') ?? ''
export const wholeMarkdown = (): string => cleanMarkdown(ed.editor?.getMarkdown() ?? '').trim()

/** Виділене, а якщо нічого не виділено — увесь текст (у Markdown, його приймає експорт) */
export function selectedOrAll(): { text: string; whole: boolean } {
  const sel = selectedMarkdown()
  return sel.trim() ? { text: sel, whole: false } : { text: wholeMarkdown(), whole: true }
}

async function toClipboard(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    notify(tt('Скопійовано {what}', { what }))
  } catch {
    notify(tt('Браузер не дозволив копіювати'))
  }
}

/** Копіює виділене (або весь текст, якщо нічого не виділено) як Markdown */
export function copyAsMarkdown() {
  const { text, whole } = selectedOrAll()
  return toClipboard(text, whole ? tt('усю нотатку як Markdown') : tt('виділене як Markdown'))
}

/** Копіює виділене (або весь текст) без форматування */
export function copyAsPlain() {
  const sel = selectedText()
  return sel.trim() ? toClipboard(sel, tt('виділене без форматування')) : toClipboard(wholePlain(), tt('усю нотатку без форматування'))
}

const run = (fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => {
  const e = ed.editor
  if (e) fn(e.chain().focus()).run()
}

export const heading1 = () => run((c) => c.toggleHeading({ level: 1 }))
export const heading2 = () => run((c) => c.toggleHeading({ level: 2 }))
export const bulletList = () => run((c) => c.toggleBulletList())
export const numberList = () => run((c) => c.toggleOrderedList())
export const checkList = () => run((c) => c.toggleTaskList())
export const quoteBlock = () => run((c) => c.toggleBlockquote())
export const bold = () => run((c) => c.toggleBold())
export const italic = () => run((c) => c.toggleItalic())
export const strike = () => run((c) => c.toggleStrike())
export const inlineCode = () => run((c) => c.toggleCode())
export const horizontalRule = () => run((c) => c.setHorizontalRule())
export const heading3 = () => run((c) => c.toggleHeading({ level: 3 }))

// Таблиці: у Markdown вони зберігаються як звичайні таблиці з вертикальними рисками
export const insertTable = () => run((c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))
export const tableRowAfter = () => run((c) => c.addRowAfter())
export const tableRowBefore = () => run((c) => c.addRowBefore())
export const tableColAfter = () => run((c) => c.addColumnAfter())
export const tableColBefore = () => run((c) => c.addColumnBefore())
export const tableDeleteRow = () => run((c) => c.deleteRow())
export const tableDeleteCol = () => run((c) => c.deleteColumn())
export const tableDelete = () => run((c) => c.deleteTable())

export async function insertLink() {
  const e = ed.editor
  if (!e) return
  const prev = (e.getAttributes('link').href as string | undefined) ?? 'https://'
  const url = await promptBox(tt('Адреса посилання (порожньо, щоб прибрати):'), prev)
  if (url === null) return
  if (!url.trim()) e.chain().focus().extendMarkRange('link').unsetLink().run()
  else e.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run()
}

export async function cutSelection() {
  const e = ed.editor
  if (!e) return
  e.view.focus()
  if (document.execCommand('cut')) return
  const sel = selectedText()
  if (!sel) return
  try {
    await navigator.clipboard.writeText(sel)
    e.chain().focus().deleteSelection().run()
  } catch {
    notify(tt('Браузер не дозволив вирізати'))
  }
}

export async function copySelection() {
  const e = ed.editor
  if (!e) return
  e.view.focus()
  if (document.execCommand('copy')) return
  try {
    await navigator.clipboard.writeText(selectedText())
  } catch {
    notify(tt('Браузер не дозволив копіювати'))
  }
}

export async function pasteClipboard() {
  try {
    insertText(await navigator.clipboard.readText())
  } catch {
    notify(tt('Немає доступу до буфера. Спробуйте Ctrl+V'))
  }
}

export const selectAllText = () => run((c) => c.selectAll())
export const undoEdit = () => run((c) => c.undo())
export const redoEdit = () => run((c) => c.redo())

/** Доступ для модулів: кнопка модуля отримує саме це */
export function getEditorApi(): EditorApi {
  return {
    insert: insertText,
    selection: selectedText,
    get el() {
      return ed.editor?.view.dom as HTMLElement | undefined
    },
  }
}
