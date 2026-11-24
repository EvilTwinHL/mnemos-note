// Тест входу через Google на локальному сервері (wrangler dev) без справжнього Google.
// Скрипт сам піднімає «підроблений Google»: віддає відкриті ключі й підписує тестові токени.
//
// Запуск:
//   1) у worker/.dev.vars: SYNC_TOKEN=..., GOOGLE_CLIENT_ID=test-client, ALLOWED_EMAILS=owner@example.com,
//      GOOGLE_JWKS_URL=http://localhost:8790/jwks
//   2) npx wrangler dev --port 8787 --local
//   3) node worker/test/auth-test.mjs
import { createServer } from 'node:http'
import { generateKeyPairSync, createSign } from 'node:crypto'

const SERVER = process.env.SERVER ?? 'http://localhost:8787'
const CLIENT_ID = 'test-client'
const OWNER = 'owner@example.com'

const b64u = (b) => Buffer.from(b).toString('base64url')
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const other = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', alg: 'RS256', use: 'sig' }

function mint(overrides = {}, { key = privateKey, kid = 'test-key-1', alg = 'RS256' } = {}) {
  const now = Math.floor(Date.now() / 1000)
  const payload = { iss: 'https://accounts.google.com', aud: CLIENT_ID, sub: 'g-test', email: OWNER, email_verified: true, iat: now, exp: now + 3600, ...overrides }
  const head = b64u(JSON.stringify({ alg, kid, typ: 'JWT' }))
  const body = b64u(JSON.stringify(payload))
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key)
  return `${head}.${body}.${b64u(sig)}`
}

const jwks = createServer((req, res) => {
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
const post = async (path, body, token) => {
  const res = await fetch(SERVER + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body ?? {}),
  })
  let data = null
  try { data = await res.json() } catch { /* без JSON */ }
  return { status: res.status, data }
}

try {
  const cfg = await (await fetch(SERVER + '/auth/config')).json()
  check('config: вхід увімкнено й видно ідентифікатор клієнта', cfg.enabled === true && cfg.googleClientId === CLIENT_ID, JSON.stringify(cfg))

  // --- вхід у браузері
  const ok = await post('/auth/google', { idToken: mint(), name: 'Тестовий браузер' })
  check('google: правильний токен дає ключ пристрою', ok.status === 200 && ok.data?.token?.length >= 40, JSON.stringify(ok))
  const sync1 = await post('/sync', { since: 0, counts: true }, ok.data?.token)
  check('google: ключ пристрою працює для /sync, відповідь має лічильники', sync1.status === 200 && typeof sync1.data?.counts?.notes === 'number', JSON.stringify(sync1).slice(0, 200))

  const bad = {
    'чужий aud (інший застосунок)': await post('/auth/google', { idToken: mint({ aud: 'other-app' }) }),
    'пошта не зі списку': await post('/auth/google', { idToken: mint({ email: 'stranger@example.com' }) }),
    'прострочений токен': await post('/auth/google', { idToken: mint({ exp: Math.floor(Date.now() / 1000) - 60 }) }),
    'пошта не підтверджена': await post('/auth/google', { idToken: mint({ email_verified: false }) }),
    'чужий видавець': await post('/auth/google', { idToken: mint({ iss: 'https://evil.example' }) }),
    'підпис іншим ключем': await post('/auth/google', { idToken: mint({}, { key: other.privateKey }) }),
    'невідомий kid': await post('/auth/google', { idToken: mint({}, { kid: 'nope' }) }),
    'алгоритм none': await post('/auth/google', { idToken: `${b64u('{"alg":"none","kid":"test-key-1"}')}.${b64u(JSON.stringify({ aud: CLIENT_ID, email: OWNER, email_verified: true, iss: 'accounts.google.com', exp: 9999999999 }))}.` }),
    'порожній токен': await post('/auth/google', { idToken: '' }),
  }
  for (const [name, r] of Object.entries(bad)) check(`google відхиляє: ${name}`, r.status >= 400 && !r.data?.token, `status=${r.status}`)
  check('google: чужа пошта дає 403', bad['пошта не зі списку'].status === 403, `status=${bad['пошта не зі списку'].status}`)
  // токен із підробленим вмістом (змінили пошту, підпис лишився)
  const real = mint().split('.')
  const forged = `${real[0]}.${b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: CLIENT_ID, email: 'stranger@example.com', email_verified: true, exp: 9999999999 }))}.${real[2]}`
  const f = await post('/auth/google', { idToken: forged })
  check('google відхиляє: підроблений вміст токена', f.status === 401 && !f.data?.token, `status=${f.status}`)

  // --- вхід Windows-застосунку через браузер
  const start = await post('/auth/device/start', { name: 'Windows-застосунок' })
  check('device: початок входу дає два коди', start.status === 200 && start.data?.deviceCode && start.data?.userCode?.length === 8, JSON.stringify(start))
  const p1 = await post('/auth/device/poll', { deviceCode: start.data.deviceCode })
  check('device: до підтвердження статус «очікує»', p1.status === 200 && p1.data?.status === 'pending', JSON.stringify(p1))
  const wrongCode = await post('/auth/device/approve', { userCode: 'ZZZZZZZZ', idToken: mint() })
  check('device: невідомий короткий код відхилено', wrongCode.status === 400, `status=${wrongCode.status}`)
  const strangerApprove = await post('/auth/device/approve', { userCode: start.data.userCode, idToken: mint({ email: 'stranger@example.com' }) })
  check('device: чужа пошта не може підтвердити вхід', strangerApprove.status === 403, `status=${strangerApprove.status}`)
  const p2 = await post('/auth/device/poll', { deviceCode: start.data.deviceCode })
  check('device: після спроби чужого запит усе ще очікує', p2.data?.status === 'pending', JSON.stringify(p2))
  const approve = await post('/auth/device/approve', { userCode: start.data.userCode.toLowerCase(), idToken: mint() })
  check('device: власник підтверджує вхід', approve.status === 200 && approve.data?.ok === true, JSON.stringify(approve))
  const p3 = await post('/auth/device/poll', { deviceCode: start.data.deviceCode })
  check('device: застосунок отримує ключ', p3.data?.status === 'approved' && p3.data?.token?.length >= 40, JSON.stringify(p3))
  const useIt = await post('/sync', { since: 0 }, p3.data?.token)
  check('device: отриманий ключ працює', useIt.status === 200, `status=${useIt.status}`)
  const p4 = await post('/auth/device/poll', { deviceCode: start.data.deviceCode })
  check('device: ключ віддається лише один раз', p4.status === 410, `status=${p4.status}`)
  const again = await post('/auth/device/approve', { userCode: start.data.userCode, idToken: mint() })
  check('device: повторно підтвердити той самий код не можна', again.status === 400, `status=${again.status}`)
  const noCode = await post('/auth/device/poll', { deviceCode: 'not-a-real-code' })
  check('device: вигаданий довгий код дає 410', noCode.status === 410, `status=${noCode.status}`)

  // --- пристрої видно у списку й їх можна відключити
  const list = await (await fetch(SERVER + '/devices', { headers: { authorization: `Bearer ${ok.data.token}` } })).json()
  check('devices: пристрої з входу видно у списку', list.devices?.some((d) => d.name === 'Тестовий браузер') && list.devices?.some((d) => d.name === 'Windows-застосунок'), JSON.stringify(list))
  const rev = await post('/devices/revoke', { id: ok.data.deviceId }, ok.data.token)
  const after = await post('/sync', { since: 0 }, ok.data.token)
  check('devices: відключений пристрій більше не має доступу', rev.status === 200 && after.status === 401, `revoke=${rev.status} after=${after.status}`)
} catch (e) {
  failed++
  console.log('FAIL помилка тесту:', e)
} finally {
  jwks.close()
}
console.log(`\nРезультат: ${passed} успішно, ${failed} невдало`)
process.exit(failed ? 1 : 0)
