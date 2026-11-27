// Система модулів: кожна додаткова функція підключається як модуль.
// Модуль не малює власних екранів, а займає один зі слотів наявних острівців:
//   Панель (кнопка на панелі редагування), Меню (пункт меню нотатки), Статус (чип під текстом),
//   Відомості (секція бічної панелі), Палітра (команда Ctrl+K).
// Вимкнений модуль не лишає по собі нічого.
import { on as onEvent, type AppEvent, type EventHandler } from './events'
import type { Component } from 'svelte'
import { app, notify } from './store.svelte'
import type { Collection, Note } from './types'

/** Доступ модуля до поля вводу в редакторі */
export interface EditorApi {
  insert(text: string): void
  selection(): string
  readonly el: HTMLElement | undefined
}

export type CommandSection = 'create' | 'note' | 'go' | 'files' | 'app' | 'modules'

export interface Command {
  id: string
  title: string
  /** Назва значка з пакета «Бусина» */
  icon?: string
  /** Підказка про гарячу клавішу */
  kbd?: string
  /** Секція в палітрі; без значення команда модуля йде в «Модулі» */
  section?: CommandSection
  run: () => void | Promise<void>
}

export interface ToolbarButton {
  id: string
  /** Назва значка з пакета «Бусина» */
  icon: string
  title: string
  run: (editor: EditorApi) => void | Promise<void>
}

export interface NoteAction {
  id: string
  label: string
  icon?: string
  run: (note: Note) => void | Promise<void>
}

/** Пункт у меню теки (правий клік по теки) */
export interface CollectionAction {
  id: string
  label: string
  icon?: string
  run: (col: Collection) => void | Promise<void>
}

/** Ще один спосіб створити нотатку: з'являється в палітрі, меню «…» списку й теки та в меню біля кнопки «Нова нотатка» */
export interface NewNoteSource {
  id: string
  label: string
  icon?: string
  kbd?: string
  /** parentId: тека, у якій створюють (null: поточна або без теки) */
  run: (ctx: { parentId: string | null }) => void | Promise<void>
}

/** Власний діалог модуля: малюється поверх застосунку, поки модуль увімкнений (сам вирішує, коли показуватись) */
export interface Overlay {
  id: string
  component: Component
}

export interface StatusItem {
  id: string
  text: (note: Note) => string
}

/** Чип у рядку властивостей нотатки (поряд з текою й датою зміни) */
export interface NoteChip {
  id: string
  /** Чипи для нотатки (порожній список: чипів немає); run робить чип натискним */
  items: (note: Note) => { text: string; title?: string; run?: () => void }[]
}

/** Панель над текстом нотатки (наприклад, події дня): модуль малює її сам, поки панель має що показати */
export interface NotePanel {
  id: string
  component: Component<{ note: Note }>
}

/** Дія над виділеним у нотатці текстом: пункт у меню виділення («Зробити подією…») */
export interface SelectionAction {
  id: string
  label: string
  icon?: string
  run: (text: string, note: Note) => void | Promise<void>
}

/** Позначка в тексті нотатки: фрагменти, які модуль підсвічує напівпрозорим кольором (наприклад, запис, з якого зроблено подію) */
export interface Marker {
  /** Рядки тексту, які шукаємо в абзацах нотатки */
  texts: string[]
  /** Колір (hex) */
  color: string
  /** Підказка при наведенні */
  title?: string
  /** Ідентифікатор позначки в межах модуля: за ним модуль відкриває деталі по кліку */
  id?: string
  /** Заповнюється ядром: id модуля-власника */
  hid?: string
}

export interface NoteHighlighter {
  id: string
  markers: (note: Note) => Marker[]
  /** Клік по підсвіченому фрагменту (markerId: Marker.id) */
  open?: (markerId: string) => void
}

export interface DetailsSection {
  id: string
  title: string
  rows: (note: Note) => { label: string; value: string }[]
}

/** Інструмент: окремий екран модуля. Його кнопка стоїть у ряду інструментів бічної панелі. */
export interface ToolDef {
  id: string
  title: string
  /** Назва значка з пакета «Бусина» */
  icon: string
  kbd?: string
  /** Екран інструмента; close закриває його */
  component: Component<{ close: () => void }>
  /**
   * Як показувати редактор поруч, коли в інструменті відкрито нотатку:
   *  'beside' — вузька панель інструмента ліворуч, редактор праворуч (щоденник);
   *  'drawer' — інструмент на всю ширину, редактор висувається праворуч (дошка);
   *  без значення — інструмент займає все (граф).
   */
  editor?: 'beside' | 'drawer'
}

export interface ModuleContext {
  readonly id: string
  on(event: AppEvent, handler: EventHandler): void
  addCommand(c: Command): void
  addToolbarButton(b: ToolbarButton): void
  addNoteAction(a: NoteAction): void
  addStatusItem(s: StatusItem): void
  addChip(c: NoteChip): void
  addPanel(p: NotePanel): void
  addHighlighter(h: NoteHighlighter): void
  addSelectionAction(a: SelectionAction): void
  addDetailsSection(s: DetailsSection): void
  addTool(t: ToolDef): void
  addCollectionAction(a: CollectionAction): void
  addNewNoteSource(s: NewNoteSource): void
  addOverlay(o: Overlay): void
  settings: {
    get<T>(key: string, fallback: T): T
    set(key: string, value: unknown): void
  }
  notify(message: string): void
}

export interface ModuleDef {
  id: string
  name: string
  description: string
  version: string
  /** Які слоти займає модуль (для діалогу «Модулі») */
  slots: string[]
  /** Частина ядра: завжди увімкнена, її не можна вимкнути в діалозі «Модулі» */
  core?: boolean
  /** Екран налаштувань модуля: показується в «Налаштування» → «Модулі» під назвою модуля */
  settings?: Component
  /** Викликається, коли людина сама вмикає модуль (наприклад, щоб запропонувати перше налаштування) */
  onUserEnable?(): void
  /** Викликається, коли людина сама вимикає модуль (наприклад, щоб прибрати доступ на сервері) */
  onUserDisable?(): void
  /** За замовчуванням модуль увімкнений (true, якщо не вказано) */
  defaultEnabled?: boolean
  setup(ctx: ModuleContext): void | (() => void)
}

type Owned<T> = T & { moduleId: string }

export const registry = $state({
  list: [] as { id: string; name: string; description: string; version: string; slots: string[]; core: boolean; settings?: Component }[],
  chips: [] as Owned<NoteChip>[],
  panels: [] as Owned<NotePanel>[],
  highlighters: [] as Owned<NoteHighlighter>[],
  selectionActions: [] as Owned<SelectionAction>[],
  tools: [] as Owned<ToolDef>[],
  collectionActions: [] as Owned<CollectionAction>[],
  newNoteSources: [] as Owned<NewNoteSource>[],
  overlays: [] as Owned<Overlay>[],
  enabled: {} as Record<string, boolean>,
  commands: [] as Owned<Command>[],
  toolbar: [] as Owned<ToolbarButton>[],
  noteActions: [] as Owned<NoteAction>[],
  status: [] as Owned<StatusItem>[],
  details: [] as Owned<DetailsSection>[],
})

const defs = new Map<string, ModuleDef>()
const active = new Map<string, (() => void)[]>()

// ---------- Збереження налаштувань ----------

const ENABLED_KEY = 'mynote.modules'

function loadEnabled(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(ENABLED_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function saveEnabled() {
  try {
    localStorage.setItem(ENABLED_KEY, JSON.stringify($state.snapshot(registry.enabled)))
  } catch {
    /* ігноруємо */
  }
}

function moduleSettings(id: string): ModuleContext['settings'] {
  const key = `mynote.mod.${id}`
  const read = (): Record<string, unknown> => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}')
    } catch {
      return {}
    }
  }
  return {
    get: <T>(k: string, fallback: T) => (k in read() ? (read()[k] as T) : fallback),
    set(k, value) {
      try {
        localStorage.setItem(key, JSON.stringify({ ...read(), [k]: value }))
      } catch {
        /* ігноруємо */
      }
    },
  }
}

// ---------- Вмикання та вимикання ----------

function removeOwned(id: string) {
  registry.commands = registry.commands.filter((c) => c.moduleId !== id)
  registry.toolbar = registry.toolbar.filter((c) => c.moduleId !== id)
  registry.noteActions = registry.noteActions.filter((c) => c.moduleId !== id)
  registry.status = registry.status.filter((c) => c.moduleId !== id)
  registry.chips = registry.chips.filter((c) => c.moduleId !== id)
  registry.panels = registry.panels.filter((c) => c.moduleId !== id)
  registry.highlighters = registry.highlighters.filter((c) => c.moduleId !== id)
  registry.selectionActions = registry.selectionActions.filter((c) => c.moduleId !== id)
  registry.details = registry.details.filter((c) => c.moduleId !== id)
  for (const t of registry.tools.filter((c) => c.moduleId === id)) if (app.tool === t.id) app.tool = null
  registry.tools = registry.tools.filter((c) => c.moduleId !== id)
  registry.collectionActions = registry.collectionActions.filter((c) => c.moduleId !== id)
  registry.newNoteSources = registry.newNoteSources.filter((c) => c.moduleId !== id)
  registry.overlays = registry.overlays.filter((c) => c.moduleId !== id)
}

function start(def: ModuleDef) {
  if (active.has(def.id)) return
  const cleanups: (() => void)[] = []
  active.set(def.id, cleanups)
  const ctx: ModuleContext = {
    id: def.id,
    on: (event, handler) => cleanups.push(onEvent(event, handler)),
    addCommand: (c) => registry.commands.push({ ...c, moduleId: def.id }),
    addToolbarButton: (b) => registry.toolbar.push({ ...b, moduleId: def.id }),
    addNoteAction: (a) => registry.noteActions.push({ ...a, moduleId: def.id }),
    addStatusItem: (s) => registry.status.push({ ...s, moduleId: def.id }),
    addChip: (c) => registry.chips.push({ ...c, moduleId: def.id }),
    addPanel: (p) => registry.panels.push({ ...p, moduleId: def.id }),
    addHighlighter: (h) => registry.highlighters.push({ ...h, moduleId: def.id }),
    addSelectionAction: (a) => registry.selectionActions.push({ ...a, moduleId: def.id }),
    addDetailsSection: (s) => registry.details.push({ ...s, moduleId: def.id }),
    addTool: (t) => registry.tools.push({ ...t, moduleId: def.id }),
    addCollectionAction: (a) => registry.collectionActions.push({ ...a, moduleId: def.id }),
    addNewNoteSource: (s) => registry.newNoteSources.push({ ...s, moduleId: def.id }),
    addOverlay: (o) => registry.overlays.push({ ...o, moduleId: def.id }),
    settings: moduleSettings(def.id),
    notify,
  }
  try {
    const cleanup = def.setup(ctx)
    if (cleanup) cleanups.push(cleanup)
  } catch (e) {
    console.error(`Модуль «${def.name}» не запустився`, e)
    stop(def.id)
  }
}

function stop(id: string) {
  for (const fn of active.get(id) ?? []) {
    try {
      fn()
    } catch (e) {
      console.error(e)
    }
  }
  active.delete(id)
  removeOwned(id)
}

export function registerModule(def: ModuleDef) {
  if (defs.has(def.id)) return
  defs.set(def.id, def)
  registry.list.push({ id: def.id, name: def.name, description: def.description, version: def.version, slots: def.slots, core: !!def.core, settings: def.settings })
  const saved = loadEnabled()
  registry.enabled[def.id] = def.core ? true : def.id in saved ? !!saved[def.id] : def.defaultEnabled !== false
  if (registry.enabled[def.id]) start(def)
}

export function setModuleEnabled(id: string, enabled: boolean) {
  const def = defs.get(id)
  if (!def || def.core) return
  registry.enabled[id] = enabled
  saveEnabled()
  if (enabled) start(def)
  else stop(id)
}

/** Перемикач у вікнах «Модулі» та «Налаштування»: на відміну від синхронізації профілю, це дія людини */
export function toggleModule(id: string, enabled: boolean) {
  setModuleEnabled(id, enabled)
  if (enabled) defs.get(id)?.onUserEnable?.()
  else defs.get(id)?.onUserDisable?.()
}
