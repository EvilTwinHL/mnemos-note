// «Спільні»: перевірка записів, злиття двох версій дня та злиття на сервері.
// Запуск: npx tsx worker/test/joint-test.ts
import { cleanItem, isIsoDay, listOf, mergeJoint, moveItems, putItem, sameJoint, type Item, type JointData } from '../../src/core/joint'
import { newsSince } from '../../src/modules/joint/news'
import news from '../../src/modules/joint/news.json'
import { mergeNote } from '../src/merge'
import { momentOf, nextDays, occurrences, remindAt } from '../../src/modules/joint/events'
import { loansOf, planOf } from '../../src/modules/joint/loan'
import { deriveMissing, findSuspect, parseScaleText } from '../../src/modules/joint/ocr'
import { boughtIndex, buysOf, listDays, paidFor } from '../../src/modules/joint/buys'
import { csvOf, deadlineOf, goalDay, heightOf, periodsOf, ratePerWeek, rangeOf, readWTrack, statsOf, trendOf, weekdaysOf, weighsOf } from '../../src/modules/joint/weight'
import { amountText, byCategory, entriesOf, lastSunday, nextIso, overview, parseAmount, positionOf, snapshots, totalsOf, updateDue } from '../../src/modules/joint/fin'

let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}
const item = (id: string, over: Partial<Item> = {}): Item => ({ id, kind: 'task', text: id, by: 'o', created: 1, t: 1, ...over })

check('порожній чи чужий запис не приймається', cleanItem(item('aaaa', { text: ' ' })) === null && cleanItem(item('aaaa', { kind: 'x' as never })) === null && cleanItem(item('../x')) === null)
check('зайві поля відкидаються', !('evil' in cleanItem({ ...item('aaaa'), evil: 1 })!))
check('час лише у вигляді 18:30', cleanItem(item('aaaa', { time: '25:00' }))!.time === undefined && cleanItem(item('aaaa', { time: '08:05' }))!.time === '08:05')
check('дати', isIsoDay('2026-02-28') && !isIsoDay('2026-02-30') && !isIsoDay('30.11.2026'))

const base: JointData = { items: [item('aaaa'), item('bbbb', { created: 2 })] }
const mine = { items: [item('aaaa', { done: true, doneBy: 'o', t: 5 }), item('bbbb', { created: 2 }), item('cccc', { created: 3, t: 3 })] }
const theirs = { items: [item('aaaa'), item('bbbb', { created: 2, del: true, t: 6 }), item('dddd', { created: 4, t: 4, by: 'g' })] }
const merged = mergeJoint(mine, theirs)
check('обидві зміни лишаються', merged.items.map((i) => i.id).join() === 'aaaa,bbbb,cccc,dddd' && !!merged.items[0].done && !!merged.items[1].del, merged)
check('порядок аргументів не важить', sameJoint(merged, mergeJoint(theirs, mine)))
check('видалене не повертається', sameJoint(merged, mergeJoint(merged, base)) && listOf(merged.items, 'task').length === 3)
check('новіші імена перемагають', mergeJoint({ items: [], names: { o: 'A', g: 'B', t: 1 } }, { items: [], names: { o: 'C', g: 'D', t: 2 } }).names?.o === 'C')
check('події за часом', listOf([item('aaaa', { kind: 'event', time: '19:00' }), item('bbbb', { kind: 'event', time: '09:00' })], 'event')[0].id === 'bbbb')

const added = putItem(base, item('eeee', { by: 'o', t: 0, created: 0 }), 'g', 100)!
check('гість пише від свого імені й часом сервера', added.items[2].by === 'g' && added.items[2].t === 100 && added.items[2].created === 100)
const ticked = putItem(base, { ...base.items[0], done: true, by: 'g' }, 'g', 100)!
check('позначка гостя: автор той самий, виконав гість', ticked.items[0].by === 'o' && ticked.items[0].doneBy === 'g')
check('вид запису не міняється', putItem(base, item('aaaa', { kind: 'shop' }), 'g', 100) === null)

const note = (items: Item[], updated: number) => ({ id: 'joint-day-2026-11-30', title: '2026-11-30', text: '', created: 1, updated, meta: { joint: { items } } })
const stored = note([item('aaaa', { t: 10 })], 10)
const late = note([item('bbbb', { t: 5, created: 5 })], 5)
const out = mergeNote(stored, late)
check('сервер зливає навіть давнішу версію', (out?.meta as { joint: JointData }).joint.items.length === 2, out)
check('без нового нічого не пише', mergeNote(stored, note([item('aaaa', { t: 10 })], 9)) === null)

const ev = cleanItem(item('evev', { kind: 'event', time: '10:00', end: '11:30', repeat: 'weekly', every: 2, weekdays: [4, 0, 0, 9], until: '2027-01-01', remind: 15, color: 'red', etype: 'birthday', place: 'Дім' }))!
check('поля події як у щоденнику', ev.end === '11:30' && ev.repeat === 'weekly' && ev.every === 2 && ev.weekdays?.join() === '0,4' && ev.until === '2027-01-01' && ev.remind === 15 && !ev.color && ev.etype === 'birthday' && ev.place === 'Дім', ev)
check('повтор лише в подій', cleanItem(item('tttt', { repeat: 'daily' }))!.repeat === undefined)
const rich = cleanItem(item('dddd', { kind: 'menu', alt: 'Köfte', emoji: '🍽️', imgs: ['jf-abcdefghij12', '../etc', 'plain-file-id'] }))!
check('друга мова, смайл і лише свої фото', rich.alt === 'Köfte' && rich.emoji === '🍽️' && rich.imgs?.join() === 'jf-abcdefghij12', rich)

const week = { '2026-11-30': [item('wkly', { kind: 'event', time: '18:00', repeat: 'weekly', remind: 30 })], '2026-12-07': [item('once', { kind: 'event' })] }
const found = occurrences(week, '2026-12-01', '2026-12-14')
check('повтор показується в наступні тижні', found.get('2026-12-07')?.map((o) => o.ev.id).join() === 'once,wkly' && found.get('2026-12-14')?.[0].source === '2026-11-30' && !found.has('2026-12-08'), [...found.keys()])
check('нагадування за пів години', new Date(remindAt(found.get('2026-12-14')![0])!).getHours() === 17 && new Date(remindAt(found.get('2026-12-14')![0])!).getMinutes() === 30)

check('21:00 у Стамбулі це 20:00 у Львові взимку', momentOf('2026-12-01', '21:00', 'Europe/Istanbul') === Date.UTC(2026, 11, 1, 18) && momentOf('2026-12-01', '20:00', 'Europe/Kyiv') === Date.UTC(2026, 11, 1, 18))
check('улітку різниці немає', momentOf('2027-07-01', '21:00', 'Europe/Istanbul') === momentOf('2027-07-01', '21:00', 'Europe/Kyiv'))
const zoned = occurrences({ '2026-12-01': [item('zzzz', { kind: 'event', time: '21:00', tz: 'Europe/Istanbul' })] }, '2026-11-30', '2026-12-02')
const shown = [...zoned.values()][0][0]
check('кожен бачить свій місцевий час', shown.time === new Date(Date.UTC(2026, 11, 1, 18)).toTimeString().slice(0, 5), shown)
check('пояс зберігається лише з часом і лише правильний', cleanItem(item('evtz', { kind: 'event', time: '10:00', tz: 'Europe/Istanbul' }))!.tz === 'Europe/Istanbul' && !cleanItem(item('evtz', { kind: 'event', tz: 'Europe/Istanbul' }))!.tz && !cleanItem(item('evtz', { kind: 'event', time: '10:00', tz: '<x>' }))!.tz)
check('спільні міста зливаються', mergeJoint({ items: [], cities: { list: [], t: 1 } }, { items: [], cities: { list: [{ name: 'Lviv', lat: 1, lon: 2 }], t: 2 } }).cities?.list.length === 1)

const rows = [item('r1aa', { created: 10 }), item('r2aa', { created: 20 }), item('r3aa', { created: 30 })]
const apply = (list: Item[], changed: Item[]) => listOf(list.map((x) => changed.find((c) => c.id === x.id) ?? x), 'task').map((x) => x.id).join()
check('пересунути вниз і вгору', apply(rows, moveItems(rows, 0, 2)) === 'r2aa,r3aa,r1aa' && apply(rows, moveItems(rows, 2, 0)) === 'r3aa,r1aa,r2aa')
check('між двома змінюється лише один запис', moveItems(rows, 2, 1).length === 1 && apply(rows, moveItems(rows, 2, 1)) === 'r1aa,r3aa,r2aa')
const same = [item('s1aa'), item('s2aa'), item('s3aa')]
check('однаковий час створення теж переставляється', apply(same, moveItems(same, 2, 0)) === 's3aa,s1aa,s2aa', moveItems(same, 2, 0))
check('місце зберігається', cleanItem(item('oooo', { order: 5.5 }))!.order === 5.5 && cleanItem(item('oooo', { order: NaN }))!.order === undefined)
const dayEvents = (list: Item[]) => occurrences({ '2026-12-01': list }, '2026-12-01', '2026-12-01').get('2026-12-01')!.map((o) => o.ev.id).join()
check('переставлені вручну події тримають порядок, нова стає за часом', dayEvents([item('late', { kind: 'event', time: '18:00', order: 1 }), item('soon', { kind: 'event', time: '09:00', order: 2 })]) === 'late,soon' && dayEvents([item('nine', { kind: 'event', time: '09:00' }), item('noon', { kind: 'event', time: '12:00' })]) === 'nine,noon' && dayEvents([item('late', { kind: 'event', time: '18:00', order: 1 }), item('soon', { kind: 'event', time: '09:00', order: 2 }), item('newx', { kind: 'event', time: '08:00' })]) === 'newx,late,soon')

const source = item('mvmv', { by: 'o', created: 7, done: true, doneBy: 'o' })
const arrived = putItem({ items: [] }, { ...source, by: 'g' }, 'g', 100, source)!.items[0]
check('перенесений запис зберігає автора й виконавця', arrived.by === 'o' && arrived.doneBy === 'o' && arrived.created === 7, arrived)
const back = putItem({ items: [item('mvmv', { del: true, t: 200 })] }, source, 'g', 100)!.items[0]
check('повернення в той самий день оживляє запис', !back.del && back.t === 201, back)
check('новини лише новіші за поточну версію', newsSince(news, '0.48.4', 'tr').length === 6 && newsSince(news, news[0].version, 'en').length === 0 && newsSince('x', '0', 'uk').length === 0)
check('кожна новина є трьома мовами', news.every((n) => n.uk.length === n.tr.length && n.tr.length === n.en.length))

const made = item('logg', { by: 'o', created: 1e12 + 1, t: 1e12 + 1 })
const ticked1 = putItem({ items: [made] }, { ...made, done: true, more: 'прийде в четвер' }, 'g', 1e12 + 1000)!.items[0]
check('видно, хто відмітив і додав опис', ticked1.log?.map((d) => d.w + d.a).join() === 'gdone,gnote', ticked1.log)
const reread = putItem({ items: [ticked1] }, { ...ticked1, order: 5 }, 'o', 1e12 + 2000)!.items[0]
check('перестановка не є дією', reread.log?.length === 2 && reread.doneBy === 'g', reread)
const forged = putItem({ items: [made] }, { ...made, log: [{ w: 'o', a: 'done', t: 1 }] }, 'g', 1e12 + 3000)!.items[0]
check('надіслану історію не беремо', !forged.log, forged)
const both = mergeJoint({ items: [{ ...ticked1, t: 5 }] }, { items: [{ ...made, t: 9, text: 'нова', log: [{ w: 'o', a: 'edit', t: 1e12 + 4000 }] }] }).items[0]
check('злиття зберігає дії обох', both.log?.length === 3 && both.text === 'нова', both.log)

check('копії на наступні дні', nextDays('2026-12-04', 3, false).join() === '2026-12-05,2026-12-06,2026-12-07' && nextDays('2026-12-04', 3, true).join() === '2026-12-07,2026-12-08,2026-12-09' && nextDays('2026-12-31', 1, false)[0] === '2027-01-01')

// ---------- Фінанси ----------
const mon = (id: string, over: Partial<Item> = {}): Item => ({ id, kind: 'money', text: id, by: 'o', created: 1, t: 1, amount: 1000, cur: 'TRY', flow: 'out', ...over })
check('сума з комою й пробілами', parseAmount('1 234,56') === 123456 && parseAmount('12') === 1200 && parseAmount('0,5') === 50)
check('погана сума відкидається', parseAmount('') === null && parseAmount('abc') === null && parseAmount('-5') === null && parseAmount('0') === null && parseAmount('1,234') === null)
check('сума для поля', amountText(123456) === '1234.56' && amountText(1200) === '12')
check('запис-гроші очищається', cleanItem(mon('m001'))?.amount === 1000 && cleanItem(mon('m002', { amount: 0 })) === null && cleanItem(mon('m003', { amount: 1.5 })) === null && cleanItem(mon('m004', { amount: -5 })) === null)
check('валюта й напрям', cleanItem(mon('m005', { cur: 'eur' } as Partial<Item>))?.cur === 'TRY' && cleanItem(mon('m006', { cur: 'EUR', flow: 'in' }))?.flow === 'in' && cleanItem(mon('m007', { flow: 'x' as 'in' }))?.flow === 'out')
check('початковий стан з мінусом на рахунку', cleanItem({ id: 'o001', kind: 'fopen', text: 'x', by: 'o', created: 1, t: 1, amount: -921474, debt: 5546678, limit: 75739560, on: '2026-12-01' })?.amount === -921474)
const open = { id: 'o001', kind: 'fopen', text: 'x', by: 'o', created: 1, t: 1, amount: -100000, debt: 500000, limit: 2000000, on: '2026-12-01', cur: 'TRY' } as Item
const fdays: Record<string, Item[]> = {
  '2026-11-30': [mon('old', { amount: 99999 })],
  '2026-12-02': [mon('a1', { amount: 20000 }), mon('a2', { amount: 30000, via: 'card' }), mon('a3', { amount: 500000, flow: 'in' })],
  '2026-12-05': [mon('a4', { amount: 100000, cat: 'cardpay' }), mon('a5', { amount: 5000, cur: 'EUR' }), mon('gone', { amount: 777, del: true })],
}
const pos = positionOf(open, fdays)
check('рахунок і борг картки рахуються від початкового дня', pos.account === -100000 - 20000 + 500000 - 100000 && pos.debt === 500000 + 30000 - 100000 && pos.limit === 2000000, pos)
const dec = entriesOf(fdays, '2026-12-01', '2026-12-31')
const tot = totalsOf(dec)
check('підсумки місяця по валютах без погашення картки', tot.find((x) => x.cur === 'TRY')?.spent === 50000 && tot.find((x) => x.cur === 'TRY')?.income === 500000 && tot.find((x) => x.cur === 'EUR')?.spent === 5000 && dec.length === 5, tot)
check('overview місяця', (() => { const o = overview(dec, entriesOf(fdays, '2026-11-01', '2026-11-30'), 'TRY', 10); return o.spent === 50000 && o.prev === 99999 && o.perDay === 5000 && o.top?.cat === 'other' && o.viaCard === 30000 && o.viaAccount === 20000 && o.biggest?.id === 'a2' })())
check('наступний день', nextIso('2026-12-31') === '2027-01-01' && nextIso() === '0000-01-01')
check('нагадування в неділю ввечері', lastSunday(new Date(2026, 11, 6, 19)) === new Date(2026, 11, 6, 18).getTime() && lastSunday(new Date(2026, 11, 2, 10)) === new Date(2026, 10, 29, 18).getTime())
check('нагадування лише без свіжого знімка', updateDue([{ ...open, t: new Date(2026, 11, 1).getTime() }], new Date(2026, 11, 6, 19)) && !updateDue([{ ...open, t: new Date(2026, 11, 6, 19).getTime() }], new Date(2026, 11, 6, 20)) && !updateDue([], new Date(2026, 11, 6, 19)) && snapshots([open]).length === 1)
check('категорії лише витрати', JSON.stringify(byCategory(dec, 'TRY').map((c) => c.sum)) === '[50000]')

const loan = { id: 'loan1', kind: 'loan', text: 'Кредит', by: 'o', created: 1, t: 1, amount: 500000, cur: 'EUR', step: 80000, on: '2026-12-01' } as Item
const lp = (m: string, amount: number, done = false): Item => ({ id: 'lp' + m, kind: 'lplan', text: m, by: 'o', created: 1, t: 2, amount, cat: 'loan1', on: m + '-01', cur: 'EUR', ...(done ? { done: true } : {}) }) as Item
const lplan = planOf(loan, [loan, lp('2026-12', 0), lp('2027-01', 25000, true)])
check('кредит: платіж у грудні нульовий, у січні сплачено 250', lplan.rows[0].amount === 0 && lplan.rows[1].done && lplan.paid === 25000 && lplan.left === 475000, lplan)
check('кредит: з лютого по 800, останній платіж урізається', lplan.rows[2].amount === 80000 && lplan.rows.at(-1)!.amount === 75000 && lplan.rows.at(-1)!.month === '2027-07' && lplan.end === '2027-07' && lplan.rows.at(-1)!.after === 0)
check('кредит без платежу не закривається', planOf({ ...loan, step: undefined }, [loan]).end === null && loansOf([loan, { ...loan, id: 'l2', del: true }]).length === 1)
check('кредит у прийомі: lplan і loan проходять, мінус ні', cleanItem(lp('2027-02', 100))?.cat === 'loan1' && cleanItem({ ...lp('2027-02', 100), amount: -5 })?.amount === 0 && cleanItem({ ...loan })?.step === 80000)
const pil = { id: 'e0001', kind: 'event', text: 'Пілатес', by: 'g', created: 1, t: 1, skip: ['2026-12-03', 'ні', '2026-12-03'], remind: 30, time: '10:00' } as Item
check('скасований день зберігається без сміття', JSON.stringify(cleanItem(pil)?.skip) === '["2026-12-03"]')
check('скасована подія не нагадує', remindAt({ ev: pil, iso: '2026-12-03', own: '2026-12-03', source: '2026-12-01', time: '10:00' }) === null && remindAt({ ev: pil, iso: '2026-12-05', own: '2026-12-05', source: '2026-12-01', time: '10:00' }) !== null)
// ---------- Вага ----------
const wg = (day: string, kg: number, who: 'o' | 'g' = 'o'): [string, Item[]] => [day, [{ id: `weigh-${who}`, kind: 'weigh', text: String(kg), who, kg, by: 'o', created: 1, t: 1 } as Item]]
check('зважування без ваги не приймається', cleanItem({ id: 'weigh-o', kind: 'weigh', text: 'x', by: 'o', created: 1, t: 1 }) === null && cleanItem({ id: 'weigh-o', kind: 'weigh', text: '9', kg: 900, by: 'o', created: 1, t: 1 }) === null)
const cw = cleanItem({ id: 'weigh-g', kind: 'weigh', text: '60.5', who: 'g', kg: 60.5, fat: 25, bmi: 500, by: 'g', created: 1, t: 1 })
check('зважування чиститься: хибний ІМТ відкинуто', cw?.who === 'g' && cw.kg === 60.5 && cw.fat === 25 && cw.bmi === undefined)
check('ціль і зріст у книзі', cleanItem({ id: 'wgoal-o', kind: 'wgoal', text: 'goal', goal: 70, height: 20, by: 'o', created: 1, t: 1 })?.goal === 70)
const wdays = Object.fromEntries([wg('2026-11-08', 79), wg('2026-11-01', 80), wg('2026-11-15', 60, 'g')])
const own = weighsOf(wdays, 'o')
check('зважування кожного окремо, за датами', own.map((w) => w.kg).join() === '80,79' && weighsOf(wdays, 'g').length === 1)
const series = weighsOf(Object.fromEntries([wg('2026-11-01', 80), wg('2026-11-08', 79), wg('2026-11-15', 78)]), 'o')
const pace = ratePerWeek(series)
check('темп і прогноз ведуть до цілі', pace !== null && pace < 0 && goalDay(trendOf(series)[2], 75, pace, '2026-11-15')! > '2026-11-15' && goalDay(79, 90, pace, '2026-11-15') === null)
check('зміна за період рахується від зважування перед ним', rangeOf(series, 7, '2026-11-15').change === -1)
const wt = readWTrack(JSON.stringify({ measurements: [{ measuredAt: '2026-11-01T06:00:00Z', weight: 80.4, bodyFatPct: 22 }, { measuredAt: '2026-11-01T07:00:00Z', weight: 80.1 }, { measuredAt: 'ні', weight: 70 }], settings: { goalWeight: 75, heightCm: 180 } }))
const months = periodsOf(weighsOf(Object.fromEntries([wg('2026-10-30', 82), wg('2026-11-01', 80), wg('2026-11-08', 79)]), 'o'), 'month')
check('історія за місяцями: середнє і зміна від попереднього', months.map((m) => m.start).join() === '2026-11-01,2026-10-01' && months[0].avg === 79.5 && months[0].change === -3 && months[1].change === null)
check('тиждень починається з понеділка', periodsOf(series, 'week')[0].start === '2026-11-09')
check('середнє, найменша й найбільша', statsOf(series)?.avg === 79 && statsOf(series)?.min.kg === 78 && statsOf(series)?.max.day === '2026-11-01')
check('термін: темп лише від тижня', deadlineOf(80, 73, '2026-11-15', '2026-11-01')?.perWeek === 3.5 && deadlineOf(80, 73, '2026-11-04', '2026-11-01')?.perWeek === null && deadlineOf(80, 73, '2026-10-01', '2026-11-01') === null)
check('дні тижня як відхилення від середнього', weekdaysOf([{ day: '2026-11-02', v: 80 }, { day: '2026-11-03', v: 78 }]).slice(0, 3).join() === '1,-1,')
check('зріст з пари вага та ІМТ', heightOf(weighsOf({ '2026-11-01': [{ ...wg('2026-11-01', 81)[1][0], bmi: 25 }] }, 'o')) === 180)
check('таблиця не перетворює примітку на формулу', csvOf(weighsOf({ '2026-11-01': [{ ...wg('2026-11-01', 81)[1][0], more: '=1+1' }] }, 'o')).includes("'=1+1"))
check('файл WTrack: останнє за день, ціль і зріст', wt?.weighs.length === 1 && wt.weighs[0].kg === 80.1 && wt.goal === 75 && wt.height === 180 && readWTrack('{}') === null)
// ---------- Покупки й витрати ----------
const sh = (id: string, text: string, extra: Partial<Item> = {}): Item => ({ id, kind: 'shop', text, by: 'o', created: 1, t: 1, ...extra }) as Item
const paidItem = { id: 'money-buy', kind: 'money', text: 'Покупки', amount: 5000, flow: 'out', buys: ['shop-a', 'shop-b', 'shop-a', 'x'], on: '2026-12-01', by: 'g', created: 1, t: 1 } as Item
const cp = cleanItem(paidItem)!
check('зв’язок із покупками чиститься', cp.buys?.join() === 'shop-a,shop-b' && cp.on === '2026-12-01')
check('прихід покупок не тримає', cleanItem({ ...paidItem, flow: 'in' })?.buys === undefined)
const sdays: Record<string, Item[]> = { '2026-12-01': [sh('shop-a', 'Хліб'), sh('shop-b', 'Сир', { del: true }), sh('shop-c', 'Кава')], '2026-12-02': [cp, sh('shop-b', 'Сир')] }
const idx = boughtIndex(sdays)
check('оплачені покупки видно, перенесена знаходиться', idx.get('shop-a')?.item.id === 'money-buy' && buysOf(sdays, cp).map((e) => `${e.item.text}${e.day}`).join() === 'Хліб2026-12-01,Сир2026-12-02')
check('вільні списки: лише дні з неоплаченим', listDays(sdays, idx).join() === '2026-12-01' && listDays(sdays, idx, 'money-buy').join() === '2026-12-02,2026-12-01')
check('витрата списку рахується раз', paidFor(sdays['2026-12-01'], idx).length === 1)
check('видалена витрата звільняє покупки', boughtIndex({ '2026-12-02': [{ ...cp, del: true }] }).size === 0)
// ---------- Знімок ваг ----------
// Raw text exactly as Tesseract returned it for the two real screenshots.
const SHOT_30_NOV = `« Ayrintilar Ei ©
Viicut Slgtimleri Rapor analizi
liksel 2) Bi
67.45.
30/11/2026 06:09
49.15 66.16 79.44
— —— J — —
Diigiik Saglikh Yiiksek Obez
@ son Olglime Gore (19/10/2026) +3.85
( 30 Gunliik En iyi Kilo 67.45
Viicut dlgiimleri
© Agirlik (Kg) 67.45
Yiiksek 8
€ BMI 25.4
Yiiksek ®
& Yag(%) 35.6
Yiiksek 8
[@} Viicut Yag Agirhgi(Kg) 24.0
Yiiksek 0`;

const SHOT_2_DEC = `06:112 al =
4 Ayrintilar Bf @
Viicut dlglimleri Rapor analizi
liksel (©) Bi
66.45.
02/12/2026 06:11
49.15 66.16 79.44
— —— J — ——
Diigiik Saglikli Yiiksek Obez
@ son Olglime Gore (01/12/2026) +0.70
() 30 Giinliik En iyi Kilo 65.75
Viicut dlgiimleri
® Agirlik (Kg) 66.45
Yiiksek 0
€) BMI 25.0
Yiiksek #8
& Yag(%) 35.0
Yiiksek 8
[@} Viicut Yag Agirhgi(Kg) 23.2
Yiiksek 0
Bi
© ler <3 ©, trendyolge ~`;

const NOW = new Date('2026-12-02T12:00:00Z')
const read = (t: string) => parseScaleText(t, NOW)
const sameShot = (t: string, w: number, bmi: number, pct: number, kg: number) => {
  const v = read(t).values
  return v.weight === w && v.bmi === bmi && v.bodyFatPct === pct && v.bodyFatKg === kg
}
check('знімок 30 листопада', sameShot(SHOT_30_NOV, 67.45, 25.4, 35.6, 24) && read(SHOT_30_NOV).measuredAt!.startsWith('2026-11'))
check('знімок 2 грудня', sameShot(SHOT_2_DEC, 66.45, 25, 35, 23.2))
check('зіпсована назва та загублена кома', sameShot(SHOT_2_DEC.replace('Viicut Yag Agirhgi(Kg)', 'Vucut Yaq Aqirlqi (Ka)').replace('23.2', '232'), 66.45, 25, 35, 23.2))
check('порожній текст нічого не вигадує', Object.keys(read('06:12 trendyol').values).length === 0)
check('незбіжні числа позначаються, відсутні дораховуються', findSuspect({ weight: 66, bodyFatPct: 35, bodyFatKg: 30 }, null).length === 2 && deriveMissing({ weight: 80, bodyFatPct: 25 }, 180).bodyFatKg === 20)
console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
