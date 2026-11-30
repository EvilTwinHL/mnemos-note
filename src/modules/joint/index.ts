// Модуль «Спільні»: дні двох людей (справи, меню, покупки, записи, події) і книга рецептів.
// Людина за постійним посиланням бачить лише цей простір. Службові нотатки серед звичайних не показуються.
import { tt } from '../../core/i18n'
import { pushSources, queuePushes } from '../../core/pushes'
import { reminderChecks } from '../../core/reminders'
import type { ModuleDef } from '../../core/modules.svelte'
import { app } from '../../core/store.svelte'
import JointTool from './JointTool.svelte'
import { checkJointReminders, jointPushItems } from './remind'

const mod: ModuleDef = {
  id: 'joint',
  name: tt('Спільні'),
  description: tt('Спільні справи, меню, покупки й події з близькою людиною за постійним посиланням'),
  version: '1.0.0',
  slots: [tt('Інструмент'), tt('Палітра')],
  setup(ctx) {
    // Нагадування про спільні події: поки застосунок відкрито, а з push і коли закритий
    reminderChecks.add(checkJointReminders)
    pushSources.add(jointPushItems)
    const queue = () => queuePushes(() => app.ready)
    ctx.on('note:updated', queue)
    ctx.on('note:created', queue)
    ctx.on('app:ready', queue)
    document.addEventListener('visibilitychange', queue)
    if (app.ready) queue()
    ctx.addTool({ id: 'joint', title: tt('Спільні'), icon: 'users', component: JointTool })
    ctx.addCommand({ id: 'joint-open', title: tt('Спільні: сьогодні'), icon: 'users', run: () => void (app.tool = 'joint') })
    return () => {
      reminderChecks.delete(checkJointReminders)
      pushSources.delete(jointPushItems)
      document.removeEventListener('visibilitychange', queue)
      queue()
    }
  },
}

export default mod
