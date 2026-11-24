// Перевірка входу через Google (ID-токен).
// Сервер не зберігає паролів і не потребує секрету клієнта Google: достатньо відкритого ідентифікатора
// клієнта (GOOGLE_CLIENT_ID). Хто має доступ, вирішує index.ts: адміни з ALLOWED_EMAILS, список дозволених
// пошт у базі й режим вільного входу. Токен підписаний Google; підпис перевіряється відкритими ключами Google (JWKS).

export interface GoogleEnv {
  GOOGLE_CLIENT_ID?: string
  /** Пошти адміністраторів через кому: вони завжди мають доступ і керують списком дозволених */
  ALLOWED_EMAILS?: string
  /** Для тестів: адреса, звідки брати відкриті ключі (за замовчуванням ключі Google) */
  GOOGLE_JWKS_URL?: string
}

/** Помилка входу з готовим кодом відповіді */
export class AuthError extends Error {
  status: number
  constructor(message: string, status = 401) {
    super(message)
    this.status = status
  }
}

interface Jwk {
  kid: string
  kty: string
  alg?: string
  n: string
  e: string
}

const DEFAULT_JWKS = 'https://www.googleapis.com/oauth2/v3/certs'
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com']

let cache: { url: string; keys: Jwk[]; until: number } | null = null

export const googleEnabled = (env: GoogleEnv) => !!env.GOOGLE_CLIENT_ID

/** Те, що ми беремо з токена Google: стабільний ідентифікатор профілю, пошта, ім'я й фото */
export interface GoogleUser {
  sub: string
  email: string
  name: string
  picture: string
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const decodeJson = (s: string) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)))

async function loadKeys(env: GoogleEnv, force = false): Promise<Jwk[]> {
  const url = env.GOOGLE_JWKS_URL || DEFAULT_JWKS
  const now = Date.now()
  if (!force && cache && cache.url === url && cache.until > now) return cache.keys
  const res = await fetch(url)
  if (!res.ok) throw new AuthError('Не вдалося отримати ключі Google для перевірки входу', 502)
  const data = (await res.json()) as { keys?: Jwk[] }
  cache = { url, keys: data.keys ?? [], until: now + 60 * 60 * 1000 }
  return cache.keys
}

/**
 * Перевіряє токен Google і повертає дані профілю.
 * Відхиляє: чужий підпис, чужий застосунок (aud), прострочений токен, непідтверджену пошту.
 * Чи має акаунт доступ до сервера, перевіряє index.ts.
 */
export async function verifyGoogleIdToken(idToken: string, env: GoogleEnv): Promise<GoogleUser> {
  if (!googleEnabled(env)) throw new AuthError('Вхід через Google ще не налаштований на сервері', 503)
  const parts = String(idToken ?? '').split('.')
  if (parts.length !== 3) throw new AuthError('Некоректний токен входу', 400)

  let header: { alg?: string; kid?: string }
  let payload: { iss?: string; aud?: string; exp?: number; email?: string; email_verified?: boolean; sub?: string; name?: string; picture?: string }
  try {
    header = decodeJson(parts[0])
    payload = decodeJson(parts[1])
  } catch {
    throw new AuthError('Некоректний токен входу', 400)
  }
  if (header.alg !== 'RS256' || !header.kid) throw new AuthError('Непідтримуваний токен входу', 400)

  let keys = await loadKeys(env)
  let jwk = keys.find((k) => k.kid === header.kid)
  if (!jwk) {
    // Google міг оновити ключі: пробуємо ще раз без кешу
    keys = await loadKeys(env, true)
    jwk = keys.find((k) => k.kid === header.kid)
  }
  if (!jwk) throw new AuthError('Невідомий ключ підпису токена', 401)

  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  )
  if (!valid) throw new AuthError('Підпис токена недійсний', 401)

  if (!payload.iss || !ISSUERS.includes(payload.iss)) throw new AuthError('Токен видано не Google', 401)
  if (payload.aud !== env.GOOGLE_CLIENT_ID) throw new AuthError('Токен видано для іншого застосунку', 401)
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw new AuthError('Токен входу прострочений. Увійдіть знову', 401)
  const email = String(payload.email ?? '').toLowerCase()
  if (!email || payload.email_verified !== true) throw new AuthError('Пошту Google не підтверджено', 401)

  const sub = String(payload.sub ?? '')
  if (!sub) throw new AuthError('У токені немає ідентифікатора профілю', 401)
  const picture = String(payload.picture ?? '')
  return { sub, email, name: String(payload.name ?? '').slice(0, 80), picture: /^https:\/\//.test(picture) ? picture.slice(0, 500) : '' }
}
