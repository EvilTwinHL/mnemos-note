// Виділення кількох нотаток у списку: Ctrl+клік і Shift+клік на комп'ютері, «Вибрати» в меню на телефоні.
import { app, allTags, openMenu, pickCollection, purgeNote, restoreNote, setNoteCollection, trashNote, updateNote, notify } from './store.svelte'
import { confirmBox, promptBox } from './ask.svelte'

import { tt } from './i18n'

export const selection = $state({ on: false, ids: [] as string[], anchor: null as string | null })

export function clearSelection() {
  selection.on = false
  selection.ids = []
  selection.anchor = null
}

export function startSelection(id?: string) {
  selection.on = true
  selection.ids = id ? [id] : []
  selection.anchor = id ?? null
}

export function toggleSelected(id: string) {
  selection.on = true
  selection.ids = selection.ids.includes(id) ? selection.ids.filter((x) => x !== id) : [...selection.ids, id]
  selection.anchor = id
  if (!selection.ids.length) clearSelection()
}

/** Виділяє все між попередньою позначкою (чи відкритою нотаткою) та натиснутою; order: порядок на екрані */
export function selectRange(id: string, order: string[]) {
  const from = order.indexOf(selection.anchor ?? app.selectedId ?? id)
  const to = order.indexOf(id)
  if (to < 0) return
  const [a, b] = [from < 0 ? to : from, to].sort((x, y) => x - y)
  selection.on = true
  selection.ids = [...new Set([...selection.ids, ...order.slice(a, b + 1)])]
}

/** Клік по нотатці в списку; true, якщо це було виділення й відкривати нотатку не треба */
export function selectClick(e: MouseEvent, id: string): boolean {
  const row = e.currentTarget as HTMLElement
  const order = [...(row.closest('[data-notes]')?.querySelectorAll<HTMLElement>('[data-note]') ?? [])].map((el) => el.dataset.note!)
  if (e.shiftKey) selectRange(id, order)
  else if (e.ctrlKey || e.metaKey || selection.on) {
    // Перший Ctrl+клік додає й відкриту нотатку: так очікують від списку файлів
    if (!selection.on && app.selectedId && app.selectedId !== id && order.includes(app.selectedId)) selection.ids = [app.selectedId]
    toggleSelected(id)
  } else return false
  return true
}

const picked = () => app.notes.filter((n) => selection.ids.includes(n.id))

const done = (message: string) => {
  clearSelection()
  notify(message)
}

export async function moveSelected() {
  const target = await pickCollection(tt('Перемістити нотатки в…'))
  if (!target) return
  const list = picked()
  for (const n of list) setNoteCollection(n.id, target)
  done(tt('Переміщено нотаток: {n}', { n: list.length }))
}

function addTag(tag: string) {
  const clean = tag.replace(/^#+/, '').trim().replace(/\s+/g, '-')
  if (!clean) return
  const list = picked()
  for (const n of list) if (!n.tags.includes(clean)) updateNote(n.id, { tags: [...n.tags, clean] })
  done(tt('Тег «{tag}» додано до нотаток: {n}', { tag: clean, n: list.length }))
}

export function tagSelected(at: { x: number; y: number }) {
  openMenu({
    ...at,
    items: [
      {
        label: tt('Новий тег…'),
        icon: 'plus',
        run: async () => {
          const name = await promptBox(tt('Назва тегу:'), '')
          if (name) addTag(name)
        },
      },
      ...allTags()
        .slice(0, 30)
        .map((t) => ({ label: '#' + t.tag, icon: 'tag', run: () => addTag(t.tag) })),
    ],
  })
}

export function archiveSelected(archived: boolean) {
  const list = picked()
  for (const n of list) updateNote(n.id, { archived })
  done(archived ? tt('В архіві нотаток: {n}', { n: list.length }) : tt('Повернуто з архіву: {n}', { n: list.length }))
}

export function trashSelected() {
  const list = picked()
  for (const n of list) trashNote(n.id)
  done(tt('У кошику нотаток: {n}', { n: list.length }))
}

export function restoreSelected() {
  const list = picked()
  for (const n of list) restoreNote(n.id)
  done(tt('Відновлено нотаток: {n}', { n: list.length }))
}

export async function purgeSelected() {
  const list = picked()
  if (!(await confirmBox(tt('Видалити назавжди нотатки ({n})? Повернути їх не можна.', { n: list.length }), { ok: tt('Видалити'), danger: true }))) return
  for (const n of list) purgeNote(n.id)
  done(tt('Видалено нотаток: {n}', { n: list.length }))
}
