// Переклад інтерфейсу. Ключ = текст українською (джерело), тож без перекладу завжди видно українською.
// Англійські рядки лежать у src/i18n/en.json. Мова змінюється з перезавантаженням сторінки
// (Налаштування → Вигляд → Мова), тому `tt()` можна викликати й на рівні модуля.
import en from '../i18n/en.json'

export type Lang = 'uk' | 'en'

const KEY = 'mynote.lang'

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'uk' || saved === 'en') return saved
  } catch {
    /* сховище може бути недоступним */
  }
  const nav = typeof navigator !== 'undefined' ? (navigator.language || '').toLowerCase() : ''
  return nav.startsWith('uk') ? 'uk' : 'en'
}

/** Поточна мова інтерфейсу (змінюється лише перезавантаженням) */
export const lang: Lang = detect()

/** Мова для Intl: дати, місяці, дні тижня; en-GB дає 24-годинний час */
export const LOCALE = lang === 'uk' ? 'uk-UA' : 'en-GB'

if (typeof document !== 'undefined') document.documentElement.lang = lang

const dict = en as Record<string, string>

/** Переклад з підстановкою: tt('Видалити «{name}»?', { name }) */
export function tt(key: string, params?: Record<string, string | number>): string {
  let s = lang === 'en' ? (dict[key] ?? key) : key
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
  return s
}

/** Зберігає мову й перезавантажує застосунок */
export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* ігноруємо */
  }
  location.reload()
}

/** Зберігає мову без перезавантаження (для синхронізації налаштувань) */
export function storeLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* ігноруємо */
  }
}

export const LANGS: { key: Lang; label: string }[] = [
  { key: 'uk', label: 'Українська' },
  { key: 'en', label: 'English' },
]
