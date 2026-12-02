// Постійне посилання на спільний простір на справжньому сервері (чистий локальний сервер):
// wrangler dev --local --var SYNC_TOKEN:test-master; запуск: SERVER=http://localhost:8787 npx tsx worker/test/joint-server-test.ts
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
const guest = (path: string, body: object) => api(path, body, '')
const sync = (notes: object[] = []) => api('/sync', { since: 0, notes, collections: [], tombstones: [] })
const stored = async (id: string) => (await sync()).data.notes.find((n: { id: string }) => n.id === id)
const item = (id: string, over: object = {}) => ({ id, kind: 'task', text: id, by: 'o', created: 1, t: Date.now(), ...over })
const note = (id: string, joint: object) => ({ id, title: id, text: '', created: 1, updated: Date.now(), tags: [], collectionId: 'joint-root', deletedAt: null, meta: { joint } })

const create = () => api('/share/create', { noteId: 'joint-space', title: 'joint', text: '', ttlDays: null, edit: 'joint' })
check('звичайну нотатку простором не поділити', (await api('/share/create', { noteId: 'other', title: 'x', text: '', edit: 'joint' })).status === 400)
await sync([note('joint-space', { items: [item('rec1', { kind: 'recipe', text: 'Суп' })], names: { o: 'A', g: 'B', t: 1 } }), note('joint-day-2026-11-30', { items: [item('own1')] }), { ...note('private-note', { items: [] }), meta: {}, text: 'секрет', collectionId: 'inbox' }])
const made = await create()
check('постійне посилання створено', made.status === 200 && made.data.joint === true && made.data.expires === null, made)
const token = made.data.token as string

const open = await guest('/joint/get', { token })
check('гість бачить дні, рецепти й імена', open.data.days?.['2026-11-30']?.[0]?.id === 'own1' && open.data.recipes[0].text === 'Суп' && open.data.names.g === 'B', open.data)
check('інших нотаток у відповіді немає', !JSON.stringify(open.data).includes('секрет'))
check('без змін нічого не надсилається', (await guest('/joint/get', { token, since: open.data.since })).data.same === true)
check('звичайні адреси посилань його не відкривають', (await guest('/share/get', { token })).status === 404 && (await guest('/share/task', { token, op: { type: 'add', title: 'x' } })).status !== 200)

const added = await guest('/joint/put', { token, day: '2026-12-24', item: item('g001', { kind: 'event', text: 'Вечеря', time: '19:00', by: 'o' }) })
check('гість створює новий день', added.status === 200 && added.data.items[0].by === 'g', added)
check('власник отримує його', (await stored('joint-day-2026-12-24'))?.meta?.joint?.items?.[0]?.text === 'Вечеря')
check('зміни видно з попередньої позначки', (await guest('/joint/get', { token, since: open.data.since })).data.days?.['2026-12-24'] !== undefined)

await guest('/joint/put', { token, day: '2026-11-30', item: item('own1', { done: true }) })
await sync([note('joint-day-2026-11-30', { items: [item('own1', { t: 2 }), item('own2')] })])
const day = (await stored('joint-day-2026-11-30')).meta.joint.items
check('позначка гостя й запис власника злиті', day.length === 2 && day.find((i: { id: string }) => i.id === 'own1').doneBy === 'g', day)

await sync([note('joint-day-2027-01-05', { items: [item('mine1', { by: 'o' })] })])
await guest('/joint/put', { token, day: '2027-01-06', from: '2027-01-05', item: item('mine1', { by: 'g' }) })
await guest('/joint/put', { token, day: '2027-01-05', item: item('mine1', { del: true }) })
check('перенесення зберігає автора', (await stored('joint-day-2027-01-06')).meta.joint.items[0].by === 'o' && (await stored('joint-day-2027-01-05')).meta.joint.items[0].del === true)

await guest('/joint/put', { token, day: null, item: item('g002', { kind: 'recipe', text: 'Кефте' }) })
check('рецепт у книзі', (await stored('joint-space')).meta.joint.items.length === 2)
check('чужий вид у книзі', (await guest('/joint/put', { token, day: null, item: item('g003') })).status === 400)
check('погана дата', (await guest('/joint/put', { token, day: '../x', item: item('g004') })).status === 400)
check('далекі дати гостю закриті', (await guest('/joint/put', { token, day: '0001-01-01', item: item('g006') })).status === 400 && (await guest('/joint/put', { token, day: '2999-01-01', item: item('g006') })).status === 400)
check('поганий запис', (await guest('/joint/put', { token, day: '2026-11-30', item: { id: 'g', text: '' } })).status === 400)
check('чужий код', (await guest('/joint/get', { token: 'a'.repeat(24) })).status === 404)
const photo = 'jf-' + Date.now().toString(36) + 'abcdefgh'
check('фото від гостя', (await guest('/joint/file/put', { token, id: photo, mime: 'image/png', data: 'aGVsbG8=' })).status === 200 && (await guest('/joint/file/get', { token, id: photo })).data.data === 'aGVsbG8=')
check('власник бачить те саме фото', (await api('/files/get', { id: photo })).data.data === 'aGVsbG8=')
await api('/files/put', { id: 'private-photo-1', mime: 'image/png', data: 'c2VjcmV0' })
check('інші файли власника недоступні', (await guest('/joint/file/get', { token, id: 'private-photo-1' })).status === 404)
check('не картинку не прийняти', (await guest('/joint/file/put', { token, id: photo + 'x', mime: 'text/html', data: 'aGVsbG8=' })).status === 400 && (await guest('/joint/file/put', { token, id: 'private-photo-1', mime: 'image/png', data: 'aGVsbG8=' })).status === 400)
let last = 0
for (let i = 0; i < 45 && last !== 429; i++) last = (await guest('/joint/file/put', { token, id: photo + i, mime: 'image/png', data: 'aGVsbG8=' })).status
check('потік фото зупиняється', last === 429, last)
const sub = { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'BPublicKeyPlaceholder', auth: 'authsecret' } }
const soon = Date.now() + 3_600_000
check('ключ сповіщень без входу', (await guest('/joint/push/key', {})).status === 200)
check('сповіщення: чужий код', (await guest('/joint/push/subscribe', { ...sub, token: 'a'.repeat(24) })).status === 404 && (await guest('/joint/push/events', { token: 'a'.repeat(24), items: [] })).status === 404)
check('сповіщення: погана підписка', (await guest('/joint/push/subscribe', { token, endpoint: 'http://x', keys: sub.keys })).status === 400)
check('сповіщення: підписка гостя', (await guest('/joint/push/subscribe', { ...sub, token })).status === 200)
check('сповіщення: погані нагадування', (await guest('/joint/push/events', { token, items: 'x' })).status === 400)
const evs = await guest('/joint/push/events', { token, items: [{ k: 'joint|g001|2026-12-24', at: soon, t: 'Вечеря' }, { k: 'old', at: 1, t: 'давно' }] })
check('сповіщення: лише майбутні нагадування приймаються', evs.status === 200 && evs.data.count === 1, evs.data)
check('сповіщення: власний список власника не зачеплено', (await api('/push/events', { items: [] })).data.count === 0 && (await guest('/joint/push/events', { token, items: [{ k: 'x', at: soon, t: 'ще' }] })).data.count === 1)
check('сповіщення: відписка', (await guest('/joint/push/unsubscribe', { token, endpoint: sub.endpoint })).status === 200)
await guest('/joint/push/subscribe', { ...sub, token })
await api('/share/revoke', { noteId: 'joint-space' })
check('після вимкнення посилання сповіщення гостя закриті', (await guest('/joint/push/subscribe', { ...sub, token })).status === 404 && (await guest('/joint/push/events', { token, items: [] })).status === 404)
check('після вимкнення фото закриті', (await guest('/joint/file/get', { token, id: photo })).status === 404)
check('вимкнене посилання', (await guest('/joint/get', { token })).status === 404 && (await guest('/joint/put', { token, day: '2026-11-30', item: item('g005') })).status === 404)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
