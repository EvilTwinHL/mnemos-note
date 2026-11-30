// «Спільні»: перевірка записів, злиття двох версій дня та злиття на сервері.
// Запуск: npx tsx worker/test/joint-test.ts
import { cleanItem, isIsoDay, listOf, mergeJoint, putItem, sameJoint, type Item, type JointData } from '../../src/core/joint'
import { mergeNote } from '../src/merge'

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

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
