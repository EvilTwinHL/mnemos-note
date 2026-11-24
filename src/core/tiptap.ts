// Редактор і його розширення зібрані тут, щоб вантажитись окремим файлом лише тоді,
// коли відкривають нотатку: список нотаток і старт застосунку лишаються легкими.
import { Editor, type EditorOptions } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Markdown } from '@tiptap/markdown'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { imageUrl } from './files'
import { FindExtension } from './find'
import { MarkersExtension } from './markers'

/** Картинка: у тексті src виглядає як mn:ІД, а показується із файлу на пристрої чи сервера */
const NoteImage = Image.extend({
  addNodeView() {
    return ({ node }) => {
      const img = document.createElement('img')
      img.alt = String(node.attrs.alt ?? '')
      img.draggable = false
      img.className = 'mn-img'
      let gone = false
      let tries = 0
      const load = async (src: string) => {
        const url = await imageUrl(src)
        if (gone) return
        if (url) img.src = url
        else if (tries++ < 8) setTimeout(() => load(src), 4000) // файл ще доїжджає з іншого пристрою
        else img.classList.add('mn-img-missing')
      }
      void load(String(node.attrs.src ?? ''))
      return {
        dom: img,
        update: (n) => n.type.name === 'image' && n.attrs.src === node.attrs.src,
        destroy: () => (gone = true),
      }
    }
  },
})

export function createEditor(options: Partial<EditorOptions>, noteId = ''): Editor {
  return new Editor({
    ...options,
    contentType: 'markdown',
    extensions: [
      StarterKit.configure({ underline: false, link: { openOnClick: false, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      NoteImage.configure({ inline: false, allowBase64: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      FindExtension,
      MarkersExtension.configure({ noteId }),
      // breaks: звичайний перенос рядка в нотатці лишається переносом, а не склеюється
      Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
    ],
  })
}
