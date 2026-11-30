// Модуль «Спільні»: дні двох людей (справи, меню, покупки, записи, події) і книга рецептів.
// Людина за постійним посиланням бачить лише цей простір. Службові нотатки серед звичайних не показуються.
import { tt } from '../../core/i18n'
import type { ModuleDef } from '../../core/modules.svelte'
import { app } from '../../core/store.svelte'
import JointTool from './JointTool.svelte'

const mod: ModuleDef = {
  id: 'joint',
  name: tt('Спільні'),
  description: tt('Спільні справи, меню, покупки й події з близькою людиною за постійним посиланням'),
  version: '1.0.0',
  slots: [tt('Інструмент'), tt('Палітра')],
  setup(ctx) {
    ctx.addTool({ id: 'joint', title: tt('Спільні'), icon: 'users', component: JointTool })
    ctx.addCommand({ id: 'joint-open', title: tt('Спільні: сьогодні'), icon: 'users', run: () => void (app.tool = 'joint') })
  },
}

export default mod
