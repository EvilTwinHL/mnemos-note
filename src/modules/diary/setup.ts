// Перше налаштування щоденника: один раз відкриваємо його параметри, щоб людина додала календарі й свята
import { app } from '../../core/store.svelte'
import { diaryEntries } from './daily'
import { dayMeta } from './events'
import { external } from './external.svelte'
import { diaryUi } from './ui.svelte'

const KEY = 'mynote.diary.setup'

/** Щоденником уже користувались: є записи, події чи підключені календарі */
const used = () =>
  external.subs.length > 0 ||
  [...diaryEntries().values()].some((n) => n.text.trim() || dayMeta(n).events.length || dayMeta(n).attached.length)

export function offerSetup() {
  try {
    if (localStorage.getItem(KEY)) return
    localStorage.setItem(KEY, '1')
  } catch {
    return
  }
  if (used()) return
  diaryUi.welcome = true
  app.modulesOpen = false
  app.settingsOpen = 'mod:diary'
}
