// Стан програми та всі операції ядра: нотатки, теки, пошук.
import { nowStamp } from './clock'
import { isEmptyQuery, matchesQuery, parseQuery, wikiTargets } from './search'
import { attachedTexts } from './docindex.svelte'
import { absorb, docOf, forget, seal } from './crdt'
import { emit } from './events'
import * as db from './storage'
import { hueFor } from './hues'
import { activeProfileId } from './profiles'
import { DGROUPS_ID, INBOX_ID, isLocalOnly, isSystemCollection, TAGS_ID, TEMPLATES_ID, type Collection, type Note, type View } from './types'
import { pickTwin } from './daypage'
import { mergeDay, sameDay, type DayData } from './daymerge'
import { isJointId, jointOf, mergeJoint, sameJoint } from './joint'
import { showDayTitle } from './daytitle'
import { plainChars } from './markdown'

import { tt, LOCALE } from './i18n'
export type Theme = 'auto' | 'light' | 'dark'
export type UiFont = 'inter' | 'source' | 'golos' | 'system' | 'onest'
export const UI_FONTS: { key: UiFont; label: string }[] = [
  { key: 'inter', label: 'Inter' },
  { key: 'source', label: tt('Source Sans (легкий)') },
  { key: 'golos', label: 'Golos Text' },
  { key: 'system', label: tt('Системний (Segoe UI / SF)') },
  { key: 'onest', label: tt('Onest (як раніше)') },
]
export type NoteFont = 'ui' | 'serif'
export type Pane = 'tree' | 'list' | 'editor' | 'views'
export type SortKey = 'updated' | 'created' | 'title'

/** Пункт контекстного меню (одне меню на весь застосунок) */
export interface MenuItem {
  label?: string
  icon?: string
  kbd?: string
  /** Позначка справа, наприклад «Модуль» */
  tag?: string
  danger?: boolean
  sep?: boolean
  /** Заголовок групи без дії */
  head?: boolean
  /** Режим, що вмикається й вимикається: справа показується галочка, коли ввімкнено */
  checked?: boolean
  run?: () => void | Promise<void>
  children?: MenuItem[]
  /** Рядок кольорових кружечків (hex) замість звичайного пункту */
  swatches?: string[]
  current?: string
  onSwatch?: (hex: string) => void
}

export interface MenuSpec {
  x: number
  y: number
  items: MenuItem[]
  /** align right: правий край меню на x; up: нижній край меню на y */
  align?: 'left' | 'right'
  up?: boolean
}

export interface PickerState {
  title: string
  /** id тек, які не можна обрати (наприклад, сама тека та її нащадки) */
  exclude: string[]
  allowRoot: boolean
  resolve: (value: string | null | undefined) => void
}

export const app = $state({
  ready: false,
  notes: [] as Note[],
  collections: [] as Collection[],
  view: { kind: 'all' } as View,
  includeSub: false,
  /** Шрифт тексту нотаток: як в інтерфейсі або з засічками */
  noteFont: 'ui' as NoteFont,
  /** Підтека, вибрана чіпом над списком (показуємо лише її), або null */
  subFilter: null as string | null,
  /** У списку теки з підтеками нотатки йдуть блоками за підтеками (налаштування цього пристрою) */
  groupSub: false,
  query: '',
  /** Вибрані теги-фільтри: нотатка має містити їх усі */
  tags: [] as string[],
  /** Закріплені теги для смужки під списком (налаштування цього пристрою) */
  pinnedTags: [] as string[],
  /** Відкрито список усіх тегів під смужкою */
  tagMenu: false,
  selectedId: null as string | null,
  pane: 'list' as Pane,
  theme: 'auto' as Theme,
  font: 'inter' as UiFont,
  /** Показувати в нотатці чип із часом нагадування й зворотним відліком (налаштування цього пристрою) */
  remindChip: true,
  remindCountdown: true,
  /** Профіль на цьому пристрої: ім'я та фото (стиснене до 128 px) для меню в низу бічної панелі */
  profile: { name: '', photo: '' },
  sort: 'updated' as SortKey,
  picker: null as PickerState | null,
  /** Діалог «Нова з шаблону»: у яку теку створювати (null — у корінь) */
  /** Модуль шаблонів ввімкнено: інакше службову теку «Шаблони» не показуємо */
  templatesOn: false,
  paletteOpen: false,
  modulesOpen: false,
  syncOpen: false,
  /** Режим без відволікань: видно лише текст (Esc виходить) */
  focus: false,
  /** «Друкарська машинка»: рядок із курсором тримається посередині екрана */
  typewriter: false,
  /** Нотатка, для якої відкрито історію версій */
  versionsFor: null as string | null,
  /** Нотатка, для якої відкрито «Поділитися посиланням» */
  shareFor: null as string | null,
  /** Нотатка, для якої відкрито «Нагадування» */
  remindFor: null as string | null,
  /** Нотатка, для якої відкрито «Захистити паролем» */
  lockFor: null as string | null,
  /** Відкрито «Швидку нотатку» (і текст, з яким її відкрили: з посилання чи «Поділитися») */
  /** Відкрито вікно наскрізного шифрування (увімкнення, ключ, розблокування) */
  e2eOpen: false,
  captureOpen: false,
  /** Нотатка, в яку вставляємо відсканований документ (відкрите вікно сканування) */
  scanFor: null as string | null,
  /** Нотатка, для якої йде аудіозапис */
  recordFor: null as string | null,
  captureText: '',
  /** Відкритий оглядовий вигляд: граф, календар чи дошка */
  /** Інструмент просить усю ширину (місяць і тиждень щоденника): редактор поруч ховається */
  toolWide: false,
  tool: null as string | null,
  /** Телефон: інструмент, з якого відкрито нотатку; «Назад» повертає в нього */
  backTool: null as string | null,
  /** Діалог керування тегами */
  tagsOpen: false,
  /** Відкрите вікно «Налаштування»: розділ (view, data, sync, modules, about) або null */
  settingsOpen: null as string | null,
  /** id нотатки, якій зараз підбирають теги */
  tagPicker: null as string | null,
  /** Діалог «Значок і колір теки»: id теки або null */
  iconPicker: null as string | null,
  /** Діалог теки відкрито для щойно створеної теки: назва виділена для введення */
  iconPickerNew: false,
  /** Щоденник ввімкнено: ховаємо його папку з тек і записи з «Усі нотатки» */
  hideDiary: false,
  /** Вікно вибору нотатки для посилання [[…]] */
  linkPicker: false,
  aboutOpen: false,
  /** Вікно «Гарячі клавіші» */
  keysOpen: false,
  error: '',
  notice: '',
  /** Вузький екран (телефон): одна панель за раз */
  phone: false,
  /** Темна тема діє зараз (з урахуванням режиму «авто») */
  dark: false,
  /** Широкий екран: вистачає місця на список і «Відомості» одночасно */
  wide: false,
  /** Список нотаток між деревом і редактором (ПК) */
  listOpen: true,
  /** Відкриті нотатки як вкладки (ПК) */
  tabs: [] as string[],
  /** Панель «Відомості» (ПК) або лист (телефон) */
  details: false,
  /** Режим перегляду нотатки замість редагування */
  preview: false,
  searchOpen: false,
  emojiOpen: false,
  menu: null as MenuSpec | null,
})

export function openMenu(spec: MenuSpec) {
  app.menu = spec
}

export function closeMenu() {
  app.menu = null
}

/** Відкриває меню під елементом (або над ним, якщо up) */
export function menuAt(el: Element, items: MenuItem[], opts: { align?: 'left' | 'right'; up?: boolean } = {}) {
  const r = el.getBoundingClientRect()
  openMenu({
    x: opts.align === 'right' ? r.right : r.left,
    y: opts.up ? r.top - 8 : r.bottom + 8,
    items,
    ...opts,
  })
}

/** Коротке повідомлення користувачу (зелене) */
export function notify(message: string) {
  app.notice = message
  setTimeout(() => {
    if (app.notice === message) app.notice = ''
  }, 3500)
}

function tombstone(id: string, kind: db.Tombstone['kind']) {
  // Час сервера: інакше з неточним годинником видалення не дійшло б до інших пристроїв
  db.putMany('tombstones', [{ id, kind, at: nowStamp() }]).catch(fail)
}

function fail(e: unknown) {
  console.error(e)
  app.error = e instanceof Error ? e.message : String(e)
  setTimeout(() => (app.error = ''), 6000)
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

/** Спершу теки з ручним порядком, потім решта за назвою */
const byName = (a: Collection, b: Collection) =>
  (a.order ?? Infinity) === (b.order ?? Infinity) ? a.name.localeCompare(b.name, LOCALE) : (a.order ?? Infinity) < (b.order ?? Infinity) ? -1 : 1

// ---------- Збереження ----------

const pendingNotes = new Map<string, { note: Note; timer: ReturnType<typeof setTimeout> }>()

function writeNote(note: Note) {
  pendingNotes.delete(note.id)
  seal(note) // стан CRDT записуємо разом із текстом
  db.putMany('notes', [$state.snapshot(note)]).catch(fail)
}

function persistNote(note: Note, immediate = false) {
  const prev = pendingNotes.get(note.id)
  if (prev) clearTimeout(prev.timer)
  if (immediate) return writeNote(note)
  pendingNotes.set(note.id, { note, timer: setTimeout(() => writeNote(note), 300) })
}

export function flushPending() {
  for (const { note, timer } of [...pendingNotes.values()]) {
    clearTimeout(timer)
    writeNote(note)
  }
}

function persistCollections(cols: Collection[]) {
  const now = nowStamp()
  for (const c of cols) c.updated = now
  db.putMany('collections', cols.map((c) => $state.snapshot(c))).catch(fail)
  emit('collection:changed')
}

// ---------- Запуск ----------

export async function init() {
  try {
    const [notes, cols] = await Promise.all([
      db.getAll<Note>('notes'),
      db.getAll<Collection>('collections'),
    ])
    // Міграція: старі нотатки не мали поля meta
    app.notes = notes.map((n) => ({ ...n, meta: n.meta ?? {} }))
    app.collections = cols
    purgeOldTrash()
    if (!cols.some((c) => c.id === INBOX_ID)) {
      const now = Date.now()
      const inbox: Collection = { id: INBOX_ID, name: tt('Без теки'), parentId: null, created: now, updated: now }
      app.collections.push(inbox)
      await db.putMany('collections', [inbox])
    }
    // «Вхідні» більше не окрема папка в інтерфейсі: це нотатки без теки
    const inboxCol = app.collections.find((c) => c.id === INBOX_ID)
    if (inboxCol && inboxCol.name === 'Вхідні') {
      inboxCol.name = tt('Без теки')
      persistCollections([inboxCol])
    }
    try {
      const t = localStorage.getItem('mynote.theme')
      if (t === 'light' || t === 'dark' || t === 'auto') app.theme = t
      const prof = localStorage.getItem(PROFILE_KEY)
      if (prof) {
        const p = JSON.parse(prof)
        app.profile = { name: String(p.name ?? ''), photo: String(p.photo ?? '') }
      }
      const ru = localStorage.getItem('mynote.remindUi')
      if (ru) {
        const p = JSON.parse(ru)
        app.remindChip = p.chip !== false
        app.remindCountdown = p.countdown !== false
      }
      const fnt = localStorage.getItem('mynote.font')
      if (UI_FONTS.some((x) => x.key === fnt)) app.font = fnt as UiFont
      const nf = localStorage.getItem('mynote.noteFont')
      if (nf === 'ui' || nf === 'serif') app.noteFont = nf
      app.typewriter = localStorage.getItem('mynote.typewriter') === '1'
      loadPinnedTags()
      loadGroupSub()
      const s = localStorage.getItem('mynote.sort')
      if (s === 'updated' || s === 'created' || s === 'title') app.sort = s
    } catch {
      /* сховище може бути недоступним */
    }
    applyTheme()
  } catch (e) {
    fail(e)
  }
  app.ready = true
  emit('app:ready')
}

export function toggleTypewriter() {
  app.typewriter = !app.typewriter
  try {
    localStorage.setItem('mynote.typewriter', app.typewriter ? '1' : '0')
  } catch {
    /* ігноруємо */
  }
}

export function setSort(sort: SortKey) {
  app.sort = sort
  try {
    localStorage.setItem('mynote.sort', sort)
  } catch {
    /* ігноруємо */
  }
}

export function setTheme(theme: Theme) {
  app.theme = theme
  try {
    localStorage.setItem('mynote.theme', theme)
  } catch {
    /* ігноруємо */
  }
  applyTheme()
}

/** Ім'я й фото профілю зберігаються окремо для кожного профілю на пристрої */
const PROFILE_KEY = activeProfileId() ? `mynote.profile.${activeProfileId()}` : 'mynote.profile'

export function setProfile(p: { name?: string; photo?: string }) {
  app.profile = { ...app.profile, ...p }
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(app.profile))
  } catch {
    /* фото може не вміститись у сховище */
  }
}

export function setRemindUi(p: { chip?: boolean; countdown?: boolean }) {
  if (p.chip !== undefined) app.remindChip = p.chip
  if (p.countdown !== undefined) app.remindCountdown = p.countdown
  try {
    localStorage.setItem('mynote.remindUi', JSON.stringify({ chip: app.remindChip, countdown: app.remindCountdown }))
  } catch {
    /* ігноруємо */
  }
}

export function setTypewriter(on: boolean) {
  if (app.typewriter !== on) toggleTypewriter()
}

export function setGroupSub(on: boolean) {
  if (app.groupSub !== on) toggleGroupSub()
}

export function setPinnedTags(tags: string[]) {
  app.pinnedTags = tags.filter((t) => typeof t === 'string')
  savePinned()
}

export function setFont(font: UiFont) {
  app.font = font
  try {
    localStorage.setItem('mynote.font', font)
  } catch {
    /* ігноруємо */
  }
  applyTheme()
}

export function setNoteFont(f: NoteFont) {
  app.noteFont = f
  try {
    localStorage.setItem('mynote.noteFont', f)
  } catch {
    /* ігноруємо */
  }
  applyTheme()
}

function applyTheme() {
  document.documentElement.dataset.notefont = app.noteFont
  document.documentElement.dataset.theme = app.theme
  document.documentElement.dataset.font = app.font
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  app.dark = app.theme === 'dark' || (app.theme === 'auto' && mq.matches)
  // Колір панелей браузера (і поля за адресним рядком Safari) такий самий, як фон застосунку
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  if (!bg) return
  document.documentElement.style.backgroundColor = bg
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
}

// Тема «авто» стежить за системною
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())
}

const TRASH_DAYS = 30
export const trashDays = TRASH_DAYS

/** Корзина очищується сама: нотатки старші за 30 днів видаляються назавжди */
function purgeOldTrash() {
  const limit = Date.now() - TRASH_DAYS * 86400000
  const old = app.notes.filter((n) => n.deletedAt !== null && n.deletedAt < limit).map((n) => n.id)
  if (!old.length) return
  app.notes = app.notes.filter((n) => !old.includes(n.id))
  db.removeMany('notes', old).catch(fail)
  for (const id of old) tombstone(id, 'note')
}

/** Повторна спроба збереження всього в локальне сховище (кнопка «Повторити» у повідомленні про помилку) */
export function retrySave() {
  app.error = ''
  db.putMany('notes', app.notes.map((n) => $state.snapshot(n)))
    .then(() => db.putMany('collections', app.collections.map((c) => $state.snapshot(c))))
    .then(() => notify(tt('Збережено')))
    .catch(fail)
}

// ---------- Теки ----------

export function childrenOf(parentId: string | null): Collection[] {
  // Службові «Теги» не показуємо; папка «Щоденник» ховається, коли ввімкнено модуль щоденника
  return app.collections.filter((c) => c.parentId === parentId && !isJointId(c.id) && !(parentId === null && (c.id === TAGS_ID || c.id === DGROUPS_ID || (c.id === TEMPLATES_ID && !app.templatesOn) || (app.hideDiary && c.name === DIARY_NAME)))).sort(byName)
}

/** Службова назва теки щоденника: однакова в усіх мовах, за нею тека впізнається (видимий напис перекладається окремо) */
export const DIARY_NAME = 'Щоденник'

/** Тека записів щоденника (id), якщо щоденник ввімкнено: її нотатки не потрапляють в «Усі нотатки» */
function diaryIds(): Set<string> {
  if (!app.hideDiary) return new Set()
  // Тек може тимчасово бути дві (створені різними пристроями), доки модуль їх не зіллє
  return new Set(app.collections.filter((c) => c.parentId === null && c.name === DIARY_NAME).flatMap((c) => descendantIds(c.id)))
}

/** Тека та всі її нащадки (id) */
export function descendantIds(id: string): string[] {
  const result = [id]
  for (let i = 0; i < result.length; i++) {
    for (const c of app.collections) if (c.parentId === result[i]) result.push(c.id)
  }
  return result
}

/** Шлях від кореня до теки */
export function collectionPath(id: string): Collection[] {
  const path: Collection[] = []
  let cur = app.collections.find((c) => c.id === id)
  const seen = new Set<string>()
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    path.unshift(cur)
    const parent: string | null = cur.parentId
    cur = parent ? app.collections.find((c) => c.id === parent) : undefined
  }
  return path
}

export function collectionPathLabel(id: string): string {
  return collectionPath(id).map((c) => c.name).join(' › ') || tt('Без теки')
}

/** Дерево, розгорнуте у плоский список (для вибору теки) */
export function flatTree(): { col: Collection; depth: number }[] {
  const out: { col: Collection; depth: number }[] = []
  const walk = (parent: string | null, depth: number) => {
    for (const col of childrenOf(parent)) {
      out.push({ col, depth })
      walk(col.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

export function createCollection(name: string, parentId: string | null): Collection | null {
  const clean = name.trim()
  if (!clean) return null
  const now = Date.now()
  const col: Collection = { id: newId(), name: clean, parentId, created: now, updated: now }
  app.collections.push(col)
  persistCollections([col])
  return col
}

/** Нова тека: створюється з типовою назвою й одразу відкривається вікно «Редагувати теку» (назва, колір, значок, емодзі) */
export function startNewCollection(parentId: string | null): Collection | null {
  const col = createCollection(tt('Нова тека'), parentId)
  if (col) {
    app.iconPickerNew = true
    app.iconPicker = col.id
  }
  return col
}

/** Створює теку зі сталим id (службові й вбудовані шаблони), якщо її ще немає */
export function ensureCollection(c: { id: string; name: string; parentId: string | null; color?: string }): Collection {
  const existing = app.collections.find((x) => x.id === c.id)
  if (existing) return existing
  const now = nowStamp()
  const col: Collection = { ...c, created: now, updated: now }
  app.collections.push(col)
  persistCollections([col])
  return app.collections[app.collections.length - 1]
}

/** Нотатки зі службової теки «Шаблони» не мають потрапляти в «Усі нотатки», пошук і теги */
function templateIdSet(): Set<string> {
  return app.collections.some((c) => c.id === TEMPLATES_ID) ? new Set(descendantIds(TEMPLATES_ID)) : new Set()
}

/** Розумна папка: збережений пошук, який сам збирає нотатки (#тег, тека:…, є:чекліст, змінено:7д…) */
export function createSmartCollection(name: string, query: string): Collection | null {
  const clean = name.trim()
  if (!clean || !query.trim()) return null
  const now = nowStamp()
  const col: Collection = { id: newId(), name: clean, parentId: null, created: now, updated: now, smart: query.trim() }
  app.collections.push(col)
  persistCollections([col])
  return col
}

export function setSmartQuery(id: string, query: string) {
  const col = app.collections.find((c) => c.id === id)
  if (!col || col.smart === undefined || !query.trim()) return
  col.smart = query.trim()
  persistCollections([col])
}

/** Нотатки, що посилаються на цю через [[Назва]] */
export function backlinksOf(noteId: string): Note[] {
  const me = app.notes.find((n) => n.id === noteId)
  const title = me?.title.trim().toLowerCase()
  if (!me || !title) return []
  return app.notes.filter((n) => n.id !== noteId && n.deletedAt === null && wikiTargets(n.text).includes(title))
}

export function renameCollection(id: string, name: string) {
  const col = app.collections.find((c) => c.id === id)
  const clean = name.trim()
  if (!col || !clean || isSystemCollection(id)) return
  col.name = clean
  persistCollections([col])
}

export function setCollectionColor(id: string, color: string) {
  const col = app.collections.find((c) => c.id === id)
  if (!col) return
  col.color = color
  persistCollections([col])
}

export function setCollectionIcon(id: string, icon: string) {
  const col = app.collections.find((c) => c.id === id)
  if (!col) return
  if (icon) col.icon = icon
  else delete col.icon
  persistCollections([col])
}

/**
 * Перетягування теки: перед/після іншої (той самий батько, що в неї) або всередину неї.
 * Усім сусідам проставляється порядок, тож розташування однакове на всіх пристроях.
 */
export function placeCollection(id: string, targetId: string, pos: 'before' | 'after' | 'into'): boolean {
  const col = app.collections.find((c) => c.id === id)
  const target = app.collections.find((c) => c.id === targetId)
  if (!col || !target || id === targetId || isSystemCollection(id)) return false
  if (pos === 'into' && (target.smart !== undefined || target.id === TAGS_ID || target.id === DGROUPS_ID || target.id === INBOX_ID)) return false
  const parent = pos === 'into' ? target.id : target.parentId
  if (parent && descendantIds(id).includes(parent)) return false
  const sibs = childrenOf(parent).filter((c) => c.id !== id)
  let at = sibs.length
  if (pos !== 'into') {
    const i = sibs.findIndex((c) => c.id === targetId)
    at = i < 0 ? sibs.length : pos === 'before' ? i : i + 1
  }
  sibs.splice(at, 0, col)
  const changed: Collection[] = []
  sibs.forEach((c, i) => {
    if (c.order !== i || c === col) {
      c.order = i
      changed.push(c)
    }
  })
  col.parentId = parent
  if (!changed.includes(col)) changed.push(col)
  persistCollections(changed)
  return true
}

/** Повертає false, якщо переміщення неможливе (цикл або «Вхідні») */
export function moveCollection(id: string, newParent: string | null): boolean {
  const col = app.collections.find((c) => c.id === id)
  if (!col || isSystemCollection(id)) return false
  if (newParent && descendantIds(id).includes(newParent)) return false
  col.parentId = newParent
  persistCollections([col])
  return true
}

/** Вміст видаленої теки піднімається на рівень вище */
export function deleteCollection(id: string) {
  const col = app.collections.find((c) => c.id === id)
  if (!col || isSystemCollection(id)) return
  const target = col.parentId
  for (const n of app.notes) {
    if (n.collectionId === id) {
      n.collectionId = target ?? INBOX_ID
      n.updated = nowStamp() // щоб зміна дійшла до інших пристроїв
      persistNote(n, true)
    }
  }
  const moved = app.collections.filter((c) => c.parentId === id)
  for (const c of moved) c.parentId = target
  persistCollections(moved)
  app.collections = app.collections.filter((c) => c.id !== id)
  db.removeMany('collections', [id]).catch(fail)
  tombstone(id, 'collection')
  const v = app.view
  if (v.kind === 'collection' && v.id === id) setView({ kind: 'collection', id: target ?? INBOX_ID })
}

/** Видаляє теку разом з умістом: підтеки зникають, нотатки йдуть у кошик (звідти їх можна відновити) */
export function deleteCollectionDeep(id: string) {
  const col = app.collections.find((c) => c.id === id)
  if (!col || isSystemCollection(id)) return
  const target = col.parentId
  const ids = descendantIds(id)
  const inside = new Set(ids)
  for (const n of [...app.notes]) {
    if (!inside.has(n.collectionId)) continue
    // Тека зникає, тож після відновлення нотатка з'явиться рівнем вище
    n.collectionId = target ?? INBOX_ID
    if (n.deletedAt === null) trashNote(n.id)
    else {
      n.updated = nowStamp()
      persistNote(n, true)
    }
  }
  app.collections = app.collections.filter((c) => !inside.has(c.id))
  db.removeMany('collections', ids).catch(fail)
  for (const c of ids) tombstone(c, 'collection')
  const v = app.view
  if (v.kind === 'collection' && inside.has(v.id)) setView({ kind: 'collection', id: target ?? INBOX_ID })
}

export function countNotesIn(id: string): number {
  const smart = app.collections.find((c) => c.id === id)?.smart
  if (smart !== undefined) return searchNotes(smart).length
  const ids = new Set(descendantIds(id))
  return app.notes.filter((n) => n.deletedAt === null && ids.has(n.collectionId)).length
}

// ---------- Нотатки ----------

export function currentCollectionId(): string {
  return app.view.kind === 'collection' ? app.view.id : INBOX_ID
}

export function createNote(init: Partial<Note> = {}): Note {
  const now = nowStamp()
  app.notes.unshift({
    id: newId(),
    title: '',
    text: '',
    created: now,
    updated: now,
    source: '',
    tags: [],
    collectionId: currentCollectionId(),
    lang: '',
    pinned: false,
    archived: false,
    deletedAt: null,
    meta: {},
    ...init,
  })
  const note = app.notes[0]
  persistNote(note, true)
  emit('note:created', note)
  return note
}

export function updateNote(id: string, patch: Partial<Note>) {
  const note = app.notes.find((n) => n.id === id)
  if (!note) return
  // Документ CRDT створюємо з тексту ДО правки, щоб основа була однакова на всіх пристроях
  if (patch.text !== undefined) docOf(note)
  Object.assign(note, patch, { updated: nowStamp() })
  persistNote(note)
  emit('note:updated', note)
}

/** Створює копію нотатки (з тим самим вмістом, тегами й текою) */
export function duplicateNote(id: string): Note | null {
  const n = app.notes.find((x) => x.id === id)
  if (!n) return null
  return createNote({
    title: n.title ? tt('{title} (копія)', { title: n.title }) : '',
    text: n.text,
    source: n.source,
    tags: [...n.tags],
    collectionId: n.collectionId,
    lang: n.lang,
    meta: structuredClone($state.snapshot(n.meta)),
  })
}

/** Дані модуля, прив'язані до нотатки */
export function getMeta<T = unknown>(noteId: string, moduleId: string): T | undefined {
  return app.notes.find((n) => n.id === noteId)?.meta[moduleId] as T | undefined
}

export function setMeta(noteId: string, moduleId: string, value: unknown) {
  const note = app.notes.find((n) => n.id === noteId)
  if (!note) return
  note.meta[moduleId] = value
  note.updated = nowStamp()
  persistNote(note)
}

/** Пошук нотатки за назвою (для посилань [[Назва]]) */
export function findNoteByTitle(title: string): Note | undefined {
  const t = title.trim().toLowerCase()
  return app.notes.find((n) => n.deletedAt === null && (rawTitle(n).toLowerCase() === t || noteTitle(n).toLowerCase() === t))
}

export function setNoteCollection(id: string, collectionId: string) {
  const note = app.notes.find((n) => n.id === id)
  if (!note) return
  note.collectionId = collectionId
  note.updated = nowStamp()
  persistNote(note, true)
}

export function trashNote(id: string) {
  const note = app.notes.find((n) => n.id === id)
  if (!note) return
  note.deletedAt = Date.now()
  note.updated = nowStamp()
  persistNote(note, true)
  emit('note:trashed', note)
  closeTab(id)
  if (app.selectedId === id) closeNote()
}

export function restoreNote(id: string) {
  const note = app.notes.find((n) => n.id === id)
  if (!note) return
  note.deletedAt = null
  note.updated = nowStamp()
  if (!app.collections.some((c) => c.id === note.collectionId)) note.collectionId = INBOX_ID
  persistNote(note, true)
  emit('note:restored', note)
  if (app.selectedId === id) closeNote()
}

export function purgeNote(id: string) {
  const pending = pendingNotes.get(id)
  if (pending) clearTimeout(pending.timer)
  pendingNotes.delete(id)
  app.notes = app.notes.filter((n) => n.id !== id)
  db.removeMany('notes', [id]).catch(fail)
  tombstone(id, 'note')
  emit('note:deleted', { id })
  closeTab(id)
  if (app.selectedId === id) closeNote()
}

export function emptyTrash() {
  const ids = app.notes.filter((n) => n.deletedAt !== null).map((n) => n.id)
  for (const id of ids) purgeNote(id)
}

export function openNote(id: string) {
  app.backTool = app.phone && app.tool ? app.tool : null
  app.tool = null
  app.selectedId = id
  app.pane = 'editor'
  app.preview = false
  if (!app.tabs.includes(id)) app.tabs.push(id)
  const note = app.notes.find((n) => n.id === id)
  if (note) emit('note:opened', note)
}

/** Показує нотатку в редакторі, не виходячи з відкритого інструмента (щоденник, дошка) */
export function peekNote(id: string) {
  if (app.phone) return openNote(id)
  app.selectedId = id
  app.preview = false
  const note = app.notes.find((n) => n.id === id)
  if (note) emit('note:opened', note)
}

// ---------- Теги: визначення, кольори ----------
// Тег існує, коли його додано до нотатки, але його можна й створити наперед та пофарбувати. Для цього кожному
// «визначеному» тегу відповідає прихована тека tag:назва у службовій теки «Теги»: вона синхронізується як звичайна.

const normTag = (s: string) => s.trim().replace(/^#/, '').replace(/[,\s]+/g, '-').replace(/^\/+|\/+$/g, '')

/** Визначені теги: назва → тека (колір у color) */
export function tagDefs(): Map<string, Collection> {
  const map = new Map<string, Collection>()
  for (const c of app.collections) if (c.parentId === TAGS_ID) map.set(c.name, c)
  return map
}

function ensureTagDef(tag: string): Collection {
  ensureCollection({ id: TAGS_ID, name: tt('Теги'), parentId: null })
  return ensureCollection({ id: 'tag:' + tag, name: tag, parentId: TAGS_ID })
}

/** Створює тег без нотаток. Повертає його назву або null, якщо назва порожня */
export function createTag(name: string): string | null {
  const tag = normTag(name)
  if (!tag) return null
  ensureTagDef(tag)
  return tag
}

/** Колір тегу (hex); вкладений тег успадковує колір батьківського. Порожньо: кольору немає */
export function tagColor(tag: string): string {
  const defs = tagDefs()
  for (let t = tag; t; t = t.includes('/') ? t.slice(0, t.lastIndexOf('/')) : '') {
    const c = defs.get(t)?.color
    if (c) return c
  }
  return ''
}

/** Колір тегу для показу в поточній темі; порожньо, якщо кольору немає */
export function tagHue(tag: string): string {
  const c = tagColor(tag)
  return c ? hueFor(c, app.dark) : ''
}

export function setTagColor(tag: string, color: string) {
  const def = ensureTagDef(tag)
  setCollectionColor(def.id, color)
}

/** Перейменовує тег (і вкладені #тег/…) у всіх нотатках і визначеннях; якщо новий тег уже є, теги зливаються */
export function renameTag(from: string, to: string): number {
  const next = normTag(to)
  if (!next || next === from) return 0
  const map = (t: string) => (t === from ? next : t.startsWith(from + '/') ? next + t.slice(from.length) : t)
  let changed = 0
  for (const n of app.notes) {
    if (!n.tags.some((t) => t === from || t.startsWith(from + '/'))) continue
    updateNote(n.id, { tags: [...new Set(n.tags.map(map))] })
    changed++
  }
  for (const [name, def] of tagDefs()) {
    if (name !== from && !name.startsWith(from + '/')) continue
    const color = def.color
    deleteCollection(def.id)
    const fresh = ensureTagDef(map(name))
    if (color && !fresh.color) setCollectionColor(fresh.id, color)
  }
  app.tags = app.tags.map((t) => map(t))
  app.pinnedTags = [...new Set(app.pinnedTags.map(map))]
  savePinned()
  return changed
}

/** Прибирає тег (і вкладені) з усіх нотаток і з визначень */
export function deleteTag(tag: string): number {
  let changed = 0
  for (const n of app.notes) {
    if (!n.tags.some((t) => t === tag || t.startsWith(tag + '/'))) continue
    updateNote(n.id, { tags: n.tags.filter((t) => t !== tag && !t.startsWith(tag + '/')) })
    changed++
  }
  for (const [name, def] of tagDefs()) if (name === tag || name.startsWith(tag + '/')) deleteCollection(def.id)
  app.tags = app.tags.filter((t) => t !== tag && !t.startsWith(tag + '/'))
  app.pinnedTags = app.pinnedTags.filter((t) => t !== tag && !t.startsWith(tag + '/'))
  savePinned()
  return changed
}

/** Додає або прибирає тег у нотатки */
export function toggleNoteTag(noteId: string, tag: string) {
  const n = app.notes.find((x) => x.id === noteId)
  const clean = normTag(tag)
  if (!n || !clean) return
  updateNote(noteId, { tags: n.tags.includes(clean) ? n.tags.filter((t) => t !== clean) : [...n.tags, clean] })
}
/** Закриває нотатку (телефон: повернення до списку) */
export function closeNote() {
  app.selectedId = null
  app.pane = 'list'
  app.details = false
  if (app.backTool) {
    app.tool = app.backTool
    app.backTool = null
  }
}

/** Закриває вкладку; активною стає сусідня */
export function closeTab(id: string) {
  const i = app.tabs.indexOf(id)
  if (i < 0) return
  app.tabs.splice(i, 1)
  if (app.selectedId === id) {
    const next = app.tabs[i] ?? app.tabs[i - 1]
    if (next) openNote(next)
    else closeNote()
  }
}

/** Назва для показу: у сторінок щоденника дата виглядає як «25.11.2026, середа» */
export function noteTitle(n: Note): string {
  const t = rawTitle(n)
  return n.meta?.diary ? showDayTitle(t) : t
}

/** Назва, як вона збережена: за нею сортуємо, шукаємо посилання й називаємо файли */
export function rawTitle(n: Note): string {
  if (n.title.trim()) return n.title.trim()
  const first = n.text.split('\n').find((l) => l.trim())
  return (first && plainChars(first.replace(/^#+\s*/, '')).trim().slice(0, 100)) || tt('Без назви')
}

// ---------- Перегляд, фільтри, пошук ----------

export function setView(view: View) {
  app.tool = null
  app.view = view
  app.subFilter = null
  app.tags = []
  app.query = ''
  app.pane = 'list'
}

export function showTag(tag: string) {
  app.tool = null
  app.view = { kind: 'all' }
  app.query = ''
  app.tags = [tag]
  app.pane = 'list'
}

/** Додає тег до фільтра або прибирає його з фільтра (нотатка має містити всі вибрані теги) */
export function toggleTagFilter(tag: string) {
  app.tags = app.tags.includes(tag) ? app.tags.filter((t) => t !== tag) : [...app.tags, tag]
  if (app.tags.length && app.view.kind !== 'all' && app.view.kind !== 'collection') app.view = { kind: 'all' }
}

export const clearTagFilter = () => {
  app.tags = []
}

const PINNED_KEY = 'mynote.pinnedTags'

function savePinned() {
  try {
    localStorage.setItem(PINNED_KEY, JSON.stringify(app.pinnedTags))
  } catch {
    /* сховище може бути недоступним */
  }
}

export function loadPinnedTags() {
  try {
    const v = JSON.parse(localStorage.getItem(PINNED_KEY) ?? '[]')
    if (Array.isArray(v)) app.pinnedTags = v.filter((t): t is string => typeof t === 'string')
  } catch {
    /* ігноруємо */
  }
}

export function togglePinTag(tag: string) {
  app.pinnedTags = app.pinnedTags.includes(tag) ? app.pinnedTags.filter((t) => t !== tag) : [...app.pinnedTags, tag]
  savePinned()
}

/**
 * Підпис папки для рядка в списку: у теки з підтеками показує, у якій підтеки лежить нотатка
 * (відносно відкритої теки); в «Усі нотатки», закріплених і пошуку показує повний шлях.
 * Нотатки без теки та лежачі прямо у відкритій теки без підпису.
 */
export function folderLabel(n: Note, baseId?: string): { text: string; color?: string } | null {
  const path = collectionPath(n.collectionId)
  // Належність до теки видно в кожної нотатки; без теки це «Без теки»
  if (!path.length || n.collectionId === INBOX_ID) return { text: tt('Без теки') }
  const v = app.view
  const base = baseId ?? (v.kind === 'collection' ? v.id : '')
  if (base) {
    const i = path.findIndex((c) => c.id === base)
    if (i >= 0) {
      const rel = path.slice(i + 1)
      // Нотатка лежить прямо у відкритій теці: показуємо її назву
      return rel.length ? { text: rel.map((c) => c.name).join(' › '), color: rel[rel.length - 1].color } : { text: path[i].name, color: path[i].color }
    }
  }
  return { text: path.map((c) => c.name).join(' › '), color: path[path.length - 1].color }
}
/** Підтеки відкритої теки для чіпів і груп: назва, колір, скільки в них нотаток (з вкладеними) */
export function subfolders(): { id: string; name: string; color?: string; count: number }[] {
  const v = app.view
  if (v.kind !== 'collection') return []
  const cur = app.collections.find((c) => c.id === v.id)
  if (!cur || cur.smart !== undefined) return []
  return childrenOf(v.id)
    .filter((c) => c.smart === undefined)
    .map((c) => ({ id: c.id, name: c.name, color: c.color, count: countNotesIn(c.id) }))
}

const GROUP_KEY = 'mynote.groupSub'

export function loadGroupSub() {
  try {
    app.groupSub = localStorage.getItem(GROUP_KEY) === '1'
  } catch {
    /* ігноруємо */
  }
}

export function toggleGroupSub() {
  app.groupSub = !app.groupSub
  try {
    localStorage.setItem(GROUP_KEY, app.groupSub ? '1' : '0')
  } catch {
    /* ігноруємо */
  }
}

export function viewCrumbs(): string[] {
  const v = app.view
  if (v.kind === 'collection') return collectionPath(v.id).map((c) => c.name)
  return [{ all: tt('Усі нотатки'), fav: tt('Улюблені'), archive: tt('Архів'), trash: tt('Кошик') }[v.kind]]
}

/** Назви тек від кореня до теки, у нижньому регістрі (для фільтра тека:…) */
function pathNamesOf(): (collectionId: string) => string[] {
  const cache = new Map<string, string[]>()
  return (id) => {
    let v = cache.get(id)
    if (!v) {
      v = collectionPath(id).map((c) => c.name.toLowerCase())
      cache.set(id, v)
    }
    return v
  }
}

/** Живі нотатки (не в корзині, не в архіві, не шаблони), що підходять під запит із фільтрами */
export function searchNotes(query: string): Note[] {
  const pq = parseQuery(query)
  const tpl = templateIdSet()
  const pathNames = pathNamesOf()
  return app.notes.filter((n) => n.deletedAt === null && !n.archived && !isJointId(n.id) && !tpl.has(n.collectionId) && matchesQuery(n, pq, pathNames, attachedTexts))
}

/** Слова запиту, які треба підсвічувати в списку */
export const queryTerms = (): string[] => parseQuery(app.query).terms

export function visibleNotes(): Note[] {
  const v = app.view
  const smart = v.kind === 'collection' ? app.collections.find((c) => c.id === v.id)?.smart : undefined
  const pq = parseQuery(app.query)
  for (const t of app.tags) pq.tags.push(t.toLowerCase())
  if (smart !== undefined) {
    // Розумна папка: її власний запит діє разом із пошуком у списку
    const sp = parseQuery(smart)
    pq.terms.push(...sp.terms)
    pq.tags.push(...sp.tags)
    pq.collections.push(...sp.collections)
    pq.has.push(...sp.has)
    pq.modifiedSince = Math.max(pq.modifiedSince ?? 0, sp.modifiedSince ?? 0) || undefined
    pq.createdSince = Math.max(pq.createdSince ?? 0, sp.createdSince ?? 0) || undefined
  }
  const pathNames = pathNamesOf()
  const filtered = !isEmptyQuery(pq)
  const root = v.kind === 'collection' && app.subFilter && descendantIds(v.id).includes(app.subFilter) ? app.subFilter : v.kind === 'collection' ? v.id : ''
  const ids = v.kind === 'collection' && smart === undefined ? new Set(app.includeSub ? descendantIds(root) : [root]) : null
  const tpl = v.kind === 'collection' && smart === undefined ? null : templateIdSet()
  const diary = v.kind === 'all' && !filtered ? diaryIds() : null
  const cmp =
    app.sort === 'title'
      ? (a: Note, b: Note) => rawTitle(a).localeCompare(rawTitle(b), LOCALE)
      : app.sort === 'created'
        ? (a: Note, b: Note) => b.created - a.created
        : (a: Note, b: Note) => b.updated - a.updated
  return app.notes
    .filter((n) => {
      if (v.kind === 'trash') {
        if (n.deletedAt === null) return false
      } else if (n.deletedAt !== null) return false
      if (v.kind === 'archive') {
        if (!n.archived) return false
      } else if (v.kind !== 'trash' && n.archived) return false
      if (v.kind === 'fav' && !n.fav) return false
      if (ids && !ids.has(n.collectionId)) return false
      if (isJointId(n.id) || tpl?.has(n.collectionId)) return false
      if (diary?.has(n.collectionId)) return false
      if (filtered && !matchesQuery(n, pq, pathNames, attachedTexts)) return false
      return true
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || cmp(a, b))
}

export function allTags(): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  const tpl = templateIdSet()
  for (const n of app.notes) {
    if (n.deletedAt !== null || isJointId(n.id) || tpl.has(n.collectionId)) continue
    for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  for (const t of tagDefs().keys()) if (!counts.has(t)) counts.set(t, 0)
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => a.tag.localeCompare(b.tag, LOCALE))
}

export function viewCount(kind: 'all' | 'fav' | 'archive' | 'trash'): number {
  const tpl = templateIdSet()
  const diary = kind === 'all' ? diaryIds() : new Set<string>()
  return app.notes.filter((n) => {
    if (isJointId(n.id) || tpl.has(n.collectionId) || diary.has(n.collectionId)) return false
    if (kind === 'trash') return n.deletedAt !== null
    if (n.deletedAt !== null) return false
    if (kind === 'archive') return n.archived
    if (n.archived) return false
    return kind === 'fav' ? !!n.fav : true
  }).length
}

// ---------- Вибір теки (діалог) ----------

export function pickCollection(
  title: string,
  opts: { exclude?: string; allowRoot?: boolean } = {},
): Promise<string | null | undefined> {
  return new Promise((resolve) => {
    app.picker = {
      title,
      exclude: opts.exclude ? descendantIds(opts.exclude) : [],
      allowRoot: !!opts.allowRoot,
      resolve,
    }
  })
}

export function closePicker(result: string | null | undefined) {
  const p = app.picker
  app.picker = null
  p?.resolve(result)
}

// ---------- Злиття змін із сервера синхронізації ----------

export interface RemoteChanges {
  notes: Note[]
  collections: Collection[]
  tombstones: { id: string; kind: 'note' | 'collection' | 'file'; at: number }[]
}

const stampOf = (c: Collection) => c.updated ?? c.created

/** Повністю замінює вміст об'єкта (прибирає й ключі, яких уже немає у новій версії) */
function replaceInPlace<T extends object>(target: T, source: T) {
  const t = target as Record<string, unknown>
  for (const k of Object.keys(t)) if (!(k in source)) delete t[k]
  Object.assign(target, source)
}

/**
 * Зливає зміни з сервера в локальні дані: новіша версія (за updated) перемагає,
 * видалення поширюється, нотатки без теки повертаються у «Вхідні».
 * Повертає кількість змінених нотаток і тек.
 */
export async function mergeRemote(remote: RemoteChanges, localTombstones: Map<string, number>, pushedBefore = 0): Promise<number> {
  const notesById = new Map(app.notes.map((n) => [n.id, n]))
  const colsById = new Map(app.collections.map((c) => [c.id, c]))
  const putNotes: Note[] = []
  const putCols: Collection[] = []

  for (const c of remote.collections) {
    const t = localTombstones.get(c.id)
    if (t !== undefined && t >= stampOf(c)) continue
    const local = colsById.get(c.id)
    if (!local) {
      app.collections.push(c)
      putCols.push(c)
    } else if (stampOf(c) > stampOf(local)) {
      replaceInPlace(local, c)
      putCols.push(local)
    }
  }

  const conflicts: Note[] = []
  for (const r of remote.notes) {
    r.meta ??= {}
    const t = localTombstones.get(r.id)
    if (t !== undefined && t >= r.updated) continue
    const local = notesById.get(r.id)
    if (local && isLocalOnly(local)) continue // нотатка лише на цьому пристрої: сервер її не змінює
    const twin = local && pickTwin(local, r)
    // Сторінка дня: події, звички та прикріплене з обох версій (читаємо до того, як одна замінить іншу)
    const mine = local && !twin ? ($state.snapshot(local.meta?.diary) as DayData | undefined) : undefined
    const theirs = r.meta?.diary as DayData | undefined
    const day = mine && theirs ? mergeDay(r.updated > local!.updated ? theirs : mine, r.updated > local!.updated ? mine : theirs) : undefined
    // Спільний простір: записи з обох версій
    const ours = local ? jointOf($state.snapshot(local.meta)) : undefined
    const remoteJoint = jointOf(r.meta)
    const joint = ours && remoteJoint ? mergeJoint(ours, remoteJoint) : undefined
    if (!local) {
      app.notes.push(r)
      putNotes.push(r)
    } else if (twin) {
      // Двійник сторінки дня (див. daypage.ts): справжню лишаємо й надсилаємо знову, чужою порожньою не перекриваємо
      if (twin === local) local.updated = Math.max(nowStamp(), r.updated + 1)
      else {
        forget(local.id)
        replaceInPlace(local, r)
      }
      putNotes.push(local)
    } else if (r.ystate) {
      // Текст зливається: правки з обох боків зберігаються. Решта полів (назва, теги…) за «новішим»
      const before = local.text
      const newer = r.updated > local.updated
      if (newer) {
        const keepText = local.text
        const keepState = local.ystate
        replaceInPlace(local, r)
        local.text = keepText
        local.ystate = keepState
      }
      const merged = absorb(local, r.ystate)
      if (merged !== r.text) {
        // На цьому пристрої є правки, яких на сервері ще немає: надішлемо їх наступною синхронізацією
        local.updated = Math.max(nowStamp(), r.updated + 1)
      }
      if (newer || merged !== before) putNotes.push(local)
    } else if (r.updated > local.updated) {
      // Нотатку записав старий застосунок без злиття. Власні ненадіслані правки не губимо: лишаємо їх копією
      if (local.updated > pushedBefore - 1000 && local.text !== r.text && local.text.trim()) {
        conflicts.push($state.snapshot(local) as Note)
      }
      forget(local.id)
      replaceInPlace(local, r)
      putNotes.push(local)
    }
    if (local && day && !sameDay(day, local.meta.diary as DayData | undefined)) {
      local.meta = { ...local.meta, diary: day }
      if (!putNotes.includes(local)) putNotes.push(local)
    }
    // Тут є те, чого ще немає на сервері: надішлемо наступною синхронізацією
    if (local && day && !sameDay(day, theirs)) local.updated = Math.max(local.updated, nowStamp(), r.updated + 1)
    if (local && joint) {
      if (!sameJoint(joint, jointOf(local.meta))) {
        local.meta = { ...local.meta, joint }
        if (!putNotes.includes(local)) putNotes.push(local)
      }
      if (!sameJoint(joint, remoteJoint)) local.updated = Math.max(local.updated, nowStamp(), r.updated + 1)
    }
  }
  for (const c of conflicts) {
    const copy = createNote({
      title: (c.title || tt('Без назви')) + tt(' (конфлікт)'),
      text: c.text,
      collectionId: c.collectionId,
      tags: [...c.tags],
    })
    putNotes.push(copy)
  }

  // Видалення з інших пристроїв
  const goneNotes: string[] = []
  const goneCols: string[] = []
  for (const t of remote.tombstones) {
    if (t.kind === 'note') {
      const n = notesById.get(t.id)
      if (n && !isLocalOnly(n) && n.updated <= t.at) goneNotes.push(t.id)
    } else if (t.kind === 'collection' && !isSystemCollection(t.id)) {
      const c = colsById.get(t.id)
      if (c && stampOf(c) <= t.at) goneCols.push(t.id)
    }
  }
  if (goneNotes.length) {
    for (const id of goneNotes) {
      const pending = pendingNotes.get(id)
      if (pending) clearTimeout(pending.timer)
      pendingNotes.delete(id)
    }
    app.notes = app.notes.filter((n) => !goneNotes.includes(n.id))
  }
  if (goneCols.length) app.collections = app.collections.filter((c) => !goneCols.includes(c.id))

  // Порядок: нотатки без теки, теки без батька
  const fixNotes: Note[] = []
  const fixCols: Collection[] = []
  for (const n of app.notes) {
    if (!app.collections.some((c) => c.id === n.collectionId)) {
      n.collectionId = INBOX_ID
      fixNotes.push(n)
    }
  }
  for (const c of app.collections) {
    if (c.parentId && c.parentId !== TAGS_ID && c.parentId !== DGROUPS_ID && !app.collections.some((x) => x.id === c.parentId)) {
      c.parentId = null
      fixCols.push(c)
    }
  }

  const snap = <T>(list: T[]) => list.map((x) => $state.snapshot(x) as object)
  await db.putMany('notes', snap([...putNotes, ...fixNotes]))
  await db.putMany('collections', snap([...putCols, ...fixCols]))
  await db.removeMany('notes', goneNotes)
  await db.removeMany('collections', goneCols)
  await db.putMany('tombstones', remote.tombstones)

  // Інтерфейс: відкриті вкладки та вибрана тека не мають вказувати на видалене
  app.tabs = app.tabs.filter((id) => app.notes.some((n) => n.id === id))
  if (app.selectedId && !app.notes.some((n) => n.id === app.selectedId)) closeNote()
  if (app.view.kind === 'collection' && !app.collections.some((c) => c.id === (app.view as { id: string }).id)) {
    setView({ kind: 'collection', id: INBOX_ID })
  }

  return putNotes.length + putCols.length + goneNotes.length + goneCols.length
}

// ---------- Масове додавання (для імпорту) ----------

export async function bulkPut(notes: Note[], collections: Collection[]) {
  for (const n of notes) n.meta ??= {}
  // Нотатку, яку колись видалили назавжди, повертаємо як нову зміну: інакше сервер її не прийме
  const gone = new Map((await db.getAll<db.Tombstone>('tombstones')).map((t) => [t.id, t.at]))
  const back = [...notes, ...collections].filter((x) => gone.has(x.id))
  for (const x of back) x.updated = Math.max(nowStamp(), gone.get(x.id)! + 1)
  if (back.length) await db.removeMany('tombstones', back.map((x) => x.id))
  const colMap = new Map(app.collections.map((c) => [c.id, c]))
  for (const c of collections) {
    const existing = colMap.get(c.id)
    if (existing) Object.assign(existing, c)
    else app.collections.push(c)
  }
  const noteMap = new Map(app.notes.map((n) => [n.id, n]))
  for (const n of notes) {
    const existing = noteMap.get(n.id)
    if (existing) Object.assign(existing, n)
    else app.notes.push(n)
  }
  await db.putMany('collections', collections)
  await db.putMany('notes', notes)
  // Дати імпортованого лишаються давніми, тож синхронізації треба сказати, що це ще не надіслане
  emit('notes:imported')
}
