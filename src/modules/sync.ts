// Модуль «Синхронізація»: однакові нотатки на всіх пристроях через ваш сервер Cloudflare.
import type { ModuleDef } from '../core/modules.svelte'
import { app } from '../core/store.svelte'
import { readLinkRequest, startSync, syncNow } from '../core/sync.svelte'

import { tt } from '../core/i18n'
const mod: ModuleDef = {
  id: 'sync',
  name: tt('Синхронізація'),
  description: tt('Однакові нотатки на всіх пристроях через ваш сервер Cloudflare'),
  version: '1.0.0',
  core: true,
  slots: [tt('Меню'), tt('Палітра')],
  setup(ctx) {
    ctx.addCommand({
      id: 'sync-settings',
      title: tt('Синхронізація: налаштування'),
      icon: 'restore',
      run: () => {
        app.syncOpen = true
      },
    })
    ctx.addCommand({
      id: 'sync-now',
      title: tt('Синхронізувати зараз'),
      icon: 'restore',
      run: async () => {
        await syncNow()
      },
    })
    // Відкрито за посиланням входу з Windows-застосунку: одразу показуємо екран підтвердження
    if (readLinkRequest()) app.syncOpen = true
    return startSync()
  },
}

export default mod
