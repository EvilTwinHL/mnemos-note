// Модуль «Дошка»: Trello на базі нотаток. Дошка — тека, картка — нотатка, стовпці — статуси або підтеки.
import type { ModuleDef } from '../../core/modules.svelte'
import { registerPref } from '../../core/prefs.svelte'
import BoardTool from './BoardTool.svelte'

import { tt } from '../../core/i18n'
/** Те, що дошка пам'ятає на пристрої: обрана дошка (своя на кожному) та стовпці */
const KEY = 'mynote.board'
function stored(): { boardId?: string; cfgs: object } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...v, cfgs: v.cfgs ?? {} }
  } catch {
    return { cfgs: {} }
  }
}
function store(cfgs: object) {
  if (!cfgs || typeof cfgs !== 'object') return
  try {
    const v = stored()
    localStorage.setItem(KEY, JSON.stringify({ ...v, cfgs: { ...v.cfgs, ...cfgs } }))
  } catch {
    /* ігноруємо */
  }
}

const mod: ModuleDef = {
  id: 'board',
  name: tt('Дошка'),
  description: tt('Картки в стовпцях, як у Trello: перетягування, швидке додавання, прогрес чекліста'),
  version: '1.0.0',
  slots: [tt('Інструмент'), tt('Палітра')],
  setup(ctx) {
    ctx.addTool({ id: 'board', title: tt('Дошка'), icon: 'board', component: BoardTool, editor: 'drawer' })
    // Стовпці дощок ідуть із профілем, щоб на іншому пристрої були ті самі
    return registerPref({ key: 'settings.boards', group: 'lists', get: () => stored().cfgs, set: (v: object) => store(v) })
  },
}

export default mod