// Наскрізне шифрування: сервер зберігає лише шифртекст, ключ є тільки на пристроях користувача.
//
// Схема:
//  • Головний ключ (256 біт, AES-GCM) створюється випадково на першому пристрої й ніколи не залишає пристрої відкритим.
//  • Фраза користувача через PBKDF2-SHA256 дає ключ-обгортку; ним головний ключ шифрується й зберігається на сервері
//    («в’язка ключів»). Так будь-який новий пристрій відновлює головний ключ, знаючи лише фразу.
//  • Запасний шлях: «ключ відновлення» це той самий головний ключ, записаний 52 символами. Він працює без фрази.
//  • Кожен запис шифрується окремим випадковим вектором; ідентифікатор нотатки входить у «додаткові дані» AES-GCM,
//    тож сервер не може підсунути шифртекст однієї нотатки замість іншої.
import { fromB64, toB64 } from './crdt-core'

const enc = new TextEncoder()
const dec = new TextDecoder()
const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer

export const ITERATIONS = 600_000
export const ENC_PREFIX = 'mne1:'
/** Позначка файлу, зашифрованого на пристрої (замість справжнього типу, якого сервер не бачить) */
export const ENC_MIME = 'application/x-mnemos-enc'
const CHECK_TEXT = 'mnemos-e2e-v1'

/** В’язка ключів, яку зберігає сервер: без фрази чи ключа відновлення з неї нічого не витягти */
export interface KeyBag {
  v: 1
  salt: string
  iter: number
  /** Головний ключ, зашифрований ключем-обгорткою */
  wrapped: string
  /** Зашифроване службове слово: за ним перевіряється, що ключ правильний */
  check: string
}

export const generateMasterKey = (): Uint8Array => crypto.getRandomValues(new Uint8Array(32))

export const importKey = (raw: Uint8Array): Promise<CryptoKey> => crypto.subtle.importKey('raw', buf(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])

async function kek(passphrase: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: buf(salt), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

async function seal(key: CryptoKey, plain: Uint8Array, aad?: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const params: AesGcmParams = { name: 'AES-GCM', iv: buf(iv), ...(aad ? { additionalData: buf(enc.encode(aad)) } : {}) }
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, key, buf(plain)))
  return `${toB64(iv)}:${toB64(ct)}`
}

async function open(key: CryptoKey, sealed: string, aad?: string): Promise<Uint8Array> {
  const [iv, ct] = sealed.split(':')
  if (!iv || !ct) throw new Error('bad ciphertext')
  const params: AesGcmParams = { name: 'AES-GCM', iv: buf(fromB64(iv)), ...(aad ? { additionalData: buf(enc.encode(aad)) } : {}) }
  return new Uint8Array(await crypto.subtle.decrypt(params, key, buf(fromB64(ct))))
}

/** Створює в’язку ключів: головний ключ, захищений фразою */
export async function makeKeyBag(master: Uint8Array, passphrase: string, iter = ITERATIONS): Promise<KeyBag> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const wrapKey = await kek(passphrase, salt, iter)
  return {
    v: 1,
    salt: toB64(salt),
    iter,
    wrapped: await seal(wrapKey, master),
    check: await seal(await importKey(master), enc.encode(CHECK_TEXT)),
  }
}

/** Головний ключ за фразою; null, якщо фраза неправильна */
export async function unwrapMaster(bag: KeyBag, passphrase: string): Promise<Uint8Array | null> {
  try {
    const wrapKey = await kek(passphrase, fromB64(bag.salt), bag.iter)
    const master = await open(wrapKey, bag.wrapped)
    return (await masterMatches(bag, master)) ? master : null
  } catch {
    return null
  }
}

/** Чи підходить цей головний ключ до в’язки (наприклад, ключ відновлення) */
export async function masterMatches(bag: KeyBag, master: Uint8Array): Promise<boolean> {
  if (master.length !== 32) return false
  try {
    return dec.decode(await open(await importKey(master), bag.check)) === CHECK_TEXT
  } catch {
    return false
  }
}

// ---------- Ключ відновлення: 32 байти = 52 символи (Crockford base32), групами по 4 ----------
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function toRecoveryKey(master: Uint8Array): string {
  let bits = 0
  let acc = 0
  let out = ''
  for (const b of master) {
    acc = (acc << 8) | b
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(acc >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += ALPHABET[(acc << (5 - bits)) & 31]
  return out.match(/.{1,4}/g)!.join('-')
}

/** Розбирає ключ відновлення (регістр, дефіси й пробіли не важливі); null, якщо це не він */
export function fromRecoveryKey(text: string): Uint8Array | null {
  const clean = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (clean.length !== 52) return null
  let bits = 0
  let acc = 0
  const out: number[] = []
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch)
    if (v < 0) return null
    acc = (acc << 5) | v
    bits += 5
    if (bits >= 8) {
      out.push((acc >>> (bits - 8)) & 255)
      bits -= 8
      acc &= (1 << bits) - 1
    }
  }
  return out.length === 32 ? new Uint8Array(out) : null
}

// ---------- Шифрування записів ----------

/** Шифрує JSON-об’єкт; aad (id запису) прив’язує шифртекст до свого місця */
export async function encryptJson(key: CryptoKey, value: unknown, aad: string): Promise<string> {
  return ENC_PREFIX + (await seal(key, enc.encode(JSON.stringify(value)), aad))
}

export async function decryptJson<T>(key: CryptoKey, sealed: string, aad: string): Promise<T> {
  if (!sealed.startsWith(ENC_PREFIX)) throw new Error('not encrypted')
  return JSON.parse(dec.decode(await open(key, sealed.slice(ENC_PREFIX.length), aad))) as T
}

/** Файл: [довжина типу][тип][байти] під одним шифруванням, щоб тип теж лишався таємним */
export async function encryptFile(key: CryptoKey, id: string, mime: string, bytes: Uint8Array): Promise<string> {
  const m = enc.encode(mime.slice(0, 100))
  const plain = new Uint8Array(1 + m.length + bytes.length)
  plain[0] = m.length
  plain.set(m, 1)
  plain.set(bytes, 1 + m.length)
  return seal(key, plain, 'file:' + id)
}

export async function decryptFile(key: CryptoKey, id: string, sealed: string): Promise<{ mime: string; bytes: Uint8Array }> {
  const plain = await open(key, sealed, 'file:' + id)
  const n = plain[0]
  return { mime: dec.decode(plain.slice(1, 1 + n)), bytes: plain.slice(1 + n) }
}
