// Підсвічування в тексті нотатки: фрагменти, які позначили модулі (наприклад, запис, з якого зроблено подію),
// виділяються напівпрозорим кольором. Це лише відображення, у Markdown нотатки нічого не додається.
import { Extension } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Marker } from './modules.svelte'
import { markersFor } from './markerdata'

export const markersKey = new PluginKey('markers')

function build(doc: Node, markers: Marker[]): DecorationSet {
  if (!markers.length) return DecorationSet.empty
  const decos: Decoration[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    let text = ''
    const at: number[] = []
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i++) at.push(pos + 1 + offset + i)
        text += child.text
      } else {
        at.push(pos + 1 + offset)
        text += '\n'
      }
    })
    const low = text.toLowerCase()
    for (const m of markers) {
      for (const t of m.texts) {
        const needle = t.trim().toLowerCase()
        if (!needle) continue
        const i = low.indexOf(needle)
        if (i < 0 || low.length !== text.length) continue
        decos.push(Decoration.inline(at[i], at[i + needle.length - 1] + 1, { class: 'ev-hl', style: `--hc:${m.color}`, title: m.title ?? '', 'data-mk': `${m.hid ?? ''}|${m.id ?? ''}` }))
      }
    }
    return false
  })
  return DecorationSet.create(doc, decos)
}

export const MarkersExtension = Extension.create<{ noteId: string }>({
  name: 'markers',
  addOptions: () => ({ noteId: '' }),
  addProseMirrorPlugins() {
    const noteId = this.options.noteId
    return [
      new Plugin<DecorationSet>({
        key: markersKey,
        state: {
          init: (_, state) => build(state.doc, noteId ? markersFor(noteId) : []),
          apply(tr, prev, _old, state) {
            if (tr.docChanged || tr.getMeta(markersKey)) return build(state.doc, noteId ? markersFor(noteId) : [])
            return prev
          },
        },
        props: { decorations: (state) => markersKey.getState(state) ?? DecorationSet.empty },
      }),
    ]
  },
})