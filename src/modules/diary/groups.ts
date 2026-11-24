// Групи подій календаря («Робота», «Дім»…): кожна має колір і, за бажанням, емодзі. Групи це теки в прихованому
// корені, тому синхронізуються разом з нотатками. Подія зберігає id групи, а колір бере в групи.
import { app, createCollection, deleteCollection, ensureCollection, renameCollection, setCollectionColor, setCollectionIcon } from '../../core/store.svelte'
import { DGROUPS_ID } from '../../core/types'
import { KIND_COLOR, type DiaryEvent } from './events'

import { tt, LOCALE } from '../../core/i18n'
export interface Group {
  id: string
  name: string
  color: string
  emoji?: string
}

export const groups = (): Group[] =>
  app.collections
    .filter((c) => c.parentId === DGROUPS_ID)
    .map((c) => ({ id: c.id, name: c.name, color: c.color ?? '#5E8FD6', emoji: c.icon && !c.icon.startsWith('l:') ? c.icon : undefined }))
    .sort((a, b) => a.name.localeCompare(b.name, LOCALE))

/** Кольори події: група має перевагу, далі власний колір, далі колір за типом */
export function colorOfEvent(e: DiaryEvent, list: Group[] = groups()): string {
  const g = e.group ? list.find((x) => x.id === e.group) : undefined
  return g?.color ?? e.color ?? KIND_COLOR[e.kind]
}

/** Стартові групи створюються один раз (з постійними id, тож на різних пристроях без дублів) */
export function seedGroups() {
  if (app.collections.some((c) => c.id === DGROUPS_ID)) return
  ensureCollection({ id: DGROUPS_ID, name: tt('Групи календаря'), parentId: null })
  ensureCollection({ id: 'dg:work', name: tt('Робота'), parentId: DGROUPS_ID, color: '#5E8FD6' })
  ensureCollection({ id: 'dg:home', name: tt('Дім'), parentId: DGROUPS_ID, color: '#3E9B6B' })
  ensureCollection({ id: 'dg:personal', name: tt('Особисте'), parentId: DGROUPS_ID, color: '#8F7BD6' })
}

export function addGroup(name: string, color: string): Group | null {
  const clean = name.trim()
  if (!clean) return null
  ensureCollection({ id: DGROUPS_ID, name: tt('Групи календаря'), parentId: null })
  const c = createCollection(clean, DGROUPS_ID)
  if (!c) return null
  setCollectionColor(c.id, color)
  return { id: c.id, name: c.name, color }
}

export const renameGroup = (id: string, name: string) => renameCollection(id, name)
export const recolorGroup = (id: string, color: string) => setCollectionColor(id, color)
export const setGroupEmoji = (id: string, emoji: string) => setCollectionIcon(id, emoji)
export const removeGroup = (id: string) => deleteCollection(id)
