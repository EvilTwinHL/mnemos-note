// «Підроблений Google» для ручної перевірки входу в браузері: віддає відкриті ключі на /jwks
// і видає підписані тестові токени за адресою /mint?sub=ID&email=ПОШТА (з CORS).
// Запуск: node worker/test/dev-google.mjs   (сервер має мати GOOGLE_CLIENT_ID=test-client і GOOGLE_JWKS_URL=http://localhost:8790/jwks)
import { createServer } from 'node:http'
import { generateKeyPairSync, createSign } from 'node:crypto'

const b64u = (b) => Buffer.from(b).toString('base64url')
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', alg: 'RS256', use: 'sig' }

function mint(sub, email) {
  const now = Math.floor(Date.now() / 1000)
  const payload = { iss: 'https://accounts.google.com', aud: 'test-client', sub, email, email_verified: true, name: `Тест ${sub}`, picture: '', iat: now, exp: now + 3600 }
  const head = b64u(JSON.stringify({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' }))
  const body = b64u(JSON.stringify(payload))
  return `${head}.${body}.${b64u(createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey))}`
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('content-type', 'application/json')
  if (url.pathname === '/jwks') return res.end(JSON.stringify({ keys: [jwk] }))
  if (url.pathname === '/mint') return res.end(JSON.stringify({ token: mint(url.searchParams.get('sub') ?? 'g-test', url.searchParams.get('email') ?? 'owner@example.com') }))
  res.statusCode = 404
  res.end('{}')
}).listen(8790, () => console.log('fake google on 8790'))
