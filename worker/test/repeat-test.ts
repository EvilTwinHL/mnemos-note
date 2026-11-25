// Перевірка повторів подій: кожні N днів/тижнів/місяців/років, дні тижня, кінець за датою чи кількістю.
// Запуск: npx tsx worker/test/repeat-test.ts
import './uk-env'
import { applyPreset, describeRepeat, matches, parseIso, presetOf, type RepeatRule } from '../../src/modules/diary/repeat'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}
/** Дати з 2026-11-01 до 2027-02-28, на які випадає повтор (від початку source) */
function days(source: string, rule: RepeatRule, to = '2027-02-28'): string[] {
  const out: string[] = []
  const src = parseIso(source)
  for (let d = new Date(src.getFullYear(), src.getMonth(), src.getDate() + 1); d <= parseIso(to); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (matches(rule, src, d)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  }
  return out
}

check('щодня', days('2026-11-02', { repeat: 'daily' }, '2026-11-05').join() === '2026-11-03,2026-11-04,2026-11-05')
check('через день (кожні 2 дні)', days('2026-11-02', { repeat: 'daily', every: 2 }, '2026-11-09').join() === '2026-11-04,2026-11-06,2026-11-08')
check('кожні 3 дні', days('2026-11-01', { repeat: 'daily', every: 3 }, '2026-11-10').join() === '2026-11-04,2026-11-07,2026-11-10')
check('щотижня в той самий день', days('2026-11-02', { repeat: 'weekly' }, '2026-11-30').join() === '2026-11-09,2026-11-16,2026-11-23,2026-11-30')
check('раз на два тижні', days('2026-11-02', { repeat: 'weekly', every: 2 }, '2026-12-14').join() === '2026-11-16,2026-11-30,2026-12-14')
check('раз на три тижні', days('2026-11-02', { repeat: 'weekly', every: 3 }, '2026-12-31').join() === '2026-11-23,2026-12-14')
// 2026-11-02 понеділок: у будні
check('у будні (пн–пт)', days('2026-11-02', { repeat: 'weekly', weekdays: [0, 1, 2, 3, 4] }, '2026-11-10').join() === '2026-11-03,2026-11-04,2026-11-05,2026-11-06,2026-11-09,2026-11-10')
check('пн і ср щотижня', days('2026-11-02', { repeat: 'weekly', weekdays: [0, 2] }, '2026-11-12').join() === '2026-11-04,2026-11-09,2026-11-11')
check('пн і ср раз на два тижні', days('2026-11-02', { repeat: 'weekly', every: 2, weekdays: [0, 2] }, '2026-11-30').join() === '2026-11-04,2026-11-16,2026-11-18,2026-11-30', days('2026-11-02', { repeat: 'weekly', every: 2, weekdays: [0, 2] }, '2026-11-30').join())
check('щомісяця', days('2026-11-15', { repeat: 'monthly' }, '2027-02-28').join() === '2026-12-15,2027-01-15,2027-02-15')
check('щомісяця 31-го: у коротші місяці на останній день', days('2026-12-31', { repeat: 'monthly' }, '2027-04-30').join() === '2027-01-31,2027-02-28,2027-03-31,2027-04-30')
check('раз на два місяці', days('2026-11-15', { repeat: 'monthly', every: 2 }, '2027-05-31').join() === '2027-01-15,2027-03-15,2027-05-15')
check('щороку', days('2026-11-15', { repeat: 'yearly' }, '2029-12-31').join() === '2027-11-15,2028-11-15,2029-11-15')
check('29 лютого: у невисокосні роки 28-го', days('2028-02-29', { repeat: 'yearly' }, '2030-12-31').join() === '2029-02-28,2030-02-28')
check('раз на два роки', days('2026-11-15', { repeat: 'yearly', every: 2 }, '2032-12-31').join() === '2028-11-15,2030-11-15,2032-11-15')
check('до дати включно', days('2026-11-02', { repeat: 'daily', until: '2026-11-04' }, '2026-11-30').join() === '2026-11-03,2026-11-04')
check('усього 3 рази (разом із першою)', days('2026-11-02', { repeat: 'daily', count: 3 }, '2026-11-30').join() === '2026-11-03,2026-11-04')
check('усього 4 рази щотижня', days('2026-11-02', { repeat: 'weekly', count: 4 }, '2027-02-28').join() === '2026-11-09,2026-11-16,2026-11-23')
check('першого дня повтору немає', !matches({ repeat: 'daily' }, parseIso('2026-11-02'), parseIso('2026-11-02')))
check('минуле не повторюється', !matches({ repeat: 'daily' }, parseIso('2026-11-02'), parseIso('2026-11-01')))

// готові варіанти й опис
check('presetOf: щодня', presetOf({ repeat: 'daily' }) === 'daily')
check('presetOf: будні', presetOf({ repeat: 'weekly', weekdays: [0, 1, 2, 3, 4] }) === 'weekdays')
check('presetOf: раз на два тижні', presetOf({ repeat: 'weekly', every: 2 }) === 'biweekly')
check('presetOf: кожні 3 дні це власний', presetOf({ repeat: 'daily', every: 3 }) === 'custom')
const r: RepeatRule = {}
applyPreset(r, 'biweekly')
check('applyPreset: biweekly', r.repeat === 'weekly' && r.every === 2)
applyPreset(r, 'none')
check('applyPreset: none очищає', !r.repeat && !r.every)
check('опис: щотижня', describeRepeat({ repeat: 'weekly' }) === 'Щотижня')
check('опис: раз на 2 тижні', describeRepeat({ repeat: 'weekly', every: 2 }) === 'Раз на 2 тижні')
check('опис: дні тижня', describeRepeat({ repeat: 'weekly', weekdays: [2, 0] }) === 'Щотижня: пн, ср')
check('опис: кожні 3 дні до дати', describeRepeat({ repeat: 'daily', every: 3, until: '2027-01-31' }) === 'Раз на 3 дні, до 31.01.2027', describeRepeat({ repeat: 'daily', every: 3, until: '2027-01-31' }))
check('опис: 5 місяців', describeRepeat({ repeat: 'monthly', every: 5 }) === 'Раз на 5 місяців')
check('опис: усього 4 рази', describeRepeat({ repeat: 'daily', count: 4 }) === 'Щодня, усього 4 рази')

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
