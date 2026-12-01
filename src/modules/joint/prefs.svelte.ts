// «Спільні»: мова, тема й міста. Це налаштування пристрою (у людини за посиланням зберігаються лише вони).
// Мови тут свої, бо сторінка гостя має ще й турецьку, а застосунок поки лише українську та англійську.
import { lang as appLang } from '../../core/i18n'
import type { City } from '../diary/weather.svelte'

export type JointLang = 'uk' | 'tr' | 'en'
export type JointTheme = 'auto' | 'light' | 'dark'

export const LANGUAGES: { key: JointLang; label: string }[] = [
  { key: 'uk', label: 'Українська' },
  { key: 'tr', label: 'Türkçe' },
  { key: 'en', label: 'English' },
]
export const LOCALES: Record<JointLang, string> = { uk: 'uk-UA', tr: 'tr-TR', en: 'en-GB' }

const KEY = 'mynote.joint.prefs'

function load(): { lang?: JointLang; theme?: JointTheme; cities?: City[] } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

/** Міста з налаштувань щоденника: власникові не треба вводити їх удруге */
function diaryCities(): City[] {
  try {
    const v = JSON.parse(localStorage.getItem('mynote.diary.header') ?? '{}')
    return [v.city, v.second ? v.city2 : null].filter((c): c is City => !!c && typeof c.lat === 'number' && typeof c.lon === 'number')
  } catch {
    return []
  }
}

const saved = load()
const nav = typeof navigator !== 'undefined' ? (navigator.language || '').toLowerCase() : ''

export const prefs = $state({
  /** Мова сторінки гостя; власник бачить мовою застосунку */
  lang: (saved.lang ?? (nav.startsWith('tr') ? 'tr' : appLang)) as JointLang,
  theme: (saved.theme ?? 'auto') as JointTheme,
  cities: (Array.isArray(saved.cities) ? saved.cities : diaryCities()).slice(0, 2),
  /** Чи це сторінка гостя */
  guest: false,
})

export const uiLang = (): JointLang => (prefs.guest ? prefs.lang : appLang)
export const locale = (): string => LOCALES[uiLang()]

export function savePrefs() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ lang: prefs.lang, theme: prefs.theme, cities: prefs.cities }))
  } catch {
    /* сховище може бути недоступним */
  }
}

/** Тема сторінки гостя (у власника тему задає застосунок) */
export function applyTheme() {
  if (!prefs.guest) return
  if (prefs.theme === 'auto') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = prefs.theme
  document.documentElement.lang = prefs.lang
}
