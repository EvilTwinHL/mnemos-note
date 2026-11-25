// Налаштування профілю: ім'я, фото й налаштування (тема, шрифт, модулі…) синхронізуються разом з профілем.
// Кожен пункт має значення v і час зміни t; на сервері й між пристроями новіша зміна пункту перемагає.
// Групи пунктів можна вимикати на цьому пристрої («Що синхронізувати»): вимкнена група не надсилається й не застосовується.
import { lang, storeLang } from './i18n'
import { untrack } from 'svelte'
import { registry, setModuleEnabled } from './modules.svelte'
import { prefsKeyFor } from './profiles'
import { app, setNoteFont, setFont, setGroupSub, setPinnedTags, setProfile, setRemindUi, setSort, setTheme, setTypewriter, type SortKey, type Theme, type UiFont } from './store.svelte'

import { setTrashDays, trash } from './trash.svelte'
import { tt } from './i18n'
export type PrefGroup = 'profile' | 'appearance' | 'lists' | 'notes' | 'modules' | 'diary'

export interface PrefDef {
  key: string
  group: PrefGroup
  get: () => unknown
  set: (v: never) => void
}

export interface Pref {
  v: unknown
  t: number
}

export const PREF_GROUPS: { key: PrefGroup; label: string; hint: string }[] = [
  { key: 'profile', label: tt('Ім’я й фото профілю'), hint: tt('Як вас видно в застосунку') },
  { key: 'appearance', label: tt('Вигляд'), hint: tt('Тема й шрифт інтерфейсу') },
  { key: 'lists', label: tt('Списки'), hint: tt('Сортування, групування підтек, закріплені теги') },
  { key: 'notes', label: tt('Нотатки'), hint: tt('Режим друкарської машинки, чип нагадування, очищення кошика') },
  { key: 'modules', label: tt('Модулі'), hint: tt('Які модулі ввімкнено') },
  { key: 'diary', label: tt('Щоденник'), hint: tt('Заголовок днів, календарі, трекери й огляд тижня') },
]

const GROUPS_KEY = 'mynote.syncgroups'

function loadGroups(): Record<PrefGroup, boolean> {
  const all = Object.fromEntries(PREF_GROUPS.map((g) => [g.key, true])) as Record<PrefGroup, boolean>
  try {
    const v = JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '{}')
    for (const g of PREF_GROUPS) if (v[g.key] === false) all[g.key] = false
  } catch {
    /* ігноруємо */
  }
  return all
}

export const prefsState = $state({
  /** Які групи пунктів синхронізуються з профілем на цьому пристрої */
  groups: loadGroups(),
  /** Є зміни, які ще не надіслано на сервер */
  dirty: 0,
})

export function setSyncGroup(g: PrefGroup, on: boolean) {
  prefsState.groups[g] = on
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(prefsState.groups))
  } catch {
    /* ігноруємо */
  }
  // Увімкнену групу одразу порівнюємо з сервером
  if (on) hook?.()
}

const defs = new Map<string, PrefDef>()
let docKey = prefsKeyFor(null)
let doc: Record<string, Pref> = {}
let pushed = 0
let started = false
let applying = false
let hook: (() => void) | null = null
const last: Record<string, string> = {}
const roots: (() => void)[] = []

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))
const enabled = (d: PrefDef) => prefsState.groups[d.group] !== false

function saveDoc() {
  try {
    localStorage.setItem(docKey, JSON.stringify(doc))
    localStorage.setItem(`${docKey}.pushed`, String(pushed))
  } catch {
    /* ігноруємо */
  }
}

/** Синхронізація просить повідомити, коли з'явились зміни для надсилання */
export function onPrefsDirty(fn: () => void) {
  hook = fn
}

/** Зберігає поточне значення пункту як нову зміну (для пунктів, які самі не стежать за змінами) */
export function touchPref(key: string) {
  const d = defs.get(key)
  if (!d || !enabled(d)) return
  const v = clone(d.get())
  last[key] = JSON.stringify(v)
  doc[key] = { v, t: Date.now() }
  prefsState.dirty++
  saveDoc()
  hook?.()
}

/** Змінені з останнього надсилання пункти (лише з увімкнених груп) */
export function pendingPrefs(): Record<string, Pref> {
  const out: Record<string, Pref> = {}
  for (const [k, p] of Object.entries(doc)) {
    const d = defs.get(k)
    if (d && enabled(d) && p.t > pushed) out[k] = p
  }
  return out
}

export function markPrefsPushed(at: number) {
  pushed = at
  prefsState.dirty = 0
  saveDoc()
}

function applyValue(d: PrefDef, v: unknown) {
  applying = true
  try {
    ;(d.set as (v: unknown) => void)(v)
  } finally {
    applying = false
  }
  last[d.key] = JSON.stringify(clone(d.get()))
}

/** Застосовує пункти із сервера, якщо вони новіші за локальні */
export function applyRemotePrefs(remote: Record<string, Pref>) {
  let changed = false
  for (const [k, p] of Object.entries(remote)) {
    const local = doc[k]
    if (local && local.t >= p.t) continue
    doc[k] = p
    changed = true
    const d = defs.get(k)
    if (d && enabled(d) && JSON.stringify(clone(d.get())) !== JSON.stringify(p.v)) applyValue(d, p.v)
  }
  if (changed) saveDoc()
}

/** Початкові значення профілю (ім'я з Google), якщо на сервері їх ще немає */
export function seedPrefs(values: Record<string, unknown>) {
  const now = Date.now()
  for (const [k, v] of Object.entries(values)) if (!doc[k]) doc[k] = { v, t: now }
  saveDoc()
}

function watch(d: PrefDef) {
  last[d.key] = JSON.stringify(clone(d.get()))
  roots.push(
    $effect.root(() => {
      $effect(() => {
        const cur = JSON.stringify(clone(d.get()))
        untrack(() => {
          if (cur === last[d.key]) return
          last[d.key] = cur
          if (!applying) touchPref(d.key)
        })
      })
    }),
  )
}

/** Додає пункт (модулі додають свої). Повертає функцію, що прибирає його */
export function registerPref(def: PrefDef): () => void {
  defs.set(def.key, def)
  if (started) {
    const stored = doc[def.key]
    if (stored && enabled(def)) applyValue(def, stored.v)
    watch(def)
  }
  return () => defs.delete(def.key)
}

const MODULE_KEY = 'settings.modules'

function coreDefs(): PrefDef[] {
  return [
    { key: 'profile.name', group: 'profile', get: () => app.profile.name, set: (v: string) => setProfile({ name: v }) },
    { key: 'profile.photo', group: 'profile', get: () => app.profile.photo, set: (v: string) => setProfile({ photo: v }) },
    { key: 'settings.theme', group: 'appearance', get: () => app.theme, set: (v: Theme) => setTheme(v) },
    { key: 'settings.font', group: 'appearance', get: () => app.font, set: (v: UiFont) => setFont(v) },
    { key: 'settings.lang', group: 'appearance', get: () => lang, set: (v: string) => storeLang(v === 'en' ? 'en' : 'uk') },
    { key: 'settings.noteFont', group: 'appearance', get: () => app.noteFont, set: (v: 'ui' | 'serif') => setNoteFont(v === 'serif' ? 'serif' : 'ui') },
    { key: 'settings.sort', group: 'lists', get: () => app.sort, set: (v: SortKey) => setSort(v) },
    { key: 'settings.groupSub', group: 'lists', get: () => app.groupSub, set: (v: boolean) => setGroupSub(v) },
    { key: 'settings.pinnedTags', group: 'lists', get: () => app.pinnedTags, set: (v: string[]) => setPinnedTags(v) },
    { key: 'settings.trashDays', group: 'notes', get: () => trash.days, set: (v: number) => setTrashDays(v) },
    { key: 'settings.typewriter', group: 'notes', get: () => app.typewriter, set: (v: boolean) => setTypewriter(v) },
    { key: 'settings.remindChip', group: 'notes', get: () => app.remindChip, set: (v: boolean) => setRemindUi({ chip: v }) },
    { key: 'settings.remindCountdown', group: 'notes', get: () => app.remindCountdown, set: (v: boolean) => setRemindUi({ countdown: v }) },
    {
      key: MODULE_KEY,
      group: 'modules',
      // Лише змінні модулі (ядро завжди ввімкнене)
      get: () => Object.fromEntries(registry.list.filter((m) => !m.core).map((m) => [m.id, !!registry.enabled[m.id]])),
      set: (v: Record<string, boolean>) => {
        for (const [id, on] of Object.entries(v ?? {})) if (id in registry.enabled && registry.enabled[id] !== !!on) setModuleEnabled(id, !!on)
      },
    },
  ]
}

/** Запускає стеження за налаштуваннями активного профілю (викликати один раз після реєстрації модулів) */
export function startPrefs(profileId: string | null): () => void {
  if (started) return () => {}
  docKey = prefsKeyFor(profileId)
  try {
    doc = JSON.parse(localStorage.getItem(docKey) ?? '{}') as Record<string, Pref>
    pushed = Number(localStorage.getItem(`${docKey}.pushed`) ?? 0) || 0
  } catch {
    doc = {}
  }
  for (const d of coreDefs()) defs.set(d.key, d)
  started = true
  // Значення профілю, збережені на цьому пристрої, застосовуємо одразу: налаштування працюють і без мережі
  for (const d of defs.values()) {
    const p = doc[d.key]
    if (p && enabled(d) && JSON.stringify(clone(d.get())) !== JSON.stringify(p.v)) applyValue(d, p.v)
    watch(d)
  }
  return () => {
    for (const stop of roots.splice(0)) stop()
    started = false
  }
}
