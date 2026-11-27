// Модуль «Конектор ШІ»: налаштування прав і пункти «Доступ для ШІ…» у меню теки та нотатки.
// Вимкнений за замовчуванням; сам доступ перевіряє сервер (worker/src/ai.ts).
import { tt } from '../../core/i18n'
import type { ModuleDef } from '../../core/modules.svelte'
import { noteTitle } from '../../core/store.svelte'
import AiAccessDialog from './AiAccessDialog.svelte'
import AiSettings from './AiSettings.svelte'
import { ai, loadAi, turnOffAi } from './state.svelte'

const mod: ModuleDef = {
  id: 'ai',
  name: tt('Конектор ШІ'),
  description: tt('Claude, ChatGPT чи Gemini працюють з нотатками, які ви їм відкриєте'),
  version: '1.0.0',
  defaultEnabled: false,
  slots: [tt('Меню нотатки'), tt('Меню теки')],
  settings: AiSettings,
  onUserDisable: () => void turnOffAi(),
  setup(ctx) {
    const open = (kind: 'note' | 'folder', id: string, name: string) => {
      ai.target = { kind, id, name }
      void loadAi()
    }
    ctx.addOverlay({ id: 'ai-access', component: AiAccessDialog })
    ctx.addNoteAction({ id: 'ai-note', label: tt('Доступ для ШІ…'), icon: 'module', run: (note) => open('note', note.id, noteTitle(note)) })
    ctx.addCollectionAction({ id: 'ai-folder', label: tt('Доступ для ШІ…'), icon: 'module', run: (col) => open('folder', col.id, col.name) })
    return () => (ai.target = null)
  },
}

export default mod
