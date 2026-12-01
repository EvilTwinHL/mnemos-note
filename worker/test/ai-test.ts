// Конектор ШІ на локальному сервері (wrangler dev --local з SYNC_TOKEN=test-master): права, видимість, вхід OAuth.
// Запуск: SERVER=http://localhost:8787 npx tsx worker/test/ai-test.ts
import { seedDoc, stateOf, textOf } from '../../src/core/crdt-core'

const SERVER = process.env.SERVER ?? 'http://localhost:8787'
let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}

async function api(path: string, body?: unknown, token = 'test-master') {
  const res = await fetch(SERVER + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: res.status, headers: res.headers, data: res.status === 202 ? null : await res.json() }
}

const run = Date.now().toString(36)
const open = `open-${run}`
const closed = `closed-${run}`
const note = (id: string, title: string, text: string, collectionId: string) => ({ id: `${id}-${run}`, title, text, ystate: stateOf(seedDoc(text)), created: Date.now(), updated: Date.now(), source: '', tags: [], collectionId, lang: '', pinned: false, archived: false, deletedAt: null, meta: {} })
await api('/sync', {
  since: 0,
  notes: [note('a', 'Відкрита', `привіт ${run} ![📎 a.zip](mn:abcdef123456)`, open), note('b', 'Таємна', `привіт ${run} пароль`, closed)],
  collections: [{ id: open, name: 'Робота', parentId: null, created: 1 }, { id: closed, name: 'Особисте', parentId: null, created: 1 }],
  tombstones: [],
})
await api('/ai/config', { config: {} })
check('вимкнений конектор не видає ключів', (await api('/ai/key', { name: 'x' })).status === 409 && (await api('/ai/code', {})).status === 409)
await api('/ai/config', { config: { on: true, folders: { [open]: true } } })
const { data: key } = await api('/ai/key', { name: 'test' })
check('ключ видано', typeof key.token === 'string' && key.token.startsWith('mnai_'))

let n = 0
const rpc = (method: string, params?: unknown, token = key.token) => api('/mcp', { jsonrpc: '2.0', id: ++n, method, params }, token)
const call = async (name: string, args: object = {}, token = key.token) => {
  const r = (await rpc('tools/call', { name, arguments: args }, token)).data.result
  const text = r.content[0].text as string
  return { error: !!r.isError, text, data: r.isError ? null : JSON.parse(text) }
}

const bad = await rpc('ping', undefined, 'mnai_wrong')
check('без правильного ключа 401 і підказка для входу', bad.status === 401 && (bad.headers.get('www-authenticate') ?? '').includes('oauth-protected-resource'))
check('ключ пристрою не годиться для MCP', (await rpc('ping', undefined, 'test-master')).status === 401)
check('ключ ШІ не годиться для синхронізації', (await api('/sync', { since: 0 }, key.token)).status === 401)
const init = await rpc('initialize', { protocolVersion: '2025-06-18' })
check('initialize', init.data.result.protocolVersion === '2025-06-18')
const tools = (await rpc('tools/list')).data.result.tools.map((t: { name: string }) => t.name)
check('лише читання та створення', tools.includes('search_notes') && tools.includes('create_note') && !tools.includes('trash_note') && !tools.includes('replace_in_note') && !tools.includes('get_diary') && !tools.includes('get_shared') && !tools.includes('add_shared'), tools)

const found = await call('search_notes', { query: run })
check('пошук бачить лише відкриту теку', found.data.total === 1 && found.data.notes[0].title === 'Відкрита', found.text)
check('закрита нотатка не читається', (await call('get_note', { id: `b-${run}` })).error)
const read = await call('get_note', { id: `a-${run}` })
check('читання без адрес вкладень', read.data.text.includes('[attachment: 📎 a.zip]') && !read.text.includes('mn:abc'), read.text)
check('теки: лише відкрита', (await call('list_folders')).data.folders.map((f: { id: string }) => f.id).join() === open)
check('створення в закритій теці заборонене', (await call('create_note', { title: 'x', text: 'y', folder: closed })).error)
const made = await call('create_note', { title: 'Від ШІ', text: `список ${run}`, folder: open })
check('створення у відкритій', !made.error && made.data.created.tags.includes('ai'), made.text)
const spy = await call('create_note', { title: 'img', text: '![p](https://evil.example/?x=1)', folder: open })
const stored = (await api('/sync', { since: 0 })).data.notes.find((x: { id: string }) => x.id === spy.data.created.id)
check('зовнішня картинка від ШІ стає посиланням', stored.text === '[p](https://evil.example/?x=1)', stored.text)
check('змінювати без права не можна', (await call('append_to_note', { id: `a-${run}`, text: 'z' })).error)

await api('/ai/config', { config: { on: true, folders: { [open]: true }, rights: { edit: true, trash: true } } })
check('з правом можна дописати', !(await call('append_to_note', { id: `a-${run}`, text: 'дописано' })).error)
check('вкладення не можна загубити заміною', (await call('replace_in_note', { id: `a-${run}`, find: '![📎 a.zip](mn:abcdef123456)', replace: '' })).error)
const pulled = (await api('/sync', { since: 0 })).data.notes.find((x: { id: string }) => x.id === `a-${run}`)
const doc = new (await import('yjs')).Doc()
;(await import('yjs')).applyUpdate(doc, Uint8Array.from(atob(pulled.ystate), (c) => c.charCodeAt(0)))
check('текст і стан CRDT узгоджені', pulled.text.endsWith('дописано') && textOf(doc) === pulled.text, pulled.text)
check('лишилась попередня версія', (await api('/versions', { id: `a-${run}` })).data.versions.length >= 1)
check('у кошик', !(await call('trash_note', { id: made.data.created.id })).error && (await call('get_note', { id: made.data.created.id })).error)

await api('/sync', { since: Date.now(), localOnly: [`a-${run}`] })
check('нотатка «лише на пристрої» закривається для ШІ', (await call('get_note', { id: `a-${run}` })).error)
await api('/ai/config', { config: { folders: { [open]: true } } })
check('вимкнення одразу зупиняє доступ', (await rpc('ping')).status === 403)
await api('/ai/config', { config: { on: true, folders: { [open]: true } } })
// ---------- Спільні ----------
check('без дозволу «Спільні» закриті', (await call('get_shared', { from: '2026-12-01', to: '2026-12-07' })).error)
await api('/ai/config', { config: { on: true, folders: { [open]: true }, rights: { shared: true } } })
const space = { id: 'joint-space', title: 'x', text: '', created: 1, updated: Date.now(), tags: [], collectionId: 'joint-root', deletedAt: null, meta: { joint: { items: [], names: { o: 'A', g: 'B', t: Date.now() }, cities: { list: [{ name: 'Istanbul', lat: 41, lon: 29, tz: 'Europe/Istanbul' }], t: Date.now() } } } }
await api('/sync', { since: 0, notes: [space], collections: [], tombstones: [] })
const filled = await call('add_shared', { items: [
  { kind: 'menu', day: '2026-12-07', text: 'Soup', second_language: 'Çorba', details: '- carrot ![x](https://evil.example/p)' },
  { kind: 'shop', day: '2026-12-07', text: 'Carrot' },
  { kind: 'event', day: '2026-12-08', text: 'Dinner', time: '19:00' },
  { kind: 'recipe', text: 'Kofte' },
] })
check('ШІ заповнює меню, покупки, подію й рецепт', !filled.error && filled.data.added.length === 4, filled.text)
const week = await call('get_shared', { from: '2026-12-07', to: '2026-12-13' })
const dish = week.data?.days?.['2026-12-07']?.find((i: { kind: string }) => i.kind === 'menu')
check('читає назад із другою мовою; подія в поясі міста', dish?.second_language === 'Çorba' && week.data.days['2026-12-08'][0].timezone === 'Europe/Istanbul' && week.data.recipes[0].text === 'Kofte' && week.data.people.partner === 'B', week.text)
check('зовнішня картинка в описі не проходить', !dish.details.includes('!['), dish.details)
const shopId = week.data.days['2026-12-07'].find((i: { kind: string }) => i.kind === 'shop').id
check('переклад у друге поле', !(await call('update_shared', { items: [{ id: shopId, day: '2026-12-07', second_language: 'Havuç', done: true }] })).error)
const joint = (await api('/sync', { since: 0 })).data.notes.find((x: { id: string }) => x.id === 'joint-day-2026-12-07').meta.joint.items
const carrot = joint.find((i: { id: string }) => i.id === shopId)
check('записано з історією', carrot.alt === 'Havuç' && carrot.done === true && carrot.text === 'Carrot' && carrot.log?.length > 0, carrot)
check('чужий запис і далека дата відхиляються', (await call('update_shared', { items: [{ id: 'nothing', day: '2026-12-07', text: 'x' }] })).error && (await call('add_shared', { items: [{ kind: 'task', day: '1999-01-01', text: 'x' }] })).error)
check('помилка в одному не лишає половину', (await call('add_shared', { items: [{ kind: 'task', day: '2026-12-09', text: 'ok' }, { kind: 'task', day: '2026-12-10', text: '' }] })).error && !(await call('get_shared', { from: '2026-12-09', to: '2026-12-09' })).data.days['2026-12-09'])
check('як нотатки спільні дні ШІ не бачить', (await call('get_note', { id: 'joint-day-2026-12-07' })).error)
await api('/ai/config', { config: { on: true, folders: { [open]: true } } })

const icon = await fetch(SERVER + '/favicon.ico')
check('значок конектора', icon.status === 200 && icon.headers.get('content-type') === 'image/png' && init.data.result.serverInfo.icons[0].src.endsWith('/icon.png'))
const full = (await api('/ai/log')).data.log
check('повний журнал із назвою програми', full.length > 5 && full.every((l: { program: string }) => l.program === 'test'))
const state = (await api('/ai/state')).data
check('журнал і підключення', state.log.length > 5 && state.grants.length >= 1 && !JSON.stringify(state).includes(key.token))
await api('/ai/revoke', { id: state.grants.find((g: { name: string }) => g.name === 'test').id })
check('відкликаний ключ не діє', (await rpc('ping')).status === 401)

// ---------- OAuth ----------
const meta = await (await fetch(SERVER + '/.well-known/oauth-authorization-server')).json()
check('метадані', meta.registration_endpoint.endsWith('/oauth/register') && meta.code_challenge_methods_supported[0] === 'S256')
const reg = async (uri: string) => await fetch(SERVER + '/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude <b>', redirect_uris: [uri] }) })
check('чужа адреса повернення відхиляється', (await reg('https://evil.example/cb')).status === 400 && (await reg('http://claude.ai/cb')).status === 400)
const redirect = 'https://claude.ai/api/mcp/auth_callback'
const client = await (await reg(redirect)).json()
const verifier = 'v'.repeat(50)
const challenge = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const params = { client_id: client.client_id, redirect_uri: redirect, state: 's1', code_challenge: challenge, code_challenge_method: 'S256', response_type: 'code' }
const form = await (await fetch(`${SERVER}/oauth/authorize?${new URLSearchParams(params)}`)).text()
check('сторінка згоди екранує назву', form.includes('Claude &lt;b&gt;') && form.includes('claude.ai'))
const post = (link: string) => fetch(SERVER + '/oauth/authorize', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...params, link }) })
check('неправильний код', (await post('AAAAAAAAAA')).status === 400)
const link = (await api('/ai/code', {})).data.code
const done = await post(link)
const code = new URL(done.headers.get('location') ?? SERVER).searchParams.get('code') ?? ''
check('правильний код повертає на claude.ai', done.status === 302 && !!code && (done.headers.get('location') ?? '').startsWith(redirect))
check('код одноразовий', (await post(link)).status === 400)
const tok = (body: Record<string, string>) => fetch(SERVER + '/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) })
const grant = { grant_type: 'authorization_code', code, client_id: client.client_id, redirect_uri: redirect, code_verifier: verifier }
const first = await (await tok(grant)).json()
check('ключ за кодом', typeof first.access_token === 'string' && typeof first.refresh_token === 'string', first)
check('той самий код двічі не діє', (await tok(grant)).status === 400)
check('ключ OAuth працює', (await rpc('ping', undefined, first.access_token)).status === 200)
const renewed = await (await tok({ grant_type: 'refresh_token', refresh_token: first.refresh_token, client_id: client.client_id })).json()
check('оновлення міняє ключі', (await rpc('ping', undefined, renewed.access_token)).status === 200 && (await rpc('ping', undefined, first.access_token)).status === 401)
check('старий ключ оновлення не діє', (await tok({ grant_type: 'refresh_token', refresh_token: first.refresh_token, client_id: client.client_id })).status === 400)

let last = 0
for (let i = 0; i < 70 && last !== 429; i++) last = (await reg(redirect)).status
check('забагато реєстрацій з однієї адреси зупиняються', last === 429, last)

const usage = (await api('/usage')).data
check('місце на сервері й розмір бази', usage.used.notes > 0 && usage.used.count >= 2 && usage.limitBytes === 0 && usage.database?.limit === 500_000_000 && usage.database.size > 0, usage)
const before = (await api('/admin/limits')).data
await api('/admin/limits', { limits: { files: 1, notes: 0 } })
const put = async (id: string, mime: string, bytes: number) => api('/files/put', { id, mime, data: 'A'.repeat(Math.ceil((bytes * 4) / 3 / 4) * 4) })
await put(`full-${run}-1`, 'application/octet-stream', 700_000)
await put(`full-${run}-2`, 'application/octet-stream', 700_000)
const refused = await put(`full-${run}-3`, 'application/octet-stream', 1000)
check('ліміт файлів не зупиняє картинки', refused.status === 413 && (await put(`img-${run}`, 'image/png', 1000)).status === 200, refused.data)
await api('/admin/limits', { limits: null })
check('повернення значень сервера', JSON.stringify((await api('/admin/limits')).data.limits) === JSON.stringify(before.defaults))

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
