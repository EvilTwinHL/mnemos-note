// Модуль «Лічильник слів»: слова, символи й час читання під текстом і у «Відомостях».
import { ed } from '../core/editing.svelte'
import type { ModuleDef } from '../core/modules.svelte'
import { plural } from '../core/format'
import { isCipher } from '../core/lock-crypto'
import type { Note } from '../core/types'

import { tt } from '../core/i18n'
function stats(note: Note) {
  if (isCipher(note.text)) return { words: 0, chars: 0, minutes: 0 }
  const words = note.text.trim() ? note.text.trim().split(/\s+/).length : 0
  return { words, chars: note.text.length, minutes: Math.max(1, Math.round(words / 200)) }
}

const mod: ModuleDef = {
  id: 'word-count',
  name: tt('Лічильник слів'),
  description: tt('Слова, символи, час читання'),
  version: '1.0.0',
  core: true,
  slots: [tt('Статус'), tt('Відомості')],
  setup(ctx) {
    ctx.addStatusItem({
      id: 'word-count',
      text(note) {
        if (isCipher(note.text)) return tt('заблоковано паролем')
        const s = stats(note)
        const sel = ed.selWords ? tt('виділено {selWords} · ', { selWords: ed.selWords }) : ''
        return sel + tt('{words} {plural} · ~{minutes} хв читання', { words: s.words, plural: plural(s.words, [tt('слово'), tt('слова'), tt('слів')]), minutes: s.minutes })
      },
    })
    ctx.addDetailsSection({
      id: 'word-count',
      title: tt('Лічильник слів'),
      rows(note) {
        const s = stats(note)
        return [
          { label: tt('Слова'), value: String(s.words) },
          { label: tt('Символи'), value: String(s.chars) },
          { label: tt('Час читання'), value: tt('~{minutes} хв', { minutes: s.minutes }) },
        ]
      },
    })
  },
}

export default mod
