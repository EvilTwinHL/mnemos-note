// Сторінки щоденника зберігаються з назвою «2026-11-25, середа» (за нею їх знаходить календар і впорядковує список),
// а людині показуємо звичний порядок: день, місяць, рік.
import { lang, LOCALE } from './i18n'

export const showDayTitle = (title: string): string => {
  // День тижня записаний мовою пристрою, що створив сторінку: показуємо своєю
  const m = /^(\d{4})-(\d{2})-(\d{2}), (\p{L}+(?:'\p{L}+)?|п’ятниця)$/u.exec(title)
  if (m) {
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    const weekday = (locale: string) => date.toLocaleDateString(locale, { weekday: 'long' })
    if ([weekday('uk-UA'), weekday('en-GB')].includes(m[4])) title = `${m[1]}-${m[2]}-${m[3]}, ${weekday(LOCALE)}`
  }
  return title.replace(/^(\d{4})-(\d{2})-(\d{2})/, lang === 'uk' ? '$3.$2.$1' : '$3/$2/$1')
}
