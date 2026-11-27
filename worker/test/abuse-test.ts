// Захист сервера від зайвого навантаження. Локальний сервер:
// wrangler dev --local --var SYNC_TOKEN:test-master; запуск: SERVER=http://localhost:8787 npx tsx worker/test/abuse-test.ts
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
const run = Date.now().toString(36)
const sync = (extra: object) => api('/sync', { since: 0, notes: [], collections: [], tombstones: [], ...extra })

await api('/admin/limits', { limits: { notes: 1 } })
const used = async () => (await api('/usage')).data.used.notes as number
const before = await used()
await sync({ collections: [{ id: `c-${run}`, name: 'x'.repeat(5000), parentId: null, created: 1 }] })
check('теки враховуються в місці', (await used()) - before > 4000)
await sync({ tombstones: [{ id: 'y'.repeat(500), kind: 'note', at: 1 }, { id: `t-${run}`, kind: 'z'.repeat(500), at: 1 }] })
check('зіпсовані записи про видалення не приймаються', !(await sync({})).data.tombstones.some((t: { id: string }) => t.id.length > 80 || t.id === `t-${run}`))
const big = (i: number) => ({ id: `big-${run}-${i}`, title: 'b', text: 'a'.repeat(900_000), created: 1, updated: Date.now(), tags: [], collectionId: 'inbox', deletedAt: null })
const burst = await sync({ notes: [big(1), big(2), big(3)] })
check('один великий запит не перескакує ліміт удвічі', burst.data.quota === true)
for (let i = 0; i < 4; i++) await api('/versions/save', { noteId: `v-${run}`, title: 'v', text: 'b'.repeat(400_000) })
const kept = (await api('/versions', { id: `v-${run}` })).data.versions
check('історія версій обмежена', kept.length === 2, kept.length)
check('задовгий ідентифікатор версії', (await api('/versions/save', { noteId: 'n'.repeat(200), title: '', text: '' })).status === 400)
await api('/admin/limits', { limits: null })

let last = 0
for (let i = 0; i < 12 && last !== 429; i++) last = (await api('/pair/claim', { code: 'AAAAAAAAAA' })).status
check('підбір коду підключення зупиняється', last === 429, last)
check('сервер і далі працює для власника', (await sync({})).status === 200)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
