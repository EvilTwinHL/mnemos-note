// Стан вікон щоденника (подія, вибір нотатки, прикріплення) і вибраний вигляд календаря
import type { DiaryEvent } from './events'

export type DiaryView = 'day' | 'week' | 'month'

const KEY = 'mynote.diary.view'
function loadView(): DiaryView {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'day' || v === 'week' || v === 'month') return v
  } catch {
    /* ігноруємо */
  }
  return 'day'
}

const SOON_KEY = 'mynote.diary.soonDays'
function loadSoon(): number {
  try {
    const n = Number(localStorage.getItem(SOON_KEY))
    if ([1, 2, 3, 7, 14].includes(n)) return n
  } catch {
    /* ігноруємо */
  }
  return 2
}

export const diaryUi = $state({
  /** Перше налаштування: у параметрах щоденника показуємо вітання */
  welcome: false,
  /** Лічильник: збільшення повертає календар на сьогодні (команда «Щоденник: сьогодні») */
  todayTick: 0,
  /** На скільки днів уперед показувати «Найближчі події» */
  soonDays: loadSoon(),
  /** Вигляд календаря: день, тиждень, місяць */
  view: loadView() as DiaryView,
  /** Подія у вікні: noteId де вона зберігається (порожньо для нової), iso день, view: показ без редагування */
  event: null as null | { noteId?: string; ev: DiaryEvent; iso: string; isNew: boolean; view?: boolean; ext?: { name: string } },
  /** Вибір нотатки: що зробити з обраною */
  pick: null as null | { title: string; onPick: (id: string) => void },
  /** Прикріплення нотатки до дня: id нотатки */
  attach: null as string | null,
})

export function setSoonDays(n: number) {
  diaryUi.soonDays = n
  try {
    localStorage.setItem(SOON_KEY, String(n))
  } catch {
    /* ігноруємо */
  }
}

export function setDiaryView(v: DiaryView) {
  diaryUi.view = v
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* ігноруємо */
  }
}

/** Відкриває вікно події в режимі перегляду (з кнопкою «Редагувати») */
export function viewEvent(noteId: string, ev: DiaryEvent, iso: string) {
  diaryUi.event = { noteId, ev: JSON.parse(JSON.stringify(ev)), iso, isNew: false, view: true }
}
