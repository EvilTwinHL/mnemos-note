// Пошук і заміна в нотатці: збіги підсвічуються прямо в тексті (розширення редактора).
import { Extension, type Editor } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export interface Match {
  from: number
  to: number
}

interface FindState {
  query: string
  caseSensitive: boolean
  current: number
  matches: Match[]
  deco: DecorationSet
}

export const findKey = new PluginKey<FindState>('find')

const EMPTY: FindState = { query: '', caseSensitive: false, current: 0, matches: [], deco: DecorationSet.empty }

/** Усі збіги в документі. Шукаємо в межах абзацу, тож збіг може охоплювати кілька форматувань */
function findMatches(doc: import('@tiptap/pm/model').Node, query: string, caseSensitive: boolean): Match[] {
  if (!query) return []
  const needle = caseSensitive ? query : query.toLowerCase()
  const out: Match[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    let text = ''
    const at: number[] = []
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i++) at.push(pos + 1 + offset + i)
        text += child.text
      } else {
        // Не текстовий вміст (картинка, перенос рядка): не дає збігів, але розриває слово
        at.push(pos + 1 + offset)
        text += '\n'
      }
    })
    const hay = caseSensitive ? text : text.toLowerCase()
    if (hay.length !== text.length) return false
    let i = hay.indexOf(needle)
    while (i !== -1) {
      out.push({ from: at[i], to: at[i + needle.length - 1] + 1 })
      i = hay.indexOf(needle, i + needle.length)
    }
    return false
  })
  return out
}

function build(doc: import('@tiptap/pm/model').Node, query: string, caseSensitive: boolean, current: number): FindState {
  const matches = findMatches(doc, query, caseSensitive)
  const cur = matches.length ? ((current % matches.length) + matches.length) % matches.length : 0
  const deco = DecorationSet.create(
    doc,
    matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === cur ? 'fm fm-cur' : 'fm' })),
  )
  return { query, caseSensitive, current: cur, matches, deco }
}

type Meta = { query?: string; caseSensitive?: boolean; current?: number; step?: number }

export const FindExtension = Extension.create({
  name: 'find',
  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, prev) {
            const meta = tr.getMeta(findKey) as Meta | undefined
            if (meta) {
              const query = meta.query ?? prev.query
              const cs = meta.caseSensitive ?? prev.caseSensitive
              const current = meta.step !== undefined ? prev.current + meta.step : (meta.current ?? 0)
              return build(tr.doc, query, cs, current)
            }
            if (tr.docChanged && prev.query) return build(tr.doc, prev.query, prev.caseSensitive, prev.current)
            return prev
          },
        },
        props: {
          decorations: (state) => findKey.getState(state)?.deco ?? DecorationSet.empty,
        },
      }),
    ]
  },
})

export const findState = (editor: Editor | undefined): FindState => (editor && findKey.getState(editor.state)) || EMPTY

export function setFind(editor: Editor, query: string, caseSensitive: boolean) {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, { query, caseSensitive, current: 0 }))
}

export function stepFind(editor: Editor, step: 1 | -1) {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, { step }))
}

export function clearFind(editor: Editor) {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, { query: '', current: 0 }))
}

/** Замінює поточний збіг; повертає, чи була заміна */
export function replaceCurrent(editor: Editor, text: string): boolean {
  const s = findState(editor)
  const m = s.matches[s.current]
  if (!m) return false
  const tr = editor.state.tr.insertText(text, m.from, m.to)
  // Курсор лишається поруч, а наступний збіг стає поточним
  tr.setMeta(findKey, { current: s.current })
  editor.view.dispatch(tr)
  return true
}

/** Замінює всі збіги одним кроком (скасувати вертає все разом); повертає кількість замін */
export function replaceAll(editor: Editor, text: string): number {
  const s = findState(editor)
  if (!s.matches.length) return 0
  const tr = editor.state.tr
  for (const m of [...s.matches].reverse()) tr.insertText(text, m.from, m.to)
  editor.view.dispatch(tr)
  return s.matches.length
}
