// Перевірка пошуку з фільтрами. Запуск: npx tsx worker/test/search-test.ts
import { buildTagTree, highlightSnippet, matchesQuery, parseQuery, wikiTargets } from '../../src/core/search'
import type { Note } from '../../src/core/types'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}
const NOW = Date.UTC(2026, 10, 20, 12)
const mk = (o: Partial<Note>): Note => ({
  id: 'x', title: '', text: '', created: NOW, updated: NOW, source: '', tags: [], collectionId: 'c1', lang: '', pinned: false, archived: false, deletedAt: null, meta: {}, ...o,
})
const paths = (id: string) => (id === 'c1' ? ['робота', 'проєкт а'] : ['дім'])
const run = (q: string, n: Note) => matchesQuery(n, parseQuery(q, NOW), paths)

const a = mk({ title: 'Звіт', text: 'Купити яблука\n- [ ] зателефонувати', tags: ['проєкт/альфа', 'терміново'], updated: NOW - 3 * 86_400_000 })
check('звичайне слово', run('яблука', a) && !run('груші', a))
check('усі слова', run('купити яблука', a) && !run('купити груші', a))
check('точна фраза', run('"купити яблука"', a) && !run('"яблука купити"', a))
check('тег', run('#терміново', a) && !run('#інше', a))
check('вкладений тег через батьківський', run('#проєкт', a) && run('#проєкт/альфа', a) && !run('#проєкт/бета', a))
check('колекція', run('колекція:робота', a) && run('in:"проєкт а"', a) && !run('колекція:дім', a))
check('є:чекліст', run('є:чекліст', a) && !run('є:таблиця', a))
check('змінено:7д', run('змінено:7д', a) && !run('змінено:1д', a))
check('змінено:тиждень', run('змінено:тиждень', a))
check('змінено:сьогодні', !run('змінено:сьогодні', a))
check('поєднання', run('яблука #терміново є:чекліст колекція:робота змінено:30д', a))
check('невідомий оператор лишається словом', parseQuery('щось:інше', NOW).terms[0] === 'щось:інше')
check('закріплена', run('є:закріплена', mk({ pinned: true })) && !run('є:закріплена', a))
check('таблиця', run('є:таблиця', mk({ text: '| a | b |\n| - | - |' })))
check('посилання', run('є:посилання', mk({ text: 'див. [[Інша]]' })) && run('є:посилання', mk({ text: 'https://x.com' })))

const hl = highlightSnippet(mk({ text: 'Перед текстом <b>яблуко</b> після' }), ['яблуко'])
check('підсвічення екранує HTML', hl.includes('<mark>яблуко</mark>') && hl.includes('&lt;') && !hl.includes('<b'), hl)

const tree = buildTagTree([{ tag: 'проєкт/альфа', count: 2 }, { tag: 'проєкт/бета', count: 1 }, { tag: 'проєкт', count: 1 }, { tag: 'дім', count: 4 }])
const pr = tree.find((x) => x.path === 'проєкт')
check('дерево тегів', tree.length === 2 && pr?.children.length === 2 && pr.count === 4, JSON.stringify(tree))
check('посилання між нотатками', wikiTargets('див. [[Ідеї]] і [[ядро|Ядро]]').join() === 'ідеї,ядро')

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
