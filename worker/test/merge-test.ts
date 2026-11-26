// Перевірка злиття тексту (CRDT) без бази й мережі.
// Запуск: npx tsx worker/test/merge-test.ts
import { applyText, docFrom, mergeStates, seedDoc, stateOf, textOf } from '../../src/core/crdt-core'
import { clampStamp, mergeNote, type Entity } from '../src/merge'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}

const base = 'Перший абзац.\n\nДругий абзац.\n\nТретій абзац.'

// Два пристрої починають з однієї нотатки без CRDT і правлять різні місця
const a = seedDoc(base)
const b = seedDoc(base)
check('однакова основа дає однаковий стан', stateOf(a) === stateOf(b))
applyText(a, base.replace('Перший', 'Перший (з ПК)'))
applyText(b, base.replace('Третій', 'Третій (з телефона)'))
const noteA: Entity = { id: 'n', title: 'T', text: textOf(a), ystate: stateOf(a), updated: 100 }
const noteB: Entity = { id: 'n', title: 'T', text: textOf(b), ystate: stateOf(b), updated: 200 }

const r1 = mergeNote(noteA, noteB)!
check('сервер зливає обидві правки', r1.text!.includes('(з ПК)') && r1.text!.includes('(з телефона)'), r1.text)
const r2 = mergeNote(noteB, noteA)!
check('порядок надходження не важливий', r1.text === r2.text)
check('updated бере більший', r1.updated === 200)

// Пристрій А отримує злитий стан і лишається зі своєю правкою
const aDoc = docFrom(noteA.ystate, noteA.text!)
applyText(aDoc, textOf(aDoc) + ' Ще рядок від ПК.')
const merged = mergeStates(stateOf(aDoc), r1.ystate!)
check('локальна ненадіслана правка не губиться', merged.text.includes('Ще рядок від ПК') && merged.text.includes('(з телефона)'))

// Повторне надсилання того самого нічого не міняє
check('повтор без змін ігнорується', mergeNote(r1, { ...r1 }) === null)

// Одночасне введення в одне й те саме місце: обидва фрагменти лишаються
const c = seedDoc('Привіт')
const d = seedDoc('Привіт')
applyText(c, 'Привіт, світе')
applyText(d, 'Привіт, друже')
const cd = mergeStates(stateOf(c), stateOf(d))
check('одне місце: обидва фрагменти збережені', cd.text.includes('світе') && cd.text.includes('друже'), cd.text)

// Видалення в одного, правка в іншого
const e = seedDoc('Один Два Три')
const f = seedDoc('Один Два Три')
applyText(e, 'Один Три')
applyText(f, 'Один Два Три Чотири')
const ef = mergeStates(stateOf(e), stateOf(f))
check('видалення й дописування зливаються', ef.text.includes('Чотири') && !ef.text.includes('Два'), ef.text)

// Емодзі не ламаються
const g = seedDoc('ab')
applyText(g, 'a😀b')
applyText(g, 'a😀😀b')
check('емодзі цілі', textOf(g) === 'a😀😀b')
const h = seedDoc('')
applyText(h, 'старт')
check('порожня основа', textOf(h) === 'старт')

// Старий застосунок без CRDT: діє «остання зміна перемагає»
const legacyNew = mergeNote({ id: 'n', text: 'old', updated: 1 }, { id: 'n', text: 'new', updated: 2 })
const legacyOld = mergeNote({ id: 'n', text: 'old', updated: 5 }, { id: 'n', text: 'new', updated: 2 })
check('без CRDT: новіше перемагає', legacyNew?.text === 'new' && legacyOld === null)

// Час із майбутнього зрізається
check('майбутній час зрізається', clampStamp({ id: 'x', updated: 9e15 }, 1000).updated === 1000)
check('нормальний час лишається', clampStamp({ id: 'x', updated: 1030 }, 1000).updated === 1030)

// Великий документ і швидкість
const big = 'рядок тексту\n'.repeat(20000)
const t0 = Date.now()
const bd = seedDoc(big)
applyText(bd, big + 'кінець')
const bs = stateOf(bd)
check(`великий документ (${(big.length / 1024) | 0} КБ тексту, стан ${(bs.length / 1024) | 0} КБ) швидкий`, Date.now() - t0 < 1500, String(Date.now() - t0))

// Двійник сторінки дня: порожня «новіша» не перекриває справжню
const real: Entity = { id: 'diary-2026-12-02', title: '2026-12-02, середа', text: '', created: 10, updated: 20, collectionId: 'old', meta: { diary: { events: [{ id: 'e' }] } } }
const blank: Entity = { id: 'diary-2026-12-02', title: '2026-12-02, Wednesday', text: '', created: 500, updated: 600, collectionId: 'new', meta: { diary: { events: [] } } }
const kept = mergeNote(real, blank)!
check('порожній двійник не перекриває сторінку з подіями', kept.collectionId === 'old' && kept.updated === 601, JSON.stringify(kept))
check('справжня сторінка перемагає двійника, що вже на сервері', mergeNote(blank, real)!.collectionId === 'old')
const emptyOld: Entity = { ...real, meta: { diary: { events: [] } } }
check('з двох порожніх лишається давніша', mergeNote(blank, emptyOld)!.collectionId === 'old')
check('звичайна правка тієї самої сторінки проходить', mergeNote(real, { ...real, updated: 900, meta: { diary: { events: [] } } })!.updated === 900)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
