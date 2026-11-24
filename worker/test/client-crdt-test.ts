// Перевірка клієнтського CRDT-шару (src/core/crdt.ts) без інтерфейсу.
// Запуск: npx tsx worker/test/client-crdt-test.ts
import { absorb, docOf, forget, seal } from '../../src/core/crdt'
import type { Note } from '../../src/core/types'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}

const mk = (id: string, text: string): Note => ({
  id, title: '', text, created: 1, updated: 1, source: '', tags: [], collectionId: 'inbox', lang: '', pinned: false, archived: false, deletedAt: null, meta: {},
})

const base = 'Рядок один.\nРядок два.\nРядок три.'

// Пристрій А (старі нотатки без стану): правка ПЕРЕД створенням документа береться з тексту до правки
const A = mk('x', base)
docOf(A) // як у updateNote: документ із тексту до правки
A.text = base.replace('один', 'один (А)')
seal(A)

// Пристрій Б: окремий «процес» — імітуємо іншою нотаткою з тим самим текстом, але з власним документом
const B = mk('y', base)
docOf(B)
B.text = base.replace('три', 'три (Б)')
seal(B)

// А отримує стан Б, маючи ще й ненадіслану правку
A.text += '\nНенадіслано'
const merged = absorb(A, B.ystate!)
check('А бачить правку Б', merged.includes('(Б)'))
check('А не втратив свою ненадіслану правку', merged.includes('Ненадіслано') && merged.includes('(А)'), merged)
check('текст нотатки оновлено', A.text === merged)

// Б отримує стан А
const mergedB = absorb(B, A.ystate!)
check('обидва пристрої сходяться в один текст', mergedB === merged, `${mergedB}\n---\n${merged}`)

// Повторне отримання нічого не змінює
const again = absorb(A, B.ystate!)
check('повтор ідемпотентний', again === merged)

// Нотатка замінена цілком: історія забута, документ створюється з нового тексту
forget('x')
A.text = 'зовсім інше'
A.ystate = undefined
check('після forget документ береться з нового тексту', absorb(A, B.ystate!).includes('зовсім інше') === true)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
