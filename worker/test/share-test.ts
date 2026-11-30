// Посилання «Список завдань» на справжньому сервері. Локальний сервер:
// wrangler dev --local --var SYNC_TOKEN:test-master; запуск: SERVER=http://localhost:8787 npx tsx worker/test/share-test.ts
import { applyText, docFrom, seedDoc, stateOf } from '../../src/core/crdt-core'

const SERVER = process.env.SERVER ?? 'http://localhost:8787'
let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}
async function api(path: string, body?: unknown, token = 'test-master') {
  const res = await fetch(SERVER + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: res.status, data: await res.json() }
}
/** Запит гостя: без ключа */
const guest = (path: string, body: object) => api(path, body, '')

const id = `share-${Date.now().toString(36)}`
const start = '- [ ] Хліб\n- [ ] Молоко\n'
const note = (text: string, ystate: string, more: object = {}) => ({ id, title: 'Список', text, ystate, created: 1, updated: Date.now(), tags: [], collectionId: 'inbox', deletedAt: null, ...more })
const push = (n: object) => api('/sync', { since: 0, notes: [n], collections: [], tombstones: [] })
const stored = async () => (await api('/sync', { since: 0, notes: [], collections: [], tombstones: [] })).data.notes.find((n: { id: string }) => n.id === id)

const base = seedDoc(start)
check('нотатки, якої немає на сервері, не поділити', (await api('/share/create', { noteId: id, title: 'x', text: '', ttlDays: 1, edit: true })).status === 409)
await push(note(start, stateOf(base)))
const made = await api('/share/create', { noteId: id, title: 'x', text: '', ttlDays: 1, edit: true })
check('посилання зі списком створено', made.status === 200 && made.data.edit === true, made)
const token = made.data.token as string

const open = await guest('/share/get', { token })
check('гість бачить живу нотатку', open.data.edit === true && open.data.text === start, open.data)
check('без змін нічого не надсилається', (await guest('/share/get', { token, since: open.data.updated })).data.same === true)

const ticked = await guest('/share/task', { token, op: { type: 'toggle', index: 0, title: 'Хліб', done: true } })
check('позначка збережена', ticked.status === 200 && ticked.data.text === '- [x] Хліб\n- [ ] Молоко\n', ticked)

// Власник править зі старого стану, поки гість працює: обидві зміни мають лишитися
const mine = docFrom(stateOf(base), start)
applyText(mine, '- [ ] Хліб\n- [ ] Молоко 2 л\n')
await push(note('- [ ] Хліб\n- [ ] Молоко 2 л\n', stateOf(mine)))
check('одночасні правки злиті', (await stored()).text === '- [x] Хліб\n- [ ] Молоко 2 л\n', await stored())

const added = await guest('/share/task', { token, op: { type: 'add', title: 'Сіль', details: ['морська'] } })
check('додане видно власникові', (await stored()).text.includes('- [ ] Сіль\n  - морська') && added.status === 200)
check('зниклого завдання не чіпаємо', (await guest('/share/task', { token, op: { type: 'remove', index: 0, title: 'нема' } })).status === 409)
check('невідома дія не проходить', (await guest('/share/task', { token, op: { type: 'rewrite', text: '' } })).status === 409)
check('чужий код не діє', (await guest('/share/task', { token: 'a'.repeat(24), op: { type: 'add', title: 'x' } })).status === 404)

const read = await api('/share/create', { noteId: id, title: 'x', text: 'знімок', ttlDays: 1 })
check('нове посилання вимикає старе', (await guest('/share/get', { token })).status === 404)
check('посилання для читання не дає писати', (await guest('/share/task', { token: read.data.token, op: { type: 'add', title: 'x' } })).status === 403)

const again = (await api('/share/create', { noteId: id, title: 'x', text: '', ttlDays: 1, edit: true })).data.token as string
const kept = await stored()
await push({ ...kept, deletedAt: Date.now(), updated: Date.now() + 1 })
check('нотатка в кошику недоступна', (await guest('/share/get', { token: again })).status === 404 && (await guest('/share/task', { token: again, op: { type: 'add', title: 'x' } })).status === 404)
await push({ ...kept, deletedAt: null, updated: Date.now() + 2 })
await api('/share/revoke', { noteId: id })
check('вимкнене посилання не пише', (await guest('/share/task', { token: again, op: { type: 'add', title: 'x' } })).status === 404)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
