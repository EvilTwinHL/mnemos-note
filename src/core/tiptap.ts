// Редактор і його розширення зібрані тут, щоб вантажитись окремим файлом лише тоді,
// коли відкривають нотатку: список нотаток і старт застосунку лишаються легкими.
import { Editor, type EditorOptions } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Markdown } from '@tiptap/markdown'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { attachName, isAttachAlt } from './attach'
import { openImageEdit, sizeOf } from './imageedit.svelte'
import { attachmentSize, fileSource, openAttachment } from './files'
import { FindExtension } from './find'
import { MarkersExtension } from './markers'

/** Прикріплений файл: назва, розмір і кнопка, якою його забирають */
function attachmentView(dom: HTMLElement, src: string, alt: string) {
  dom.classList.add('mn-attach')
  const open = document.createElement('button')
  open.type = 'button'
  const name = document.createElement('b')
  name.textContent = '📎 ' + attachName(alt)
  const size = document.createElement('small')
  open.append(name, size)
  open.addEventListener('click', () => void openAttachment(src, alt))
  dom.append(open)
  void attachmentSize(src).then((n) => {
    if (n !== null) size.textContent = n < 1000 ? `${n} B` : n < 1_000_000 ? `${Math.round(n / 1000)} KB` : `${(n / 1_000_000).toFixed(1)} MB`
  })
}

/** Картинка чи аудіозапис: у тексті src виглядає як mn:ІД, а показується із файлу на пристрої чи сервера */
const NoteImage = Image.extend({
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div')
      dom.className = 'mn-file'
      const alt = String(node.attrs.alt ?? '')
      if (isAttachAlt(alt)) {
        attachmentView(dom, String(node.attrs.src ?? ''), alt)
        return {
          dom,
          update: (n) => n.type.name === 'image' && n.attrs.src === node.attrs.src && n.attrs.alt === alt,
          stopEvent: (e) => e.target instanceof Element && !!e.target.closest('button'),
          ignoreMutation: () => true,
        }
      }
      const img = document.createElement('img')
      img.alt = String(node.attrs.alt ?? '')
      img.draggable = false
      img.className = 'mn-img'
      const resize = (title: unknown) => {
        const size = sizeOf(title)
        img.style.width = size ? `${size}%` : ''
        img.classList.toggle('sized', size > 0)
      }
      resize(node.attrs.title)
      // Дотик до картинки відкриває вікно з розміром, збереженням і малюванням
      img.addEventListener('click', () => {
        if (!img.classList.contains('mn-img-missing')) openImageEdit(String(node.attrs.src ?? ''), String(node.attrs.alt ?? ''), node.attrs.title)
      })
      dom.append(img)
      let gone = false
      let tries = 0
      const load = async (src: string) => {
        const file = await fileSource(src)
        if (gone) return
        if (file?.type.startsWith('audio/')) {
          const audio = document.createElement('audio')
          audio.controls = true
          audio.preload = 'metadata'
          audio.src = file.url
          const label = document.createElement('span')
          label.textContent = String(node.attrs.alt ?? '')
          dom.classList.add('mn-audio')
          dom.replaceChildren(label, audio)
        } else if (file) img.src = file.url
        else if (tries++ < 8) setTimeout(() => load(src), 4000) // файл ще доїжджає з іншого пристрою
        else img.classList.add('mn-img-missing')
      }
      void load(String(node.attrs.src ?? ''))
      return {
        dom,
        update: (n) => {
          if (n.type.name !== 'image' || n.attrs.src !== node.attrs.src) return false
          node = n
          resize(n.attrs.title)
          return true
        },
        // Натискання на кнопки програвача не є редагуванням тексту
        stopEvent: (e) => e.target instanceof HTMLAudioElement,
        ignoreMutation: () => true,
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
