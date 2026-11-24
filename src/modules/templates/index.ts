// Модуль «Шаблони»: нова нотатка чи набір нотаток з шаблону, власні шаблони з нотатки чи теки.
// Шаблони лежать у службовій теки «Шаблони» як звичайні нотатки, тому синхронізуються й редагуються як усі.
import type { ModuleDef } from '../../core/modules.svelte'
import { app } from '../../core/store.svelte'
import { openTemplatePicker, saveCollectionAsTemplate, saveNoteAsTemplate } from './templates.svelte'
import TemplatePicker from './TemplatePicker.svelte'

import { tt } from '../../core/i18n'
const mod: ModuleDef = {
  id: 'templates',
  name: tt('Шаблони'),
  description: tt('Нова нотатка чи набір нотаток з шаблону, власні шаблони, змінні {{дата}} і {{назва}}'),
  version: '1.0.0',
  slots: [tt('Нова нотатка'), tt('Меню'), tt('Палітра')],
  setup(ctx) {
    app.templatesOn = true
    ctx.addNewNoteSource({ id: 'from-template', label: tt('Нова з шаблону…'), icon: 'sparkle', run: ({ parentId }) => openTemplatePicker(parentId) })
    ctx.addNoteAction({ id: 'save-as-template', label: tt('Зберегти як шаблон'), icon: 'sparkle', run: (note) => saveNoteAsTemplate(note.id) })
    ctx.addCollectionAction({ id: 'save-as-template', label: tt('Зберегти як шаблон'), icon: 'sparkle', run: (col) => saveCollectionAsTemplate(col.id) })
    ctx.addOverlay({ id: 'picker', component: TemplatePicker })
    return () => {
      app.templatesOn = false
    }
  },
}

export default mod