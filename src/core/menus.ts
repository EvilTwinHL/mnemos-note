// Побудова пунктів меню: нотатка, тека, збереження, виділення, «Ще», сортування.
import { alertBox, choiceBox, confirmBox, promptBox } from './ask.svelte'
import {
  bold,
  bulletList,
  checkList,
  copyAsMarkdown,
  copyAsPlain,
  copySelection,
  cutSelection,
  ed,
  heading1,
  heading2,
  heading3,
  inlineCode,
  insertLink,
  insertTable,
  isInTable,
  italic,
  numberList,
  openFind,
  tableColAfter,
  tableColBefore,
  tableDelete,
  tableDeleteCol,
  tableDeleteRow,
  tableRowAfter,
  tableRowBefore,
  pasteClipboard,
  quoteBlock,
  selectAllText,
  selectedOrAll,
  strike,
} from './editing.svelte'
import { pickFiles, pickImages } from './files'
import { HUES } from './hues'
import { registry } from './modules.svelte'
import {
  app,
  startNewCollection,
  createNote,
  deleteCollection,
  deleteCollectionDeep,
  descendantIds,
  duplicateNote,
  emptyTrash,
  moveCollection,
  allTags,
  createSmartCollection,
  flatTree,
  notify,
  setSmartQuery,
  setView,
  toggleTypewriter,
  openNote,
  pickCollection,
  purgeNote,
  restoreNote,
  setCollectionColor,
  setNoteCollection,
  setSort,
  setTheme,
  trashNote,
  updateNote,
  countNotesIn,
  currentCollectionId,
  subfolders,
  toggleGroupSub,
  type MenuItem,
  type SortKey,
} from './store.svelte'
import { account, signOut, sync } from './sync.svelte'
import { webVersion } from './version'
import { syncInfo } from './syncinfo'
import { importAny } from './importers'
import { isLockedNote, isUnlocked, relockNote, removeLock } from './lock.svelte'
import { exportJson, exportNote, exportText, exportZip, stripMarkdown, type ExportFormat } from './transfer'
import { pdfByFile, printNote } from './print'
import { startSelection } from './selection.svelte'
import { INBOX_ID, isSystemCollection, TEMPLATES_ID, type Collection, type Note } from './types'

import { tt } from './i18n'
/** Показує помилку користувачу, не ламаючи меню */
export async function safely(fn: () => void | Promise<void>) {
  try {
    await fn()
  } catch (e) {
    void alertBox(e instanceof Error ? e.message : String(e))
  }
}

/** Імпорт файлів: .md, .txt, .docx, .html, Evernote .enex, Google Keep .json, .zip (Notion, Keep Takeout, Obsidian) і копія Mnemos Note */
export function importDialog(folder = false) {
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = true
  if (folder) (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true
  else input.accept = '.txt,.md,.markdown,.docx,.json,.html,.htm,.enex,.zip'
  input.onchange = () =>
    safely(async () => {
      const files = [...(input.files ?? [])]
      if (!files.length) return
      notify(tt('Імпорт…'))
      const r = await importAny(files, currentCollectionId())
      notify(tt('Імпортовано нотаток: {notes}{n}{n2}', { notes: r.notes, n: r.images ? tt(', картинок: {images}', { images: r.images }) : '', n2: r.skipped ? tt(', пропущено файлів: {skipped}', { skipped: r.skipped }) : '' }))
    })
  input.click()
}

const FORMATS: { fmt: ExportFormat; label: string }[] = [
  { fmt: 'md', label: 'Markdown (.md)' },
  { fmt: 'docx', label: 'Word (.docx)' },
  { fmt: 'txt', label: tt('Текст (.txt)') },
]

function formatItems(run: (fmt: ExportFormat) => void | Promise<void>): MenuItem[] {
  return FORMATS.map((f) => ({ label: f.label, icon: 'save', run: () => safely(() => run(f.fmt)) }))
}

/** На комп'ютері PDF робиться через вікно друку, на телефоні створюється файл */
const pdfItem = (id: string): MenuItem => ({ label: pdfByFile() ? 'PDF (.pdf)' : tt('PDF (через друк)…'), icon: 'save', run: () => safely(() => printNote(id)) })

/** Нотатка з виділеного фрагмента */
export function fragmentToNote() {
  const { text } = selectedOrAll()
  if (!text.trim()) return
  openNote(createNote({ text: text.trim() }).id)
  notify(tt('Створено нову нотатку'))
}

/** Підменю «Експортувати як…» для виділеного фрагмента */
export function fragmentSaveItems(): MenuItem[] {
  return [
    { label: tt('Нова нотатка з фрагмента'), icon: 'note', run: fragmentToNote },
    ...[...FORMATS].reverse().map((f) => ({
      label: f.label.replace('Markdown', 'Markdown').replace(/^Текст/, 'Текст'),
      icon: 'save',
      run: () => safely(() => exportText(selectedOrAll().text, f.fmt)),
    })),
  ]
}

/** Меню «Експорт ▾» (ПК) */
export function saveMenuItems(note: Note | undefined): MenuItem[] {
  const items: MenuItem[] = []
  if (note) {
    items.push({ head: true, label: tt('Нотатка') })
    FORMATS.forEach((f) =>
      items.push({
        label: f.label,
        icon: 'save',
        run: () => safely(() => exportNote(note.id, f.fmt)),
      }),
    )
    items.push(pdfItem(note.id))
    items.push({ sep: true })
    items.push({ label: tt('Виділений фрагмент…'), icon: 'code', children: fragmentSaveItems() })
  }
  items.push({
    label: tt('Усю теку…'),
    icon: 'folder',
    children: formatItems((fmt) => exportZip(fmt, app.view.kind === 'collection' ? app.view.id : undefined)),
  })
  items.push({ sep: true })
  items.push({ label: tt('Резервна копія…'), icon: 'archive', run: () => safely(exportJson) })
  items.push({ label: tt('Імпорт…'), icon: 'restore', run: () => importDialog() })
  items.push({ label: tt('Імпорт папки (Obsidian)…'), icon: 'folder', run: () => importDialog(true) })
  return items
}

/** Меню виділення на ПК: правий клік у тексті */
/** Телефон: вирізати, копіювати, вставити й виділити все дає сам iOS, тож власне меню лише з тим, чого в iOS немає */
export function selectionExtraItems(note: Note | undefined): MenuItem[] {
  const items: MenuItem[] = [
    {
      label: tt('Копіювати як…'),
      icon: 'copy2',
      children: [
        { label: tt('Без форматування'), icon: 'note', run: copyAsPlain },
        { label: 'Markdown', icon: 'code', run: copyAsMarkdown },
      ],
    },
    { label: tt('Експортувати як…'), icon: 'save', children: fragmentSaveItems() },
  ]
  if (note && registry.selectionActions.length) {
    const piece = () => {
      const e = ed.editor
      if (!e) return ''
      const { from, to, empty, $from } = e.state.selection
      return (empty ? $from.parent.textContent : e.state.doc.textBetween(from, to, '\n')).trim()
    }
    items.push({ sep: true })
    for (const a of registry.selectionActions) items.push({ label: a.label, icon: a.icon ?? 'module', run: () => safely(() => a.run(piece(), note)) })
  }
  return items
}

export function selectionMenuItems(note: Note | undefined): MenuItem[] {
  const items: MenuItem[] = [
    { label: tt('Вирізати'), icon: 'cut', kbd: 'Ctrl+X', run: cutSelection },
    { label: tt('Копіювати'), icon: 'copy', kbd: 'Ctrl+C', run: copySelection },
    { label: tt('Вставити'), icon: 'paste', kbd: 'Ctrl+V', run: pasteClipboard },
    {
      label: tt('Копіювати як…'),
      icon: 'copy2',
      children: [
        { label: tt('Без форматування'), icon: 'note', run: copyAsPlain },
        { label: 'Markdown', icon: 'code', run: copyAsMarkdown },
      ],
    },
    { label: tt('Виділити все'), icon: 'tick', kbd: 'Ctrl+A', run: selectAllText },
    { sep: true },
    { label: tt('Жирний'), icon: 'bold', kbd: 'Ctrl+B', run: bold },
    { label: tt('Курсив'), icon: 'italic', kbd: 'Ctrl+I', run: italic },
    { label: tt('Закреслений'), icon: 'strike', kbd: 'Ctrl+Shift+X', run: strike },
    { label: tt('Код'), icon: 'code', kbd: 'Ctrl+E', run: inlineCode },
    { label: tt('Посилання…'), icon: 'link', run: insertLink },
    {
      label: tt('Абзац'),
      icon: 'list',
      children: [
        { label: tt('Заголовок 1'), icon: 'note', run: heading1 },
        { label: tt('Заголовок 2'), icon: 'note', run: heading2 },
        { label: tt('Заголовок 3'), icon: 'note', run: heading3 },
        { label: tt('Список'), icon: 'list', run: bulletList },
        { label: tt('Нумерований список'), icon: 'ol', run: numberList },
        { label: tt('Чекліст'), icon: 'check', run: checkList },
        { label: tt('Цитата'), icon: 'quote', run: quoteBlock },
      ],
    },
    { label: tt('Картинка…'), icon: 'image', run: pickImages },
    {
      label: tt('Сканувати документ…'),
      icon: 'scan',
      run: () => {
        app.scanFor = app.selectedId
      },
    },
    { label: tt('Файл…'), icon: 'clip', run: pickFiles },
    {
      label: tt('Аудіозапис…'),
      icon: 'mic',
      run: () => {
        app.recordFor = app.selectedId
      },
    },
    { label: tt('Таблиця'), icon: 'table', children: tableItems() },
    { sep: true },
    { label: tt('Знайти й замінити…'), icon: 'search', kbd: 'Ctrl+F', run: () => openFind(false) },
    { label: tt('Експортувати як…'), icon: 'save', children: fragmentSaveItems() },
  ]
  // Дії модулів над виділеним текстом (наприклад, «Зробити подією…» у щоденнику)
  if (note && registry.selectionActions.length) {
    items.push({ sep: true })
    // Виділений фрагмент, а без виділення абзац, у якому курсор
    const piece = () => {
      const e = ed.editor
      if (!e) return ''
      const { from, to, empty, $from } = e.state.selection
      return (empty ? $from.parent.textContent : e.state.doc.textBetween(from, to, '\n')).trim()
    }
    for (const a of registry.selectionActions) items.push({ label: a.label, icon: a.icon ?? 'module', run: () => safely(() => a.run(piece(), note)) })
  }
  const mods = moduleItems(note)
  if (mods.length) items.push({ sep: true }, ...mods)
  return items
}

/** Пункти для таблиці: вставити нову, а якщо курсор у таблиці, то ще й змінити її */
function tableItems(): MenuItem[] {
  if (!isInTable()) return [{ label: tt('Вставити таблицю 3×3'), icon: 'table', run: insertTable }]
  return [
    { label: tt('Рядок вище'), icon: 'plus', run: tableRowBefore },
    { label: tt('Рядок нижче'), icon: 'plus', run: tableRowAfter },
    { label: tt('Стовпець ліворуч'), icon: 'plus', run: tableColBefore },
    { label: tt('Стовпець праворуч'), icon: 'plus', run: tableColAfter },
    { sep: true },
    { label: tt('Видалити рядок'), icon: 'trash', run: tableDeleteRow },
    { label: tt('Видалити стовпець'), icon: 'trash', run: tableDeleteCol },
    { label: tt('Видалити таблицю'), icon: 'trash', danger: true, run: tableDelete },
  ]
}

function moduleItems(note: Note | undefined): MenuItem[] {
  if (!note) return []
  return registry.noteActions.map((a) => ({
    label: a.label,
    icon: a.icon ?? 'module',
    run: () => safely(() => a.run(note)),
  }))
}

async function copyNoteText(text: string, how: string) {
  try {
    await navigator.clipboard.writeText(text)
    notify(tt('Нотатку скопійовано {how}', { how }))
  } catch {
    notify(tt('Браузер не дозволив копіювати'))
  }
}

/** Пункти захисту паролем залежно від стану нотатки */
export function lockItems(note: Note): MenuItem[] {
  if (!isLockedNote(note)) {
    return [
      {
        label: tt('Захистити паролем…'),
        icon: 'lock',
        run: () => {
          app.lockFor = note.id
        },
      },
    ]
  }
  if (isUnlocked(note.id)) {
    return [
      { label: tt('Заблокувати знову'), icon: 'lock', run: () => void relockNote(note.id) },
      {
        label: tt('Зняти пароль'),
        icon: 'lock',
        run: async () => {
          if (await confirmBox(tt('Зняти пароль? Текст знову буде збережено без шифрування.'), { ok: tt('Зняти пароль') })) await removeLock(note.id)
        },
      },
    ]
  }
  return [{ label: tt('Розблокувати…'), icon: 'lock', run: () => openNote(note.id) }]
}

/** Способи створити нотатку, які додали модулі (наприклад «Нова з шаблону…») */
export function newSourceItems(parentId: string | null): MenuItem[] {
  return registry.newNoteSources.map((s) => ({ label: s.label, icon: s.icon ?? 'plus', kbd: s.kbd, run: () => safely(() => s.run({ parentId })) }))
}

/** Меню біля кнопки «Нова нотатка» (правий клік): звичайна нотатка й усе, що додали модулі */
export function newNoteMenuItems(parentId: string | null = null): MenuItem[] {
  return [{ label: tt('Нова нотатка'), icon: 'noteplus', kbd: 'Alt+N', run: () => openNote(createNote(parentId ? { collectionId: parentId } : {}).id) }, ...newSourceItems(parentId)]
}

/** Меню нотатки «…» */
export function noteMenuItems(note: Note): MenuItem[] {
  if (note.deletedAt !== null) {
    return [
      { label: tt('Відновити'), icon: 'restore', run: () => restoreNote(note.id) },
      { sep: true },
      {
        label: tt('Видалити назавжди'),
        icon: 'trash',
        danger: true,
        run: async () => {
          if (await confirmBox(tt('Видалити нотатку назавжди? Цю дію не можна скасувати.'), { ok: tt('Видалити'), danger: true })) purgeNote(note.id)
        },
      },
    ]
  }
  // Групи за частотою й змістом: швидкі дії, поширення й захист, копія й експорт, вигляд, історія
  const items: MenuItem[] = [
    { head: true, label: tt('Швидко') },
    { label: note.pinned ? tt('Відкріпити від верху списку') : tt('Закріпити зверху списку'), icon: 'pin', kbd: 'Ctrl+Shift+P', run: () => updateNote(note.id, { pinned: !note.pinned }) },
    { label: note.fav ? tt('Прибрати з улюблених') : tt('В улюблені'), icon: 'star', run: () => updateNote(note.id, { fav: !note.fav }) },
    { label: note.archived ? tt('Повернути з архіву') : tt('В архів'), icon: 'archive', run: () => updateNote(note.id, { archived: !note.archived }) },
    { label: tt('Перемістити…'), icon: 'folder', run: () => moveNoteDialog(note.id) },
    { sep: true },
    { head: true, label: tt('Поширення і захист') },
    ...(isLockedNote(note) ? [] : [{ label: tt('Поділитися посиланням…'), icon: 'send', run: () => (app.shareFor = note.id) }]),
    { label: tt('Нагадати…'), icon: 'bell', run: () => (app.remindFor = note.id) },
    ...lockItems(note),
    { sep: true },
    { head: true, label: tt('Копія й експорт') },
    {
      label: tt('Дублювати'),
      icon: 'copy2',
      run: () => {
        const copy = duplicateNote(note.id)
        if (copy) openNote(copy.id)
      },
    },
    {
      label: tt('Копіювати як…'),
      icon: 'copy',
      children: [
        { label: tt('Без форматування'), icon: 'note', run: () => copyNoteText(stripMarkdown(note.text), tt('без форматування')) },
        { label: 'Markdown', icon: 'code', run: () => copyNoteText(note.text, tt('як Markdown')) },
      ],
    },
    { label: tt('Експортувати як…'), icon: 'save', children: [...FORMATS.map((f) => ({ label: f.label, icon: 'save', run: () => safely(() => exportNote(note.id, f.fmt)) })), pdfItem(note.id)] },
    { sep: true },
    { head: true, label: tt('Вигляд і пошук') },
    { label: tt('Знайти й замінити…'), icon: 'search', kbd: 'Ctrl+F', run: () => openFind(false) },
    ...(app.phone
      ? []
      : [{ label: tt('Режим без відволікань'), icon: 'focus', checked: app.focus, run: () => { app.focus = !app.focus; if (app.focus) notify(tt('Esc, щоб вийти з режиму без відволікань')) } }]),
    { label: tt('Друкарська машинка'), icon: 'outline', checked: app.typewriter, run: toggleTypewriter },
    { sep: true },
    { label: tt('Попередні версії…'), icon: 'restore', run: () => (app.versionsFor = note.id) },
  ]
  const mods = moduleItems(note)
  if (mods.length) items.push({ sep: true }, { head: true, label: tt('Модулі') }, ...mods)
  items.push({ sep: true }, { label: tt('У кошик'), icon: 'trash', danger: true, run: () => trashNote(note.id) })
  return items
}
export async function moveNoteDialog(id: string) {
  const target = await pickCollection(tt('Перемістити нотатку в…'))
  if (target) setNoteCollection(id, target)
}

const addOp = (op: string) => {
  const q = app.query.trim()
  app.query = q ? `${q} ${op}` : op
}

/** Фільтри пошуку: кожен пункт дописує оператор у запит (#тег, тека:…, змінено:7д, є:чекліст) */
export function filterMenuItems(): MenuItem[] {
  const tags = allTags().slice(0, 40)
  const cols = flatTree().filter(({ col }) => col.smart === undefined).slice(0, 40)
  const items: MenuItem[] = [
    {
      label: tt('Тег'),
      icon: 'tag',
      children: tags.length ? tags.map((t) => ({ label: `#${t.tag}`, tag: String(t.count), run: () => addOp(`#${t.tag}`) })) : [{ label: tt('Тегів ще немає'), run: () => {} }],
    },
    {
      label: tt('Тека'),
      icon: 'folder',
      children: cols.map(({ col }) => ({ label: col.name, icon: 'folder', run: () => addOp(col.name.includes(' ') ? tt('тека:"{name}"', { name: col.name }) : tt('тека:{name}', { name: col.name })) })),
    },
    {
      label: tt('Змінено'),
      icon: 'restore',
      children: [
        [tt('Сьогодні'), tt('змінено:сьогодні')],
        [tt('За 7 днів'), tt('змінено:7д')],
        [tt('За 30 днів'), tt('змінено:30д')],
      ].map(([label, op]) => ({ label, run: () => addOp(op) })),
    },
    {
      label: tt('Містить'),
      icon: 'check',
      children: [
        [tt('Чекліст'), tt('є:чекліст')],
        [tt('Таблицю'), tt('є:таблиця')],
        [tt('Посилання'), tt('є:посилання')],
        [tt('Картинку'), tt('є:картинка')],
      ].map(([label, op]) => ({ label, run: () => addOp(op) })),
    },
    { label: tt('Закріплені'), icon: 'pin', run: () => addOp(tt('є:закріплена')) },
  ]
  if (app.query.trim()) {
    items.push(
      { sep: true },
      {
        label: tt('Зберегти як розумну теку…'),
        icon: 'sparkle',
        run: async () => {
          // Пошук запам'ятовуємо до вікна: поки вводять назву, поле пошуку може змінитись
          const query = app.query
          const name = await promptBox(tt('Назва розумної теки (вона збиратиме нотатки за цим пошуком):'))
          if (!name) return
          const col = createSmartCollection(name, query)
          if (col) {
            app.query = ''
            setView({ kind: 'collection', id: col.id })
          }
        },
      },
      { label: tt('Очистити пошук'), icon: 'close', run: () => { app.query = '' } },
    )
  }
  return items
}

/** Меню теки: ПК — правий клік чи «…», телефон — «…» біля вибраної */
export function collectionMenuItems(col: Collection): MenuItem[] {
  if (col.smart !== undefined) {
    // Розумна тека збирає нотатки за пошуком: власних нотаток і підтек у неї немає
    return [
      {
        label: tt('Змінити пошук…'),
        icon: 'search',
        run: async () => {
          const q = await promptBox(tt('Пошук розумної теки (#тег, тека:…, є:чекліст, змінено:7д):'), col.smart)
          if (q) setSmartQuery(col.id, q)
        },
      },
      { label: tt('Редагувати теку…'), icon: 'pencil', run: () => void (app.iconPicker = col.id) },
      { sep: true },
      {
        label: tt('Видалити папку'),
        icon: 'trash',
        danger: true,
        run: async () => {
          if (await confirmBox(tt('Видалити розумну теку «{name}»? Нотатки лишаться на місці.', { name: col.name }), { ok: tt('Видалити'), danger: true })) deleteCollection(col.id)
        },
      },
    ]
  }
  const items: MenuItem[] = [
    { label: tt('Нова нотатка тут'), icon: 'note', run: () => openNote(createNote({ collectionId: col.id }).id) },
    ...(col.id === TEMPLATES_ID ? [] : newSourceItems(col.id)),
    {
      label: tt('Нова підтека'),
      icon: 'plus',
      run: () => void startNewCollection(col.id),
    },
    { label: tt('Редагувати теку…'), icon: 'pencil', run: () => (app.iconPicker = col.id) },
  ]
  items.push({ label: tt('Експортувати теку…'), icon: 'save', children: formatItems((fmt) => exportZip(fmt, col.id)) })
  if (col.id !== TEMPLATES_ID) for (const a of registry.collectionActions) items.push({ label: a.label, icon: a.icon ?? 'module', run: () => safely(() => a.run(col)) })
  if (!isSystemCollection(col.id)) {
    items.push(
      { sep: true },
      {
        label: tt('Перемістити…'),
        icon: 'move',
        run: async () => {
          const target = await pickCollection(tt('Перемістити «{name}» у…', { name: col.name }), { exclude: col.id, allowRoot: true })
          if (target === undefined) return
          if (!moveCollection(col.id, target)) await alertBox(tt('Цю теку не можна сюди перемістити.'))
        },
      },
      { sep: true },
      {
        label: tt('Видалити'),
        icon: 'trash',
        danger: true,
        run: async () => {
          const n = countNotesIn(col.id)
          const s = descendantIds(col.id).length - 1
          // Порожню теку нема чим «розділяти»: звичайне підтвердження
          if (!n && !s) {
            if (await confirmBox(tt('Видалити теку «{name}»?', { name: col.name }), { ok: tt('Видалити'), danger: true })) deleteCollection(col.id)
            return
          }
          const choice = await choiceBox(
            tt('Видалити теку «{name}»?\nУсередині нотаток: {n}, підтек: {s}.\n\n«Лише теку»: вміст підніметься на рівень вище.\n«Теку з умістом»: нотатки підуть у кошик, підтеки буде видалено.', { name: col.name, n, s }),
            [
              { value: 'keep', label: tt('Лише теку') },
              { value: 'all', label: tt('Теку з умістом'), danger: true },
            ],
          )
          if (choice === 'keep') deleteCollection(col.id)
          else if (choice === 'all') deleteCollectionDeep(col.id)
        },
      },
    )
  }
  return items
}

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'updated', label: tt('За зміною') },
  { key: 'created', label: tt('За створенням') },
  { key: 'title', label: tt('За назвою') },
]

export const sortLabel = () => SORTS.find((s) => s.key === app.sort)?.label ?? ''

export function cycleSort() {
  const i = SORTS.findIndex((s) => s.key === app.sort)
  setSort(SORTS[(i + 1) % SORTS.length].key)
}

/** Меню «…» у списку нотаток */
export function listMenuItems(): MenuItem[] {
  const items: MenuItem[] = SORTS.map((s) => ({
    label: s.label,
    icon: app.sort === s.key ? 'tick' : 'sort',
    run: () => setSort(s.key),
  }))
  items.push({ sep: true }, { label: tt('Вибрати кілька'), icon: 'tick', run: () => startSelection() })
  const here = app.view.kind === 'collection' && app.view.id !== TEMPLATES_ID ? app.view.id : null
  const sources = newSourceItems(here)
  if (sources.length) items.push({ sep: true }, ...sources)
  if (app.view.kind === 'collection') {
    items.push(
      { sep: true },
      { label: tt('Показувати нотатки підтек'), icon: 'folder', checked: app.includeSub, run: () => { app.includeSub = !app.includeSub; app.subFilter = null } },
    )
    if (app.includeSub && subfolders().length) items.push({ label: tt('Групувати за підтеками'), icon: 'list', checked: app.groupSub, run: toggleGroupSub })  }
  if (app.view.kind === 'trash') {
    items.push({ sep: true }, {
      label: tt('Очистити кошик'),
      icon: 'trash',
      danger: true,
      run: async () => {
        if (await confirmBox(tt('Очистити кошик? Нотатки буде видалено назавжди.'), { ok: tt('Очистити'), danger: true })) emptyTrash()
      },
    })
  }
  return items
}

/** Меню профілю в низу бічної панелі: налаштування, синхронізація, модулі, імпорт і експорт, застосунок */
export function profileMenuItems(): MenuItem[] {
  const info = syncInfo()
  const items: MenuItem[] = [
    { head: true, label: account.id ? account.email || tt('Профіль') : app.profile.name.trim() || tt('Мій профіль') },
    { label: tt('Налаштування'), icon: 'gear', run: () => void (app.settingsOpen = 'view') },
    { label: tt('Синхронізація'), icon: 'restore', tag: info.label, run: () => void (app.syncOpen = true) },
    { label: tt('Модулі'), icon: 'module', kbd: 'Ctrl+,', run: () => void (app.modulesOpen = true) },
    { sep: true },
    { label: tt('Імпорт…'), icon: 'restore', run: () => importDialog() },
    { label: tt('Імпорт папки (Obsidian)…'), icon: 'folder', run: () => importDialog(true) },
    {
      label: tt('Експорт'),
      icon: 'save',
      children: [
        ...formatItems((fmt) => exportZip(fmt)).map((i) => ({ ...i, label: tt('Усі нотатки: {label}', { label: i.label ?? '' }) })),
        { sep: true },
        { label: tt('Резервна копія (JSON)'), icon: 'archive', run: () => safely(exportJson) },
      ],
    },
    { sep: true },
    { label: tt('Профіль…'), icon: 'pencil', run: () => void (app.settingsOpen = 'profile') },
    ...(account.admin ? [{ label: tt('Адміністрування…'), icon: 'sliders', run: () => void (app.settingsOpen = 'admin') }] : []),
    account.id
      ? { label: tt('Вийти з профілю'), icon: 'close', run: async () => {
          if (await confirmBox(tt('Вийти з профілю? Нотатки профілю лишаться на цьому пристрої й знову підтягнуться, коли ви увійдете.'), { ok: tt('Вийти') })) await signOut()
        } }
      : { label: tt('Увійти через Google…'), icon: 'restore', run: () => void (app.syncOpen = true) },
    // Довідка клавіш потрібна там, де є клавіатура
    ...(app.phone ? [] : [{ label: tt('Гарячі клавіші'), icon: 'list', run: () => void (app.keysOpen = true) }]),
    { label: tt('Про застосунок'), icon: 'info', run: () => void (app.settingsOpen = 'about') },
  ]
  return items
}