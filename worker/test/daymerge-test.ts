// Одночасні зміни однієї сторінки щоденника на двох пристроях нічого не гублять. Запуск: npx tsx worker/test/daymerge-test.ts
import { logDayChanges, mergeDay, sameDay, type DayData } from '../../src/core/daymerge'
import { mergeNote } from '../src/merge'

let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}
const ev = (id: string, title = id) => ({ id, title })
const base: DayData = { events: [ev('a')], attached: [] }
const edit = (from: DayData, change: Partial<DayData>, at: number) => logDayChanges(from, { ...from, ...change }, at)
const ids = (d?: DayData) => (d?.events ?? []).map((e) => e.id).sort().join()

const phone = edit(base, { events: [ev('a'), ev('b')], habits: ['sport'], mood: 4 }, 100)
// Комп'ютер зі старою копією лише дописав погоду пізніше
const pc: DayData = { ...base, header: { usd: 41 } }
let m = mergeDay(pc, phone)!
check('подія з телефона не зникає через погоду з комп’ютера', ids(m) === 'a,b' && m.mood === 4 && m.habits?.join() === 'sport' && m.header?.usd === 41, m)
const both = mergeDay(edit(base, { events: [ev('a'), ev('c')] }, 200), phone)!
check('нові події з обох боків', ids(both) === 'a,b,c', both)
const removed = edit(phone, { events: [ev('b')] }, 300)
check('видалення не повертається зі старої копії', ids(mergeDay(phone, removed)) === 'b' && ids(mergeDay(removed, phone)) === 'b' && ids(mergeDay(pc, removed)) === 'b')
const renamed = edit(phone, { events: [ev('a', 'нова назва'), ev('b')] }, 400)
check('перемагає новіша правка події, а не новіша сторінка', mergeDay(phone, renamed)!.events![0].title === 'нова назва')
const unchecked = edit(phone, { habits: [], mood: undefined }, 500)
const again = edit(unchecked, { habits: ['sport'] }, 600)
check('звичка: зняли й поставили знову', mergeDay(again, unchecked)!.habits?.join() === 'sport' && mergeDay(unchecked, phone)!.habits?.length === 0 && mergeDay(phone, unchecked)!.mood === undefined)
check('порядок не вважається зміною', sameDay({ events: [ev('a'), ev('b')] }, { events: [ev('b'), ev('a')], attached: [] }))
check('злиття стале', sameDay(mergeDay(m, phone), m) && sameDay(mergeDay(phone, pc), mergeDay(pc, phone)))

const note = (diary: DayData, updated: number) => ({ id: 'diary-2026-11-28', title: 't', text: '', created: 1, updated, meta: { diary } })
const server = mergeNote(note(phone, 100), note(pc, 900))!
check('сервер: новіша стара копія не стирає подію', ids((server.meta as { diary: DayData }).diary) === 'a,b', server)
const late = mergeNote(note(pc, 900), note(phone, 100))
check('сервер: спізніла правка теж потрапляє', !!late && ids((late.meta as { diary: DayData }).diary) === 'a,b', late)
check('сервер: нічого нового, нічого не пишеться', mergeNote(note(phone, 100), note(phone, 100)) === null)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
