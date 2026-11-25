// Перевірка розбору календаря .ics (Apple Календар): час, зони, повтори, винятки, нагадування.
// Запуск: npx tsx worker/test/ics-test.ts
import './uk-env'
import { icsUrl, parseIcs } from '../../src/modules/diary/ics'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}
const Z = 'Europe/Kyiv'
const cal = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body}END:VCALENDAR\r\n`
const ev = (lines: string[]) => `BEGIN:VEVENT\r\n${lines.join('\r\n')}\r\nEND:VEVENT\r\n`
const one = (lines: string[]) => parseIcs(cal(ev(lines)), { localZone: Z })[0]

// UTC → місцевий (зима: Київ UTC+2)
let e = one(['UID:a1', 'SUMMARY:Нарада', 'DTSTART:20261124T120000Z', 'DTEND:20261124T130000Z'])
check('UTC → Київ: 12:00Z = 14:00', e.date === '2026-11-24' && e.start === '14:00' && e.end === '15:00', JSON.stringify(e))
// літо: UTC+3
e = one(['UID:a2', 'SUMMARY:Літо', 'DTSTART:20260715T120000Z'])
check('UTC → Київ влітку: 12:00Z = 15:00', e.start === '15:00', JSON.stringify(e))
// зона події
e = one(['UID:a3', 'SUMMARY:Нью-Йорк', 'DTSTART;TZID=America/New_York:20261124T090000', 'DTEND;TZID=America/New_York:20261124T100000'])
check('TZID Нью-Йорк 09:00 = 16:00 у Києві', e.start === '16:00' && e.end === '17:00', JSON.stringify(e))
// перехід через північ
e = one(['UID:a4', 'SUMMARY:Пізно', 'DTSTART:20261124T223000Z'])
check('перехід через північ: 22:30Z = 00:30 наступного дня', e.date === '2026-11-25' && e.start === '00:30', JSON.stringify(e))
// плаваючий час
e = one(['UID:a5', 'SUMMARY:Плаваючий', 'DTSTART:20261124T083000'])
check('плаваючий час лишається як є', e.date === '2026-11-24' && e.start === '08:30', JSON.stringify(e))
// на весь день
e = one(['UID:a6', 'SUMMARY:Свято', 'DTSTART;VALUE=DATE:20261201', 'DTEND;VALUE=DATE:20261202'])
check('подія на весь день', e.date === '2026-12-01' && !e.start, JSON.stringify(e))
// багатоденна
const multi = parseIcs(cal(ev(['UID:m1', 'SUMMARY:Відпустка', 'DTSTART;VALUE=DATE:20261220', 'DTEND;VALUE=DATE:20261223'])), { localZone: Z })
check('кілька днів: окрема подія на кожен день', multi.length === 3 && multi[2].date === '2026-12-22' && multi[2].title.includes('день 3/3'), JSON.stringify(multi.map((m) => m.date)))
// екранування й складання рядків
e = one(['UID:a7', 'SUMMARY:Обід\\, з Іваном', 'DESCRIPTION:Рядок 1\\nРядок 2 довгий\r\n  продовження', 'LOCATION:Ресторан «Лаванда»\\; центр', 'DTSTART:20261124T100000Z'])
check('екранування й складені рядки', e.title === 'Обід, з Іваном' && e.desc === 'Рядок 1\nРядок 2 довгий продовження' && e.place === 'Ресторан «Лаванда»; центр', JSON.stringify(e))
// повтори
e = one(['UID:r1', 'SUMMARY:Щотижня', 'DTSTART:20261124T080000Z', 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;COUNT=6'])
check('RRULE: раз на два тижні, вт і чт, 6 разів', e.repeat === 'weekly' && e.every === 2 && e.weekdays?.join() === '1,3' && e.count === 6, JSON.stringify(e))
e = one(['UID:r2', 'SUMMARY:Місяць', 'DTSTART;VALUE=DATE:20261115', 'RRULE:FREQ=MONTHLY;UNTIL=20271231T235959Z'])
check('RRULE: щомісяця до дати', e.repeat === 'monthly' && e.until === '2027-12-31' && !e.partial, JSON.stringify(e))
e = one(['UID:r3', 'SUMMARY:Складний', 'DTSTART:20261124T080000Z', 'RRULE:FREQ=MONTHLY;BYDAY=2TU'])
check('складний повтор (другий вівторок): береться лише перша подія', e.partial === true && !e.repeat, JSON.stringify(e))
e = one(['UID:r4', 'SUMMARY:День народження', 'DTSTART;VALUE=DATE:20260301', 'RRULE:FREQ=YEARLY'])
check('RRULE: щороку', e.repeat === 'yearly', JSON.stringify(e))
// винятки й перенесення
const exc = parseIcs(
  cal(
    ev(['UID:x1', 'SUMMARY:Щотижня', 'DTSTART:20261124T080000Z', 'RRULE:FREQ=WEEKLY', 'EXDATE:20261201T080000Z']) +
      ev(['UID:x1', 'SUMMARY:Перенесена', 'RECURRENCE-ID:20261208T080000Z', 'DTSTART:20261208T120000Z']),
  ),
  { localZone: Z },
)
const master = exc.find((x) => x.uid === 'x1')!
const moved = exc.find((x) => x.uid.startsWith('x1@'))!
check('EXDATE записано як виняток', master.exdates.includes('2026-12-01'), JSON.stringify(master))
check('перенесений екземпляр: оригінал прибрано, нова подія додана', master.exdates.includes('2026-12-08') && moved.title === 'Перенесена' && moved.start === '14:00' && !moved.repeat, JSON.stringify(exc))
// нагадування
e = one(['UID:v1', 'SUMMARY:З нагадуванням', 'DTSTART:20261124T080000Z', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15M', 'END:VALARM'])
check('VALARM: нагадування за 15 хвилин', e.remind === 15, JSON.stringify(e))
e = one(['UID:v2', 'SUMMARY:За день', 'DTSTART;VALUE=DATE:20261124', 'BEGIN:VALARM', 'TRIGGER:-P1D', 'END:VALARM'])
check('VALARM: за день', e.remind === 1440, JSON.stringify(e))
// скасована подія
check('скасовані події пропускаються', parseIcs(cal(ev(['UID:c1', 'SUMMARY:X', 'STATUS:CANCELLED', 'DTSTART:20261124T080000Z'])), { localZone: Z }).length === 0)
// адреса
check('webcal → https', icsUrl(' webcal://p12-caldav.icloud.com/published/2/abc ') === 'https://p12-caldav.icloud.com/published/2/abc')

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
