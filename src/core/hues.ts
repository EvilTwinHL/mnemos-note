import { tt } from './i18n'
// Палітра кольорів тек з дизайн-системи (світла «Папір» / темна «Чорнило»).
// У нотатці зберігається світлий колір (hex); у темній темі показуємо його темний відповідник.

export const HUES = [
  { name: tt('Бурштин'), light: '#D9954A', dark: '#E3AE72' },
  { name: tt('Корал'), light: '#D4786A', dark: '#E59A8D' },
  { name: tt('Малина'), light: '#C46A94', dark: '#D98FB3' },
  { name: tt('Фіалка'), light: '#8F7BD6', dark: '#AE9FE6' },
  { name: tt('Небо'), light: '#5E8FD6', dark: '#86AEE8' },
  { name: tt('Бірюза'), light: '#4AA39B', dark: '#6FC0B8' },
  { name: tt('Мох'), light: '#6F9A5F', dark: '#98BC86' },
  { name: tt('Пісок'), light: '#B09A66', dark: '#CDB88A' },
  { name: tt('Червоний'), light: '#D0524B', dark: '#E8827B' },
  { name: tt('Помаранч'), light: '#E0792E', dark: '#EE9B5C' },
  { name: tt('Лимон'), light: '#CFAE2A', dark: '#E4CA58' },
  { name: tt('Лайм'), light: '#8DB43C', dark: '#B0D16A' },
  { name: tt('Смарагд'), light: '#3E9B6B', dark: '#66BC8E' },
  { name: tt('Морська хвиля'), light: '#2F9DB0', dark: '#5CBFD0' },
  { name: tt('Лазур'), light: '#3F7FD9', dark: '#70A2EA' },
  { name: tt('Індиго'), light: '#5A5FCF', dark: '#8388E3' },
  { name: tt('Пурпур'), light: '#A55BC9', dark: '#C186DE' },
  { name: tt('Рожевий'), light: '#DE6FA6', dark: '#EE98C3' },
  { name: tt('Шоколад'), light: '#9A6B4F', dark: '#BC917A' },
  { name: tt('Графіт'), light: '#5E6672', dark: '#8E96A3' },
] as const

const DEFAULT_LIGHT = '#8E8B82'
const DEFAULT_DARK = '#9A978D'

/** Колір для показу: темний відповідник у темній темі, стандартний сірий без вибору */
export function hueFor(color: string | undefined, dark: boolean): string {
  if (!color) return dark ? DEFAULT_DARK : DEFAULT_LIGHT
  if (!dark) return color
  return HUES.find((h) => h.light.toLowerCase() === color.toLowerCase())?.dark ?? color
}
