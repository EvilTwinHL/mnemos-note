// Створює пару VAPID-ключів для Web Push. Запуск: node scripts/vapid-keys.mjs
// Виведені значення вносяться як секрети Worker (див. docs/PUSH.md); не публікуйте приватний ключ.
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const b64u = (u8) => Buffer.from(u8).toString('base64url')
const pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))
console.log('VAPID_PUBLIC  =', pub)
console.log('VAPID_PRIVATE =', jwk)