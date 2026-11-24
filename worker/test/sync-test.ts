// Перевірка /sync на локальному сервері (wrangler dev --local): злиття, версії, час сервера.
// У worker/.dev.vars: SYNC_TOKEN=test-master
// Запуск: npx tsx worker/test/sync-test.ts
import { applyText, seedDoc, stateOf, textOf } from '../../src/core/crdt-core'

const SERVER = process.env.SERVER ?? 'http://localhost:8787'
const TOKEN = 'test-master'
let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}

async function post<T = any>(path: string, body: unknown): Promise<T> {
  const res = await fetch(SERVER + path, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  return (await res.json()) as T
}
const sync = (notes: any[], since = 0) => post('/sync', { since, notes, collections: [], tombstones: [] })

const id = 'n' + Date.now()
const base = 'Перший абзац.\n\nДругий абзац.\n\nТретій абзац.'
const mk = (doc: ReturnType<typeof seedDoc>, updated: number, extra = {}) => ({ id, title: 'Тест', text: textOf(doc), ystate: stateOf(doc), created: 1, updated, collectionId: 'inbox', ...extra })

// Дві копії однієї нотатки
const a = seedDoc(base)
const b = seedDoc(base)
const first = await sync([mk(a, Date.now() - 20_000)])
check('перше надсилання', first.now > 0)

applyText(a, base.replace('Перший', 'Перший (ПК)'))
applyText(b, base.replace('Третій', 'Третій (телефон)'))
await sync([mk(a, Date.now() - 10_000)])
const res = await sync([mk(b, Date.now() - 5_000)], 0)
const stored = res.notes.find((n: any) => n.id === id)
check('сервер злив правки з двох пристроїв', stored?.text.includes('(ПК)') && stored?.text.includes('(телефон)'), stored?.text)
check('у відповіді є стан CRDT', typeof stored?.ystate === 'string')

// Повторне надсилання нічого не ламає
const again = await sync([mk(b, Date.now() - 5_000)], 0)
check('повтор безпечний', again.notes.find((n: any) => n.id === id)?.text === stored.text)

// Історія версій
await post('/versions/save', { noteId: id, title: 'Тест', text: 'явний знімок' })
const vs = await post('/versions', { id })
check('є версії', Array.isArray(vs.versions) && vs.versions.length >= 1, JSON.stringify(vs))
const got = await post('/versions/get', { id: vs.versions[0].id, noteId: id })
check('версію можна прочитати', typeof got.text === 'string')
const wrong = await post('/versions/get', { id: vs.versions[0].id, noteId: 'чужа' })
check('чужа нотатка не віддає версію', !!wrong.error)

// Різке скорочення тексту дає знімок одразу
const long = 'довгий текст '.repeat(60)
const l = seedDoc(long)
const lid = id + 'L'
await sync([{ ...mk(l, Date.now() - 4000), id: lid }])
applyText(l, 'коротко')
await sync([{ ...mk(l, Date.now() - 2000), id: lid }])
const lvs = await post('/versions', { id: lid })
check('скорочення тексту зберегло знімок', lvs.versions.length === 1 && lvs.versions[0].len === long.length, JSON.stringify(lvs))

// Старий застосунок без CRDT: перемагає новіше
const legacy = await sync([{ id, title: 'Тест', text: 'від старого клієнта', created: 1, updated: Date.now() + 1000, collectionId: 'inbox' }], 0)
const l2 = legacy.notes.find((n: any) => n.id === id)
check('старий клієнт: новіше перемагає й ystate прибрано', l2?.text === 'від старого клієнта' && !l2?.ystate, JSON.stringify(l2))

// Час із майбутнього зрізається
const fid = id + 'F'
const fut = await sync([{ id: fid, title: 'x', text: 'y', created: 1, updated: Date.now() + 86_400_000, collectionId: 'inbox' }], 0)
const fn = fut.notes.find((n: any) => n.id === fid)
check('майбутній час зрізано', fn && fn.updated < Date.now() + 70_000, String(fn?.updated))

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
