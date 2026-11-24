// Модуль «Дошка»: Trello на базі нотаток. Дошка — тека, картка — нотатка, стовпці — статуси або підтеки.
import type { ModuleDef } from '../../core/modules.svelte'
import BoardTool from './BoardTool.svelte'

import { tt } from '../../core/i18n'
const mod: ModuleDef = {
  id: 'board',
  name: tt('Дошка'),
  description: tt('Картки в стовпцях, як у Trello: перетягування, швидке додавання, прогрес чекліста'),
  version: '1.0.0',
  slots: [tt('Інструмент'), tt('Палітра')],
  setup(ctx) {
    ctx.addTool({ id: 'board', title: tt('Дошка'), icon: 'board', component: BoardTool, editor: 'drawer' })
  },
}

export default mod