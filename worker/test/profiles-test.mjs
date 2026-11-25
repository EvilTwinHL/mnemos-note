// Тест профілів, доступу й адмін-панелі на локальному сервері (wrangler dev) з «підробленим Google».
// Скрипт сам піднімає «Google»: віддає відкриті ключі й підписує тестові токени.
//
// Підготовка (див. worker/test/run-profiles.ps1): локальна база зі старою схемою + міграція 001, у ній нотатка
// 'legacy-note-1' і пристрій зі старим ключем 'old-device-token'. Сервер запущено з:
//   SYNC_TOKEN=test-master, GOOGLE_CLIENT_ID=test-client, ALLOWED_EMAILS=owner@example.com, GOOGLE_JWKS_URL=http://localhost:8790/jwks
// Запуск: node worker/test/profiles-test.mjs
import { createServer } from 'node:http'
import { generateKeyPairSync, createSign } from 'node:crypto'

const SERVER = process.env.SERVER ?? 'http://localhost:8787'
const CLIENT_ID = 'test-client'
const MASTER = 'test-master'

const b64u = (b) => Buffer.from(b).toString('base64url')
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', alg: 'RS256', use: 'sig' }
function mint(sub, email, extra = {}) {
  const now = Math.floor(Date.now() / 1000)
  const payload = { iss: 'https://accounts.google.com', aud: CLIENT_ID, sub, email, email_verified: true, name: `Ім'я ${sub}`, picture: `https://example.com/${sub}.jpg`, iat: now, exp: now + 3600, ...extra }
  const head = b64u(JSON.stringify({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' }))
  const body = b64u(JSON.stringify(payload))
  return `${head}.${body}.${b64u(createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey))}`
}
const jwks = createServer((_, res) => {
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ keys: [jwk] }))
}).listen(8790)

let passed = 0
let failed = 0
const check = (name, ok, extra = '') => {
  if (ok) passed++
  else failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}
async function call(path, body, token, method = 'POST') {
  const res = await fetch(SERVER + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  })
  let data = null
  try { data = await res.json() } catch { /* без JSON */ }
  return { status: res.status, data }
}
const get = (path, token) => call(path, undefined, token, 'GET')
const note = (id, text, updated = Date.now() - 1000) => ({ id, title: id, text, created: 1, updated, collectionId: 'inbox' })
const inbox = { id: 'inbox', name: 'Без теки', parentId: null, created: 1, updated: Date.now() - 1000 }

try {
  // --- старі дані й ключі до профілів: працюють із 'legacy'
  const oldSync = await call('/sync', { since: 0 }, 'old-device-token')
  check('старий ключ пристрою працює до першого входу', oldSync.status === 200 && oldSync.data.notes.some((n) => n.id === 'legacy-note-1'), JSON.stringify(oldSync.data).slice(0, 200))
  const me0 = await get('/me', MASTER)
  check('головний ключ до входу: профілю ще немає, права адміністратора є', me0.data?.user === null && me0.data?.admin === true, JSON.stringify(me0.data))

  // --- вхід власника (адміністратор з ALLOWED_EMAILS): забирає старі дані
  const ownerLogin = await call('/auth/google', { idToken: mint('g-owner', 'owner@example.com'), name: 'Ноутбук' })
  check('власник входить, отримує профіль адміністратора', ownerLogin.status === 200 && ownerLogin.data.user?.admin === true && ownerLogin.data.user.id === 'g-owner', JSON.stringify(ownerLogin.data))
  check('профіль містить дані Google (ім\'я, фото)', ownerLogin.data.user?.gname === "Ім'я g-owner" && ownerLogin.data.user?.gphoto === 'https://example.com/g-owner.jpg')
  const OWNER = ownerLogin.data.token
  const ownerSync = await call('/sync', { since: 0 }, OWNER)
  check('старі нотатки перейшли до профілю власника', ownerSync.data.notes.some((n) => n.id === 'legacy-note-1'), JSON.stringify(ownerSync.data).slice(0, 200))
  const oldAfter = await call('/sync', { since: 0 }, 'old-device-token')
  check('старий ключ тепер працює з профілем власника', oldAfter.data.notes.some((n) => n.id === 'legacy-note-1'))
  const masterAfter = await get('/me', MASTER)
  check('головний ключ тепер веде до профілю власника', masterAfter.data?.user?.id === 'g-owner', JSON.stringify(masterAfter.data))

  // --- чужа адреса: спершу заборонено
  const strangerToken = mint('g-bob', 'bob@example.com')
  const denied = await call('/auth/google', { idToken: strangerToken })
  check('чужу адресу не пускає (403)', denied.status === 403 && !denied.data?.token, `status=${denied.status}`)

  // --- адмін-панель: лише для адміністраторів
  const stateOwner = await get('/admin/state', OWNER)
  check('адміністратор бачить стан', stateOwner.status === 200 && stateOwner.data.open === false && Array.isArray(stateOwner.data.allowed) && stateOwner.data.admins.includes('owner@example.com'), JSON.stringify(stateOwner.data))
  const addBob = await call('/admin/allow', { email: ' Bob@Example.com ' }, OWNER)
  check('адміністратор додає адресу (приводиться до малих літер)', addBob.status === 200 && addBob.data.allowed.some((a) => a.email === 'bob@example.com'), JSON.stringify(addBob.data))
  const badEmail = await call('/admin/allow', { email: 'не пошта' }, OWNER)
  check('некоректну адресу відхиляє', badEmail.status === 400)

  const bobLogin = await call('/auth/google', { idToken: strangerToken, name: 'Телефон Боба' })
  check('додана адреса входить, профіль окремий', bobLogin.status === 200 && bobLogin.data.user.id === 'g-bob' && bobLogin.data.user.admin === false, JSON.stringify(bobLogin.data))
  const BOB = bobLogin.data.token

  const bobAdmin = await get('/admin/state', BOB)
  check('звичайний користувач не має доступу до адмін-панелі (403)', bobAdmin.status === 403, `status=${bobAdmin.status}`)
  const bobAllow = await call('/admin/allow', { email: 'eve@example.com' }, BOB)
  check('звичайний користувач не може додавати адреси', bobAllow.status === 403)
  const bobOpen = await call('/admin/open', { open: true }, BOB)
  check('звичайний користувач не може вмикати вільний вхід', bobOpen.status === 403)

  // --- ізоляція даних між профілями (однакові id колекції, різний вміст)
  await call('/sync', { since: 0, notes: [note('n-shared-id', 'ТЕКСТ ВЛАСНИКА')], collections: [inbox] }, OWNER)
  await call('/sync', { since: 0, notes: [note('n-shared-id', 'текст Боба'), note('n-bob', 'лише Боба')], collections: [{ ...inbox, name: 'Інбокс Боба' }] }, BOB)
  const ownerView = await call('/sync', { since: 0, counts: true }, OWNER)
  const bobView = await call('/sync', { since: 0, counts: true }, BOB)
  check('власник бачить свою нотатку з тим самим id', ownerView.data.notes.find((n) => n.id === 'n-shared-id')?.text === 'ТЕКСТ ВЛАСНИКА')
  check('Боб бачить свою, а не власника', bobView.data.notes.find((n) => n.id === 'n-shared-id')?.text === 'текст Боба')
  check('Боб не бачить старих нотаток власника', !bobView.data.notes.some((n) => n.id === 'legacy-note-1'))
  check('власник не бачить нотаток Боба', !ownerView.data.notes.some((n) => n.id === 'n-bob'))
  check('колекції з однаковим id не змішуються', bobView.data.collections.find((c) => c.id === 'inbox')?.name === 'Інбокс Боба' && ownerView.data.collections.find((c) => c.id === 'inbox')?.name === 'Без теки')
  check('лічильники окремі', bobView.data.counts.notes === 2 && ownerView.data.counts.notes >= 2, JSON.stringify([bobView.data.counts, ownerView.data.counts]))

  // видалення одного профілю не чіпає іншого
  await call('/sync', { since: 0, tombstones: [{ id: 'n-shared-id', kind: 'note', at: Date.now() }] }, BOB)
  const ownerAfterDel = await call('/sync', { since: 0 }, OWNER)
  check('видалення в профілі Боба не чіпає нотатку власника', ownerAfterDel.data.notes.some((n) => n.id === 'n-shared-id'))

  // --- версії, картинки, посилання, пристрої: окремо для кожного
  await call('/versions/save', { noteId: 'n-shared-id', title: 't', text: 'знімок власника' }, OWNER)
  const bobVers = await call('/versions', { id: 'n-shared-id' }, BOB)
  check('версії власника не видно Бобу', bobVers.data.versions.length === 0, JSON.stringify(bobVers.data))
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  await call('/files/put', { id: 'img-owner-1', mime: 'image/png', data: png }, OWNER)
  const bobFile = await call('/files/get', { id: 'img-owner-1' }, BOB)
  const ownFile = await call('/files/get', { id: 'img-owner-1' }, OWNER)
  check('картинка власника недоступна Бобу, а власнику доступна', bobFile.status === 404 && ownFile.status === 200)
  const voice = await call('/files/put', { id: 'voice-owner-1', mime: 'audio/webm', data: 'aGVsbG8=' }, OWNER)
  const html = await call('/files/put', { id: 'html-owner-1', mime: 'text/html', data: 'aGVsbG8=' }, OWNER)
  check('аудіозапис приймається, інші типи файлів ні', voice.status === 200 && html.status === 415, `${voice.status} ${html.status}`)
  const sh = await call('/share/create', { noteId: 'n-shared-id', title: 'T', text: 'читання ![](mn:img-owner-1)', ttlDays: 1 }, OWNER)
  const shGet = await call('/share/get', { token: sh.data.token })
  check('посилання для читання працює без ключа й віддає картинку власника', shGet.status === 200 && !!shGet.data.images?.['img-owner-1'], JSON.stringify(shGet.data).slice(0, 200))
  const ownerDevices = await get('/devices', OWNER)
  const bobDevices = await get('/devices', BOB)
  check('списки пристроїв окремі', bobDevices.data.devices.length === 1 && ownerDevices.data.devices.length >= 2, JSON.stringify([ownerDevices.data.devices.length, bobDevices.data.devices.length]))
  const ownerDeviceId = ownerDevices.data.devices[0].id
  await call('/devices/revoke', { id: ownerDeviceId }, BOB)
  const ownerDevices2 = await get('/devices', OWNER)
  check('Боб не може відключити пристрій власника', ownerDevices2.data.devices.some((d) => d.id === ownerDeviceId))

  // --- профіль: ім'я, фото й налаштування зливаються по пунктах
  const t = Date.now()
  const p1 = await call('/profile/sync', { prefs: { 'profile.name': { v: 'Михайло', t }, 'settings.theme': { v: 'dark', t } } }, OWNER)
  check('профіль зберігає ім\'я й налаштування', p1.status === 200 && p1.data.prefs['profile.name'].v === 'Михайло' && p1.data.prefs['settings.theme'].v === 'dark', JSON.stringify(p1.data))
  const p2 = await call('/profile/sync', { prefs: { 'settings.theme': { v: 'light', t: t - 5000 }, 'settings.font': { v: 'inter', t } } }, OWNER)
  check('старіша зміна пункту не перемагає, нові пункти додаються', p2.data.prefs['settings.theme'].v === 'dark' && p2.data.prefs['settings.font'].v === 'inter', JSON.stringify(p2.data))
  const p3 = await call('/profile/sync', { prefs: { 'settings.theme': { v: 'light', t: t + 5000 } } }, OWNER)
  check('новіша зміна пункту перемагає', p3.data.prefs['settings.theme'].v === 'light')
  const bobMe = await get('/me', BOB)
  check('налаштування профілів окремі', bobMe.data.prefs['settings.theme'] === undefined)
  const ownerMe = await get('/me', OWNER)
  check('/me повертає ім\'я профілю й налаштування', ownerMe.data.prefs['profile.name'].v === 'Михайло' && ownerMe.data.admin === true)
  const badKey = await call('/profile/sync', { prefs: { 'погане ключ!': { v: 1, t } } }, OWNER)
  check('некоректні ключі ігноруються', !('погане ключ!' in badKey.data.prefs))

  // --- вільний вхід
  const eveToken = mint('g-eve', 'eve@example.com')
  const eve1 = await call('/auth/google', { idToken: eveToken })
  check('поки вільний вхід вимкнено, Єва не входить', eve1.status === 403)
  const open = await call('/admin/open', { open: true }, OWNER)
  check('адміністратор вмикає вільний вхід', open.status === 200 && open.data.open === true)
  const eve2 = await call('/auth/google', { idToken: eveToken })
  check('з вільним входом Єва входить без дозволу', eve2.status === 200 && eve2.data.user.id === 'g-eve')
  const closed = await call('/admin/open', { open: false }, OWNER)
  check('адміністратор вимикає вільний вхід', closed.data.open === false)
  const eve3 = await call('/auth/google', { idToken: eveToken })
  check('після вимкнення Єва знову не входить', eve3.status === 403)

  // --- відкликання дозволу: ключі припиняють діяти
  const unallow = await call('/admin/unallow', { email: 'bob@example.com' }, OWNER)
  check('адміністратор прибирає адресу', unallow.status === 200 && !unallow.data.allowed.some((a) => a.email === 'bob@example.com'))
  const bobAfter = await call('/sync', { since: 0 }, BOB)
  check('ключі Боба більше не діють (401)', bobAfter.status === 401, `status=${bobAfter.status}`)
  const bobLogin2 = await call('/auth/google', { idToken: strangerToken })
  check('Боб не може увійти знову', bobLogin2.status === 403)

  // --- призначення адміна
  await call('/admin/allow', { email: 'carol@example.com' }, OWNER)
  const carol = await call('/auth/google', { idToken: mint('g-carol', 'carol@example.com') })
  const role = await call('/admin/role', { id: 'g-carol', admin: true }, OWNER)
  check('адміністратор призначає іншого адміністратора', role.status === 200 && role.data.users.find((u) => u.id === 'g-carol')?.admin === true)
  const carolState = await get('/admin/state', carol.data.token)
  check('новий адміністратор бачить панель', carolState.status === 200)
  const demoteOwner = await call('/admin/role', { id: 'g-owner', admin: false }, carol.data.token)
  check('головного адміністратора не можна понизити', demoteOwner.status === 400)

  // --- пристрої профілю: код підключення
  const pair = await call('/pair/create', {}, carol.data.token)
  const claim = await call('/pair/claim', { code: pair.data.code, name: 'Другий пристрій' })
  const viaPair = await call('/sync', { since: 0 }, claim.data.token)
  const carolDevs = await get('/devices', carol.data.token)
  check('пристрій, підключений кодом, потрапляє в профіль того, хто створив код', viaPair.status === 200 && carolDevs.data.devices.some((d) => d.name === 'Другий пристрій'))
  // --- імпорт календаря: перевірка посилань (самого завантаження з мережі тут немає)
  const icsNoAuth = await call('/ics/fetch', { url: 'https://example.com/a.ics' })
  check('імпорт календаря без ключа заборонено (401)', icsNoAuth.status === 401)
  for (const [name, url] of Object.entries({
    'не посилання': 'не посилання',
    'http без шифрування': 'http://example.com/a.ics',
    'localhost': 'https://localhost/a.ics',
    'IP-адреса': 'https://10.0.0.5/a.ics',
    'домен без крапки': 'https://intranet/a.ics',
  })) {
    const r = await call('/ics/fetch', { url }, carol.data.token)
    check(`імпорт календаря відхиляє: ${name}`, r.status === 400, `status=${r.status}`)
  }
  // --- нагадування про події щоденника (push)
  const t0 = Date.now()
  const evNoAuth = await call('/push/events', { items: [] })
  check('події для push без ключа заборонено (401)', evNoAuth.status === 401)
  const evBad = await call('/push/events', { items: 'x' }, carol.data.token)
  check('події для push: некоректний запит відхиляється (400)', evBad.status === 400)
  const evOk = await call(
    '/push/events',
    {
      items: [
        { k: 'a|2026-12-01', at: t0 + 3_600_000, t: 'Лікар · 10:00' },
        { k: 'b|2026-12-02', at: t0 + 7_200_000, t: 'Обід' },
        { k: 'old', at: t0 - 86_400_000, t: 'Минуле' },
        { k: 'far', at: t0 + 90 * 86_400_000, t: 'Надто далеке' },
        { k: 1, at: t0 + 1000, t: 'Без ключа' },
      ],
    },
    carol.data.token,
  )
  check('події для push: приймаються лише коректні й найближчі', evOk.status === 200 && evOk.data.count === 2, JSON.stringify(evOk.data))
  const evReplace = await call('/push/events', { items: [{ k: 'c|2026-12-03', at: t0 + 3_600_000, t: 'Нове' }] }, carol.data.token)
  check('події для push: список замінюється', evReplace.status === 200 && evReplace.data.count === 1)
  const evClear = await call('/push/events', { items: [] }, carol.data.token)
  check('події для push: порожній список очищає', evClear.status === 200 && evClear.data.count === 0)
  // --- наскрізне шифрування
  await call('/admin/allow', { email: 'dave@example.com' }, OWNER)
  const dave = (await call('/auth/google', { idToken: mint('g-dave', 'dave@example.com') })).data.token
  const kb = { v: 1, salt: 'c2FsdA==', iter: 600000, wrapped: 'aXY=:Y3Q=', check: 'aXY=:Y3Q=' }
  const t1 = Date.now() - 5000
  await call('/sync', { since: 0, notes: [note('plain-1', 'відкритий текст', t1)], collections: [inbox] }, dave)
  await call('/files/put', { id: 'plainfile1', mime: 'image/png', data: 'aGVsbG8=' }, dave)
  check('до шифрування сервер не має в\'язки', (await get('/e2e/keybag', dave)).data?.keybag === null)
  check('шифрування без ключа заборонено (401)', (await call('/e2e/enable', { keybag: kb })).status === 401)
  check('некоректна в\'язка відхиляється (400)', (await call('/e2e/enable', { keybag: { v: 1 } }, dave)).status === 400)
  const enOk = await call('/e2e/enable', { keybag: kb }, dave)
  check('шифрування вмикається', enOk.status === 200)
  check('в\'язку можна отримати', (await get('/e2e/keybag', dave)).data?.keybag?.salt === kb.salt)
  check('повторне вмикання відхиляється (409)', (await call('/e2e/enable', { keybag: kb }, dave)).status === 409)
  await call('/admin/allow', { email: 'erin@example.com' }, OWNER)
  const erin = (await call('/auth/google', { idToken: mint('g-erin', 'erin@example.com') })).data.token
  const bobKb = await get('/e2e/keybag', erin)
  check('в\'язка іншого профілю невидима', bobKb.data?.keybag === null)

  const plainTry = await call('/sync', { since: 0, notes: [note('plain-2', 'витік', Date.now())] }, dave)
  check('відкритий текст у зашифрованому профілі відхиляється (409)', plainTry.status === 409 && plainTry.data?.e2e === true)
  const plainColTry = await call('/sync', { since: 0, collections: [inbox] }, dave)
  check('відкрита тека в зашифрованому профілі відхиляється (409)', plainColTry.status === 409)

  const t2 = Date.now() - 4000
  const e1 = await call('/sync', { since: 0, notes: [{ id: 'enc-1', eid: 'dev-a-1', enc: 'mne1:AAA', updated: t2 }], collections: [{ id: 'col-1', updated: t2, enc: 'mne1:BBB' }] }, dave)
  check('шифрований запис приймається', e1.status === 200 && e1.data.e2e === true)
  check('відповідь містить шифртекст нотатки', e1.data.entries?.some((e) => e.id === 'enc-1' && e.eid === 'dev-a-1' && e.enc === 'mne1:AAA'))
  check('зашифрована тека повертається', e1.data.collections?.some((c) => c.id === 'col-1' && c.enc === 'mne1:BBB'))
  await call('/sync', { since: 0, notes: [{ id: 'enc-1', eid: 'dev-b-1', enc: 'mne1:CCC', updated: t2 + 1 }] }, dave)
  const both = await call('/sync', { since: 0 }, dave)
  check('два пристрої: сервер тримає обидва стани', both.data.entries.filter((e) => e.id === 'enc-1').length === 2)
  const merged = await call('/sync', { since: 0, notes: [{ id: 'enc-1', eid: 'dev-a-2', enc: 'mne1:DDD', updated: t2 + 2, supersedes: ['dev-a-1', 'dev-b-1'] }] }, dave)
  const after = await call('/sync', { since: 0 }, dave)
  check('злитий стан витісняє старі записи', after.data.entries.filter((e) => e.id === 'enc-1').map((e) => e.eid).join() === 'dev-a-2' && merged.status === 200)
  const incr = await call('/sync', { since: after.data.now }, dave)
  check('без змін нових записів немає', incr.data.entries.length === 0)
  for (let i = 0; i < 14; i++) await call('/sync', { since: 0, notes: [{ id: 'enc-cap', eid: `cap-${i}-xx`, enc: 'mne1:x', updated: t2 + i }] }, dave)
  check('на нотатку не більше 10 записів', (await call('/sync', { since: 0 }, dave)).data.entries.filter((e) => e.id === 'enc-cap').length === 10)
  check('записи без eid ігноруються', (await call('/sync', { since: 0, notes: [{ id: 'enc-bad', eid: '!', enc: 'mne1:x', updated: t2 }] }, dave)).data.entries.every((e) => e.id !== 'enc-bad'))
  const remindOnly = await call('/sync', { since: 0, notes: [{ id: 'enc-rem', eid: 'rem-1-xx', enc: 'mne1:x', updated: t2, remind: Date.now() + 3_600_000 }] }, dave)
  check('нагадування передається відкритим часом', remindOnly.status === 200)

  check('відкрита картинка в зашифрованому профілі відхиляється (409)', (await call('/files/put', { id: 'plainfile2', mime: 'image/png', data: 'aGVsbG8=' }, dave)).status === 409)
  const encFile = await call('/files/put', { id: 'encfile001', mime: 'application/x-mnemos-enc', data: 'aXY=:Y3Q=' }, dave)
  check('зашифрована картинка приймається', encFile.status === 200)
  const bobTok = erin
  check('зашифрований файл не приймається у відкритому профілі', (await call('/files/put', { id: 'encfile002', mime: 'application/x-mnemos-enc', data: 'aXY=' }, bobTok)).status === 415)
  const link = await call('/share/create', { noteId: 'enc-1', title: 'T', text: 'a ![](mn:plainfile1) b ![](mn:encfile001)', ttlDays: 1 }, dave)
  check('зашифрований профіль просить копії файлів для посилання', link.status === 200 && link.data.needFiles === true, JSON.stringify(link.data))
  const copy = await call('/share/file', { token: link.data.token, id: 'encfile001', mime: 'audio/webm', data: 'aGVsbG8=' }, dave)
  const alien = await call('/share/file', { token: link.data.token, id: 'other-file', mime: 'image/png', data: 'aGVsbG8=' }, dave)
  const stranger = await call('/share/file', { token: link.data.token, id: 'encfile001', mime: 'image/png', data: 'aGVsbG8=' }, bobTok)
  check('копія приймається лише власникові й лише для згаданого файлу', copy.status === 200 && alien.status === 400 && stranger.status === 400, [copy.status, alien.status, stranger.status].join(' '))
  const opened = await call('/share/get', { token: link.data.token })
  check('посилання віддає відкриту копію, а не шифртекст', opened.data.images?.encfile001?.mime === 'audio/webm' && Object.values(opened.data.images).every((f) => f.mime !== 'application/x-mnemos-enc'), JSON.stringify(opened.data.images))
  await call('/share/revoke', { noteId: 'enc-1' }, dave)
  check('вимкнене посилання не відкривається', (await call('/share/get', { token: link.data.token })).status === 404)
  check('версії на сервері вимкнені (403)', (await call('/versions/save', { noteId: 'enc-1', title: 'x', text: 'y' }, dave)).status === 403)

  // Шифрована тека з тим самим часом змін замінює відкриту (інакше очищення видалило б її зовсім)
  await call('/sync', { since: 0, collections: [{ id: 'inbox', updated: inbox.updated, enc: 'mne1:ZZZ' }] }, dave)
  const purge = await call('/e2e/purge', {}, dave)
  check('очищення видаляє відкриті копії', purge.status === 200 && purge.data.notes >= 1, JSON.stringify(purge.data))
  const fPlain = await call('/files/get', { id: 'plainfile1' }, dave)
  check('відкрита картинка видалена', fPlain.status === 404)
  const fEnc = await call('/files/get', { id: 'encfile001' }, dave)
  check('зашифрована картинка лишилась', fEnc.status === 200 && fEnc.data.mime === 'application/x-mnemos-enc')
  check('очищення без шифрування відхиляється (400)', (await call('/e2e/purge', {}, bobTok)).status === 400)
  const afterPurge = await call('/sync', { since: 0 }, dave)
  check('після очищення відкритих нотаток немає, а шифровані є', afterPurge.data.notes.length === 0 && afterPurge.data.entries.some((e) => e.id === 'enc-1'))
  check('після очищення тека лишилась у шифрованому вигляді', afterPurge.data.collections.some((c) => c.id === 'inbox' && c.enc === 'mne1:ZZZ') && afterPurge.data.collections.every((c) => typeof c.enc === 'string'))

  await call('/sync', { since: 0, tombstones: [{ id: 'enc-1', kind: 'note', at: Date.now() }] }, dave)
  const e2eAfterDel = await call('/sync', { since: 0 }, dave)
  check('видалення прибирає записи журналу', e2eAfterDel.data.entries.every((e) => e.id !== 'enc-1') && e2eAfterDel.data.tombstones.some((t) => t.id === 'enc-1'))
  const resurrect = await call('/sync', { since: 0, notes: [{ id: 'enc-1', eid: 'old-xx-1', enc: 'mne1:x', updated: t2 }] }, dave)
  check('застарілий запис не воскрешає видалену нотатку', resurrect.data.entries.every((e) => e.id !== 'enc-1'))
  const cfg = await get('/auth/config')
  check('конфігурація входу повідомляє про шифрування за замовчуванням', typeof cfg.data?.e2eDefault === 'boolean')
  // --- видалення профілю
  await call('/sync', { since: 0, notes: [note('del-1', 'для видалення')], collections: [inbox] }, carol.data.token)
  const delNo = await call('/profile/delete', {}, carol.data.token)
  check('видалення без підтвердження відхиляється', delNo.status === 400)
  const delNoAuth = await call('/profile/delete', { confirm: true })
  check('видалення без ключа заборонено (401)', delNoAuth.status === 401)
  const delOk = await call('/profile/delete', { confirm: true }, carol.data.token)
  check('профіль видаляється', delOk.status === 200)
  const afterDel = await call('/sync', { since: 0 }, carol.data.token)
  check('ключі видаленого профілю більше не діють (401)', afterDel.status === 401)} finally {
  jwks.close()
}
console.log(`\nУсього: ${passed} успішно, ${failed} з помилками`)
process.exit(failed ? 1 : 0)
