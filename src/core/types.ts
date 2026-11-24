export const INBOX_ID = 'inbox'
/** Службова тека «Шаблони»: її нотатки й підтеки є шаблонами для нових нотаток */
export const TEMPLATES_ID = 'templates'
/** Службова прихована тека: у ній лежать визначення тегів (колір, теги без нотаток). Синхронізується як тека. */
export const TAGS_ID = '__tags'
/** Службова прихована тека: у ній лежать групи подій календаря (назва, колір). Синхронізується як тека. */
export const DGROUPS_ID = '__dgroups'

/** Службові теки не можна видалити, перемістити чи перейменувати */
export const isSystemCollection = (id: string): boolean => id === INBOX_ID || id === TEMPLATES_ID || id === TAGS_ID || id === DGROUPS_ID

export interface Note {
  id: string
  title: string
  /** Markdown, зберігається одним шматком */
  text: string
  /** Стан CRDT тексту (base64): за ним одночасні правки з різних пристроїв зливаються без втрат */
  ystate?: string
  created: number
  updated: number
  /** Посилання або назва месенджера, звідки взято текст */
  source: string
  tags: string[]
  collectionId: string
  lang: string
  /** Закріплена: завжди зверху списку, яке б не було сортування */
  pinned: boolean
  /** Улюблена: потрапляє в розділ «Улюблені» бічної панелі */
  fav?: boolean
  /** Значок нотатки перед назвою: емодзі або l:Назва (значок Lucide) */
  icon?: string
  archived: boolean
  /** Час переміщення в корзину; null — нотатка не видалена */
  deletedAt: number | null
  /** Дані модулів: meta[idМодуля] — власний простір кожного модуля */
  meta: Record<string, unknown>
}

export interface Collection {
  id: string
  name: string
  /** null — коренева тека */
  parentId: string | null
  /** Колір папки (hex); порожньо — стандартний */
  color?: string
  /** Значок теки: емодзі (як є) або вбудований значок у вигляді `l:ІмяЗначка`; порожньо — звичайна папка */
  icon?: string
  /** Ручний порядок серед сусідніх тек; без нього теки йдуть за назвою після впорядкованих */
  order?: number
  created: number
  /** Час останньої зміни (потрібен синхронізації); для старих тек немає, тоді діє created */
  updated?: number
  /** Розумна папка: замість власних нотаток показує результат цього пошуку (#тег, тека:…, змінено:7д…) */
  smart?: string
}

export type View =
  | { kind: 'all' | 'fav' | 'archive' | 'trash' }
  | { kind: 'collection'; id: string }

/** Нотатка лише на цьому пристрої: на сервер не надсилається й з нього не оновлюється */
export const isLocalOnly = (n: Note): boolean => n.meta?.localOnly === true
