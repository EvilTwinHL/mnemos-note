// Модуль «Шаблони»: нотатка або набір нотаток, з яких одним кліком створюється нове.
// Шаблони живуть як звичайні нотатки у службовій теки «Шаблони», тому вони синхронізуються між
// пристроями, редагуються тим самим редактором, а свій шаблон можна створити з будь-якої нотатки чи теки.
//  • нотатка в корені «Шаблонів» — шаблон однієї нотатки;
//  • підтека в корені «Шаблонів» — набір: створює теку з усіма нотатками й підтеками.
// У тексті працюють підстановки: {{дата}}, {{час}}, {{назва}} (назва, яку ви введете під час створення).
import { app, createCollection, createNote, ensureCollection, notify, setView } from '../../core/store.svelte'
import { INBOX_ID, TEMPLATES_ID, type Collection, type Note } from '../../core/types'

import { tt, LOCALE } from '../../core/i18n'
/** Стан вікна вибору шаблону: parentId: куди створити (null: у корінь) */
export const picker = $state({ req: null as { parentId: string | null } | null })

export interface TemplateEntry {
  id: string
  kind: 'note' | 'set'
  name: string
  /** Для набору: назви нотаток усередині; для нотатки: початок тексту */
  summary: string
  count: number
}

// ---------- Вбудовані шаблони (створюються один раз, далі це ваші нотатки: міняйте й видаляйте) ----------

interface Seed {
  id: string
  title: string
  text: string
}

const SINGLE: Seed[] = [
  {
    id: 'tpl-diary',
    title: tt('Щоденник {{дата}}'),
    text: tt('## Справи на день\n\n- [ ] \n\n## Нотатки\n\n\n## Підсумок дня\n\n- Що вдалося: \n- Що перенести: \n'),
  },
  {
    id: 'tpl-meeting',
    title: tt('Зустріч {{дата}}'),
    text: tt('**Дата:** {{дата}}, {{час}}\n**Учасники:** \n\n## Порядок денний\n\n1. \n\n## Нотатки\n\n\n## Рішення\n\n- \n\n## Завдання\n\n- [ ] \n'),
  },
  {
    id: 'tpl-todo',
    title: tt('Список справ {{дата}}'),
    text: tt('## Важливе\n\n- [ ] \n\n## Звичайне\n\n- [ ] \n\n## Колись потім\n\n- [ ] \n'),
  },
]

const DEV_SET: { id: string; name: string; notes: Seed[] } = {
  id: 'tpl-dev',
  name: tt('Розробка ПЗ'),
  notes: [
    {
      id: 'tpl-dev-ideas',
      title: tt('Ідеї'),
      text: tt('Усе, що спало на думку про {{назва}}. Без фільтрів: відсортуємо пізніше.\n\n## Головна ідея\n\nОдним реченням: що це і для кого?\n\n## Проблема, яку вирішуємо\n\n\n## Чим відрізняється від схожого\n\n\n## Усі ідеї\n\n- \n'),
    },
    {
      id: 'tpl-dev-core',
      title: tt('Ядро'),
      text: tt('Мінімум, без якого {{назва}} не має сенсу.\n\n## Основні можливості\n\n- [ ] \n\n## Дані та сутності\n\n\n## Що свідомо не робимо (поки)\n\n- \n\n## Вимоги до якості\n\nШвидкість, надійність, безпека, робота офлайн\n'),
    },
    {
      id: 'tpl-dev-platform',
      title: tt('На чому працюватиме'),
      text: tt('## Платформи\n\n- [ ] Windows\n- [ ] macOS\n- [ ] Linux\n- [ ] Веб (браузер, PWA)\n- [ ] iPhone / Android\n\n## Вимоги до пристроїв\n\n\n## Офлайн чи онлайн\n\n\n## Висновок\n\n'),
    },
    {
      id: 'tpl-dev-stack',
      title: tt('Вибір мов і технологій'),
      text: tt('## Кандидати\n\n| Варіант | Плюси | Мінуси |\n| --- | --- | --- |\n|  |  |  |\n\n## Мова програмування\n\n\n## Фреймворки й бібліотеки\n\n\n## База даних\n\n\n## Обрано й чому\n\n'),
    },
    {
      id: 'tpl-dev-hosting',
      title: tt('Хостинг та інфраструктура'),
      text: tt('## Де працюватиме\n\n- [ ] Власний сервер\n- [ ] Хмара (Cloudflare, AWS, Azure…)\n- [ ] Безсерверний варіант\n\n## Вартість на місяць\n\n\n## Домен, сертифікати, пошта\n\n\n## Резервні копії та відновлення\n\n\n## Моніторинг і журнали\n\n'),
    },
    {
      id: 'tpl-dev-arch',
      title: tt('Архітектура'),
      text: tt('## Загальна схема\n\n\n## Частини системи та відповідальність кожної\n\n- \n\n## Обмін даними\n\n\n## Безпека й доступи\n\n\n## Масштабування\n\n'),
    },
    {
      id: 'tpl-dev-road',
      title: tt('Дорожня карта'),
      text: tt('## Версія 0.1: перший робочий\n\n- [ ] \n\n## Версія 0.2\n\n- [ ] \n\n## Версія 1.0: випуск\n\n- [ ] \n\n## Далі\n\n- \n'),
    },
  ],
}

/** Створює теку «Шаблони» зі стартовим набором, якщо її ще немає */
export function ensureTemplates(): void {
  if (app.collections.some((c) => c.id === TEMPLATES_ID)) return
  ensureCollection({ id: TEMPLATES_ID, name: tt('Шаблони'), parentId: null })
  const now = Date.now()
  SINGLE.forEach((s, i) =>
    createNote({ id: s.id, title: s.title, text: s.text, collectionId: TEMPLATES_ID, created: now + i, updated: now + i }),
  )
  ensureCollection({ id: DEV_SET.id, name: DEV_SET.name, parentId: TEMPLATES_ID })
  DEV_SET.notes.forEach((s, i) =>
    createNote({ id: s.id, title: s.title, text: s.text, collectionId: DEV_SET.id, created: now + i, updated: now + i }),
  )
}

// ---------- Список ----------

const liveNotes = (collectionId: string): Note[] =>
  app.notes.filter((n) => n.deletedAt === null && n.collectionId === collectionId).sort((a, b) => a.created - b.created)

const subCollections = (parentId: string): Collection[] =>
  app.collections.filter((c) => c.parentId === parentId).sort((a, b) => a.created - b.created)

/** Скільки нотаток у наборі разом з усіма вкладеними */
function countSet(id: string): number {
  return liveNotes(id).length + subCollections(id).reduce((s, c) => s + countSet(c.id), 0)
}

export function templateEntries(): TemplateEntry[] {
  const out: TemplateEntry[] = []
  for (const n of liveNotes(TEMPLATES_ID)) {
    out.push({
      id: n.id,
      kind: 'note',
      name: n.title.replace(/\s*\{\{[^}]+\}\}/g, '').trim() || tt('Без назви'),
      summary: n.text.replace(/\{\{[^}]+\}\}/g, '').replace(/[#>*`~|\-\[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90),
      count: 1,
    })
  }
  for (const c of subCollections(TEMPLATES_ID)) {
    const titles = liveNotes(c.id).map((n) => n.title || tt('Без назви'))
    out.push({ id: c.id, kind: 'set', name: c.name, summary: titles.join(', '), count: countSet(c.id) })
  }
  return out
}

// ---------- Створення з шаблону ----------

function fill(text: string, name: string): string {
  const d = new Date()
  return text
    .replace(/\{\{\s*(дата|date)\s*\}\}/gi, d.toLocaleDateString(LOCALE))
    .replace(/\{\{\s*(час|time)\s*\}\}/gi, d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }))
    .replace(/\{\{\s*(назва|name)\s*\}\}/gi, name)
}

/**
 * Створює нотатку чи набір із шаблону. parentId: куди покласти (null — у корінь).
 * Повертає id нотатки, яку треба відкрити.
 */
export function createFromTemplate(templateId: string, name: string, parentId: string | null): string | null {
  const cleanName = name.trim()
  const single = app.notes.find((n) => n.id === templateId && n.deletedAt === null)
  if (single) {
    const note = createNote({
      title: fill(single.title, cleanName).trim() || cleanName,
      text: fill(single.text, cleanName),
      tags: [...single.tags],
      lang: single.lang,
      collectionId: parentId ?? INBOX_ID,
    })
    return note.id
  }
  const set = app.collections.find((c) => c.id === templateId)
  if (!set) return null
  // «Вхідні» не показують підтек, тож набір із них кладемо в корінь
  const root = createCollection(cleanName || set.name, parentId === INBOX_ID ? null : parentId)
  if (!root) return null
  let first: string | null = null
  // Нотатки створюємо з кінця: список сортується від нових, і так перша нотатка набору лишається зверху
  const copyInto = (fromId: string, toId: string) => {
    for (const sub of subCollections(fromId)) {
      const child = createCollection(fill(sub.name, cleanName), toId)
      if (child) copyInto(sub.id, child.id)
    }
    const notes = liveNotes(fromId)
    const base = Date.now()
    for (let i = notes.length - 1; i >= 0; i--) {
      const t = notes[i]
      const stamp = base + (notes.length - i)
      const n = createNote({
        title: fill(t.title, cleanName).trim(),
        text: fill(t.text, cleanName),
        tags: [...t.tags],
        lang: t.lang,
        collectionId: toId,
        created: stamp,
        updated: stamp,
      })
      if (fromId === templateId && i === 0) first = n.id
    }
  }
  copyInto(set.id, root.id)
  setView({ kind: 'collection', id: root.id })
  return first
}

/** Відкриває діалог «Нова з шаблону» для створення в теки parentId */
export function openTemplatePicker(parentId: string | null) {
  ensureTemplates()
  picker.req = { parentId }
}

// ---------- Свої шаблони ----------

/** Зберігає копію нотатки як шаблон */
export function saveNoteAsTemplate(noteId: string) {
  const n = app.notes.find((x) => x.id === noteId)
  if (!n) return
  ensureTemplates()
  createNote({ title: n.title, text: n.text, tags: [...n.tags], lang: n.lang, collectionId: TEMPLATES_ID })
  notify(tt('Збережено в шаблони: «{n}»', { n: n.title || tt('Без назви') }))
}

/** Зберігає теку з усім вмістом як набір шаблонів */
export function saveCollectionAsTemplate(colId: string) {
  const col = app.collections.find((c) => c.id === colId)
  if (!col) return
  ensureTemplates()
  const copy = (fromId: string, toId: string) => {
    for (const n of app.notes.filter((x) => x.deletedAt === null && x.collectionId === fromId).sort((a, b) => a.created - b.created)) {
      createNote({ title: n.title, text: n.text, tags: [...n.tags], lang: n.lang, collectionId: toId })
    }
    for (const sub of app.collections.filter((c) => c.parentId === fromId)) {
      const child = createCollection(sub.name, toId)
      if (child) copy(sub.id, child.id)
    }
  }
  const set = createCollection(col.name, TEMPLATES_ID)
  if (!set) return
  copy(col.id, set.id)
  notify(tt('Збережено набір шаблонів «{name}»', { name: col.name }))
}

/** Переходить до теки «Шаблони», щоб змінити чи видалити шаблони як звичайні нотатки */
export function manageTemplates() {
  ensureTemplates()
  picker.req = null
  setView({ kind: 'collection', id: TEMPLATES_ID })
}
