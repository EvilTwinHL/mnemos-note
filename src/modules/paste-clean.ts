// Модуль «Чиста вставка»: прибирає зайве зі скопійованого тексту (сайти, месенджери).
import { ed, insertText } from '../core/editing.svelte'
import type { ModuleDef } from '../core/modules.svelte'
import { updateNote } from '../core/store.svelte'

import { tt } from '../core/i18n'
// Невидимі символи й нерозривні пробіли (задано через RegExp, щоб код лишався читабельним)
const INVISIBLE = new RegExp('[\\u200B-\\u200D\\u2060\\uFEFF\\u00AD]', 'g')
const NBSP = new RegExp('[\\u00A0\\u2007\\u202F]', 'g')

/** Правила обережні: не змінюють зміст, лише «сміття» форматування */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(INVISIBLE, '')
    .replace(NBSP, ' ')
    .replace(/\t/g, '  ')
    .replace(/(\S)[ ]{2,}(?=\S)/g, '$1 ') // подвійні пробіли всередині рядка
    .replace(/[ ]+$/gm, '') // пробіли в кінці рядків
    .replace(/\n{3,}/g, '\n\n') // забагато порожніх рядків
    .trim()
}

const mod: ModuleDef = {
  id: 'paste-clean',
  name: tt('Чиста вставка'),
  description: tt('Прибирає зайві пробіли й порожні рядки'),
  version: '1.0.0',
  core: true,
  slots: [tt('Панель'), tt('Меню')],
  setup(ctx) {
    const pasteClean = async (insert: (t: string) => void) => {
      try {
        const text = cleanText(await navigator.clipboard.readText())
        if (!text) return ctx.notify(tt('Буфер обміну порожній'))
        insert(text)
      } catch {
        ctx.notify(tt('Браузер не дав доступ до буфера обміну'))
      }
    }

    ctx.addToolbarButton({
      id: 'paste-clean',
      icon: 'eraser',
      title: tt('Чиста вставка'),
      run: (editor) => pasteClean(editor.insert),
    })

    ctx.addNoteAction({
      id: 'clean-note',
      label: tt('Очистити пробіли'),
      icon: 'eraser',
      run(note) {
        const cleaned = cleanText(note.text)
        if (cleaned === note.text) return ctx.notify(tt('Нотатка вже чиста'))
        updateNote(note.id, { text: cleaned })
        ctx.notify(tt('Текст нотатки очищено'))
      },
    })

    ctx.addCommand({
      id: 'paste-clean',
      title: tt('Чиста вставка'),
      icon: 'eraser',
      kbd: 'Ctrl+Shift+V',
      run: () => {
        if (!ed.editor) return ctx.notify(tt('Спершу відкрийте нотатку для редагування'))
        return pasteClean(insertText)
      },
    })
  },
}

export default mod
