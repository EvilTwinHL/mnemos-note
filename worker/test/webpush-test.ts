// Перевірка Web Push: шифрування aes128gcm розшифровується так, як це робить браузер, а підпис VAPID сходиться.
// Запуск: npx tsx worker/test/webpush-test.ts
import { b64uDecode, b64uEncode, encryptPayload, generateVapidKeys } from '../src/webpush'

let failed = 0
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}
const enc = new TextEncoder()
const dec = new TextDecoder()
const cat = (...p: Uint8Array[]) => {
  const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0))
  let o = 0
  for (const x of p) (out.set(x, o), (o += x.length))
  return out
}
const hkdf = async (ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, n: number) =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8))

// «Браузер»: ключова пара отримувача й секрет автентифікації
const ua = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey))
const authSecret = crypto.getRandomValues(new Uint8Array(16))
const sub = { p256dh: b64uEncode(uaPublic), auth: b64uEncode(authSecret) }

const message = JSON.stringify({ t: 'Нагадування: зустріч 😀', id: 'note-1' })
const body = await encryptPayload(sub, enc.encode(message))

// Розбір запису (RFC 8188): salt(16) rs(4) idlen(1) keyid(65) ciphertext
const salt = body.slice(0, 16)
const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0)
const idlen = body[20]
const asPublic = body.slice(21, 21 + idlen)
const cipher = body.slice(21 + idlen)
check('заголовок: розмір запису 4096, ключ 65 байт', rs === 4096 && idlen === 65)

const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256))
const ikm = await hkdf(shared, authSecret, cat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32)
const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16)
const nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12)
const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), cipher))
check('останній байт це роздільник 0x02', plain[plain.length - 1] === 2)
check('текст розшифровується без втрат', dec.decode(plain.slice(0, -1)) === message)

// VAPID: ключ має правильний формат і підпис перевіряється відкритим ключем
const keys = await generateVapidKeys()
check('відкритий ключ VAPID: 65 байт, починається з 0x04', b64uDecode(keys.publicKey).length === 65 && b64uDecode(keys.publicKey)[0] === 4)
const jwk = JSON.parse(keys.privateJwk)
const signer = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
const verifier = await crypto.subtle.importKey('raw', b64uDecode(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, enc.encode('x.y'))
check('підпис ES256 має 64 байти й перевіряється', sig.byteLength === 64 && (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, sig, enc.encode('x.y'))))

if (failed) {
  console.log(`\nПровалено: ${failed}`)
  process.exit(1)
}
console.log('\nУсе гаразд')
