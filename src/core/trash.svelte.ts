// Автоочищення кошика: нотатки, що лежать у ньому довше обраного строку, видаляються назавжди.
// Вимкнено, доки людина сама не обере строк. Налаштування синхронізується з профілем.
import { app, purgeNote } from './store.svelte'
import { sync } from './sync.svelte'

export const TRASH_OPTIONS = [0, 7, 30, 90] as const
const KEY = 'mynote.trashDays'

const read = (): number => {
  try {
    const v = Number(localStorage.getItem(KEY))
    return (TRASH_OPTIONS as readonly number[]).includes(v) ? v : 0
  } catch {
    return 0
  }
}

export const trash = $state({ days: read() })

export function setTrashDays(days: number) {
  trash.days = (TRASH_OPTIONS as readonly number[]).includes(days) ? days : 0
  try {
    localStorage.setItem(KEY, String(trash.days))
  } catch {
    /* ігноруємо */
  }
}

/** Нотатки в кошику, старші за days днів */
export function expiredTrash(days: number, now = Date.now()): string[] {
  if (!days) return []
  const limit = now - days * 86_400_000
  return app.notes.filter((n) => n.deletedAt !== null && n.deletedAt < limit).map((n) => n.id)
}

export function cleanTrash() {
  // Із синхронізацією чекаємо на свіжі дані: нотатку могли відновити на іншому пристрої
  if (!app.ready || (sync.configured && Date.now() - sync.last > 5 * 60_000)) return
  for (const id of expiredTrash(trash.days)) purgeNote(id)
}

/** Перевіряє кошик невдовзі після запуску й далі щогодини; повертає функцію зупинки */
export function startTrashCleanup(): () => void {
  const first = setTimeout(cleanTrash, 20_000)
  const timer = setInterval(cleanTrash, 60 * 60_000)
  return () => {
    clearTimeout(first)
    clearInterval(timer)
  }
}
