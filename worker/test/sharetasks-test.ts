// Список завдань за посиланням: розбір нотатки та дії гостя з одним завданням.
// Запуск: npx tsx worker/test/sharetasks-test.ts
import { applyTaskOp, parseTasks, segments } from '../../src/core/sharetasks'

let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}

const note = 'План\n\n- [ ] 🛒 Купити хліб\n  - Ekmek al\n- [x] Прибрати\n  - Temizle\n\nДякую!\n'
const tasks = parseTasks(note)
check('два завдання з уточненнями', tasks.length === 2 && tasks[0].title === '🛒 Купити хліб' && tasks[0].details[0] === 'Ekmek al' && tasks[1].done, tasks)
check('код не є завданням', parseTasks('```\n- [ ] ні\n```\n- [ ] так').length === 1)

const done = applyTaskOp(note, { type: 'toggle', index: 0, title: '🛒 Купити хліб', done: true })
check('позначка змінює лише свій рядок', done === note.replace('- [ ] 🛒', '- [x] 🛒'), done)
check('повторна позначка нічого не псує', applyTaskOp(done!, { type: 'toggle', index: 0, title: '🛒 Купити хліб', done: true }) === done)

const added = applyTaskOp(note, { type: 'add', title: 'Полити квіти', details: ['Çiçekleri sula'] })
check('нове завдання після останнього, перед рештою тексту', added === note.replace('  - Temizle\n', '  - Temizle\n- [ ] Полити квіти\n  - Çiçekleri sula\n'), added)
check('у порожню нотатку', applyTaskOp('', { type: 'add', title: 'Перше' }) === '- [ ] Перше\n')
check('у нотатку без завдань', applyTaskOp('Привіт\n', { type: 'add', title: 'Перше' }) === 'Привіт\n\n- [ ] Перше\n')
check('порожнє не додається', applyTaskOp(note, { type: 'add', title: '  \n ' }) === null)

const hostile = applyTaskOp('', { type: 'add', title: 'a\n# b ![x](https://e.example/p) <img src=x> ![y](mn:abcdef123)' })!
check('перенос, картинки й теги від гостя знешкоджені', hostile.split('\n').length === 2 && !hostile.includes('![') && !hostile.includes('<img') && !hostile.includes('](mn:'), hostile)

const tricky = applyTaskOp('', { type: 'add', title: '!![x](https://e.example/p) (mn:abcdef123)' })!
check('подвоєні знаки й посилання на файл теж', !tricky.includes('![') && !tricky.includes('(mn:'), tricky)

const removed = applyTaskOp(note, { type: 'remove', index: 0, title: '🛒 Купити хліб' })
check('видаляється разом з уточненням', removed === 'План\n\n- [x] Прибрати\n  - Temizle\n\nДякую!\n', removed)

const edited = applyTaskOp(note, { type: 'edit', index: 1, title: 'Прибрати', newTitle: 'Прибрати кухню', details: ['Mutfağı temizle', 'до вечора'] })
check('правка назви й уточнень', edited === note.replace('Прибрати\n  - Temizle', 'Прибрати кухню\n  - Mutfağı temizle\n  - до вечора'), edited)
check('позначка лишається після правки', parseTasks(edited!)[1].done)
check('без змін текст той самий', applyTaskOp(note, { type: 'edit', index: 1, title: 'Прибрати', newTitle: 'Прибрати', details: ['Temizle'] }) === note)

const nested = '- [ ] A\n  - [ ] B\n  - примітка\n- [ ] C'
check('складне вкладене не переписується', applyTaskOp(nested, { type: 'edit', index: 0, title: 'A', newTitle: 'A2', details: [] }) === nested.replace('] A', '] A2'))
check('видалення забирає вкладені', applyTaskOp(nested, { type: 'remove', index: 0, title: 'A' }) === '- [ ] C')

check('зсув списку: шукаємо за назвою', applyTaskOp(note, { type: 'toggle', index: 0, title: 'Прибрати', done: false }) === note.replace('- [x]', '- [ ]'))
check('зниклого завдання не чіпаємо', applyTaskOp(note, { type: 'remove', index: 0, title: 'Немає такого' }) === null)
check('невідома дія', applyTaskOp(note, { type: 'rewrite', index: 0, title: '🛒 Купити хліб' } as never) === null)

const parts = segments(note)
check('решта тексту лишається на своїх місцях', parts.map((p) => p.kind).join() === 'text,task,task,text', parts)
check('вкладене завдання показується один раз', segments(nested).filter((p) => p.kind === 'task').length === 3 && segments(nested).every((p) => p.kind !== 'task' || !p.extra.includes('[ ] B')), segments(nested))

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
