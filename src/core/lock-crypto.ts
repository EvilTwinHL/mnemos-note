// Шифрування тексту нотатки паролем (AES-GCM 256, ключ із пароля через PBKDF2-SHA256, 250 000 кроків).
// У нотатці лишається лише шифртекст виду mnlock1:сіль:вектор:дані. Без пароля текст не відновити ні на пристрої, ні на сервері.
import { fromB64, toB64 } from './crdt-core'

import { tt } from './i18n'
export const LOCK_PREFIX = 'mnlock1:'
const ITERATIONS = 250_000

export const isCipher = (text: string): boolean => text.startsWith(LOCK_PREFIX)

const enc = new TextEncoder()
const dec = new TextDecoder()
const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer

export async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: buf(salt), iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export const newSalt = (): Uint8Array => crypto.getRandomValues(new Uint8Array(16))

/** Шифрує текст готовим ключем (новий випадковий вектор щоразу) */
export async function encryptWith(key: CryptoKey, salt: Uint8Array, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(iv) }, key, enc.encode(plain)))
  return `${LOCK_PREFIX}${toB64(salt)}:${toB64(iv)}:${toB64(ct)}`
}

/** Сіль із шифртексту (потрібна, щоб вивести той самий ключ із пароля) */
export function saltOf(cipher: string): Uint8Array | null {
  const parts = cipher.slice(LOCK_PREFIX.length).split(':')
  return parts.length === 3 ? fromB64(parts[0]) : null
}

/** Розшифровує; кидає помилку, якщо пароль неправильний чи текст пошкоджено */
export async function decryptWith(key: CryptoKey, cipher: string): Promise<string> {
  const parts = cipher.slice(LOCK_PREFIX.length).split(':')
  if (parts.length !== 3) throw new Error(tt('Пошкоджений шифртекст'))
  const iv = fromB64(parts[1])
  const ct = fromB64(parts[2])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf(iv) }, key, buf(ct))
  return dec.decode(plain)
}
