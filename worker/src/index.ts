// Сервер синхронізації Mnemos Note (Cloudflare Worker + D1).
//
// Профілі. Кожен акаунт Google має свій профіль: нотатки, колекції, картинки, версії, посилання для читання,
// ім'я, фото й налаштування належать профілю (поле owner). Вхід двома способами:
//  1) через Google: токен Google → профіль → ключ пристрою;
//  2) головний ключ (секрет SYNC_TOKEN) і ключі пристроїв, видані до появи профілів: вони працюють з профілем
//     адміністратора, який першим увійшов через Google (до цього з даними «legacy»).
// Хто може увійти через Google: адміністратори з ALLOWED_EMAILS, адреси зі списку, який веде адміністратор у
// налаштуваннях, або будь-хто, якщо адміністратор увімкнув вільний вхід.
// Протокол: клієнт надсилає свої зміни й час останньої синхронізації, у відповідь отримує
// усе, що змінилось на сервері відтоді. Конфлікти вирішує «остання зміна перемагає» за полем updated.
// Для Windows-застосунку вхід через браузер (як на телевізорах: застосунок показує код, а підтверджуєте ви в браузері).

import { AuthError, googleEnabled, verifyGoogleIdToken, type GoogleEnv, type GoogleUser } from './google'
import { clampStamp, mergeNote, stamp, type Entity } from './merge'
import { defaultLimits, full, kindOfMime, withOverrides, type Kind, type Limits, type Used } from './limits'
import { tooMany } from './ai'
import { aiCreateCode, aiCreateKey, aiHide, aiLog, aiPublic, aiRevoke, aiSaveConfig, aiState, type AiDeps } from './ai'

/** Версія сервера й опис змін: docs/CHANGELOG-server.md. Змінюйте разом із журналом. */
const SERVER_VERSION = '0.13.8'
const SERVER_NAME = 'Mnemos Note sync'

import { sendPush, type VapidKeys } from './webpush'
import { applyText, docFrom, stateOf } from '../../src/core/crdt-core'
import { applyTaskOp, type TaskOp } from '../../src/core/sharetasks'
import { BOOK_KINDS, cleanItem, dayId, dayOfId, FILE_ID as JOINT_FILE, isIsoDay, jointOf, putItem, ROOT_COLLECTION, SPACE_ID, type Item, type JointData } from '../../src/core/joint'

interface Env extends GoogleEnv {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  DB: any
  SYNC_TOKEN?: string
  /** Публічний сервер: ліміти на профіль. Не задано = без обмежень (власний сервер) */
  QUOTA_MB?: string
  QUOTA_NOTES?: string
  /** Ліміти профілю за видами (МБ); адміністратор може змінити їх у застосунку */
  LIMIT_NOTES_MB?: string
  LIMIT_IMAGES_MB?: string
  LIMIT_FILES_MB?: string
  LIMIT_AUDIO_MB?: string
  /** Межа розміру всієї бази (МБ), яку бачить адміністратор: у D1 на безкоштовному тарифі 500 */
  DB_LIMIT_MB?: string
  /** Конектор ШІ: додаткові дозволені адреси повернення після входу, через кому */
  AI_REDIRECTS?: string
  /** Web Push: відкритий ключ VAPID і секретний ключ у форматі JWK (див. docs/PUSH.md) */
  VAPID_PUBLIC?: string
  VAPID_PRIVATE?: string
  /** «1»: застосунок сам пропонує новим профілям наскрізне шифрування (для публічного сервера) */
  E2E_DEFAULT?: string
}

interface Tombstone {
  id: string
  kind: 'note' | 'collection' | 'file'
  at: number
}

/** Запис журналу зашифрованої нотатки: сервер бачить лише id, час і шифртекст */
interface LogEntry {
  id: string
  eid: string
  enc: string
  updated: number
  /** Записи цієї нотатки, які пристрій уже злив у свій новий стан: їх можна видалити */
  supersedes?: string[]
  /** Час нагадування (відкритий), щоб сервер міг надіслати push; текст нагадування сервер не знає */
  remind?: number
}

interface SyncRequest {
  /** Нотатки, які на цьому пристрої не синхронізуються (для конектора ШІ) */
  localOnly?: unknown[]
  /** Додати до відповіді кількість нотаток і колекцій на сервері (для звіряння; дорожче, тому не щоразу) */
  counts?: boolean
  since?: number
  notes?: Entity[]
  collections?: Entity[]
  tombstones?: Tombstone[]
}

interface Caller {
  /** Профіль, якому належать дані: id акаунта Google (або 'legacy' до першого входу адміністратора) */
  owner: string
  kind: 'master' | 'device'
  deviceId?: string
}

const MAX_ROW = 1_800_000 // D1 тримає рядок до ~2 МБ
const CHUNK = 40
const PAIR_TTL = 10 * 60 * 1000
const PAIR_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789' // без схожих символів (0/O, 1/I/L)
const CLAIM_LIMIT = 10 // невдалих спроб за вікно
const CLAIM_WINDOW = 10 * 60 * 1000

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS },
  })
}

const enc = new TextEncoder()

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes))
  return btoa(String.fromCharCode(...a)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function randomCode(length = 10): string {
  const a = crypto.getRandomValues(new Uint8Array(length))
  return [...a].map((b) => PAIR_ALPHABET[b % PAIR_ALPHABET.length]).join('')
}

/** Порівняння без витоку часу відповіді: порівнюємо хеші однакової довжини */
async function sameSecret(given: string, expected: string): Promise<boolean> {
  if (!given || !expected) return false
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(given)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (crypto.subtle as any).timingSafeEqual(a, b)
}

// ---------- Профілі, доступ, адміністратор ----------

const adminEmails = (env: Env): string[] => (env.ALLOWED_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
const isBootstrapAdmin = (env: Env, email: string) => adminEmails(env).includes(email.toLowerCase())

/** Профіль, до якого перейшли старі дані; до першого входу адміністратора це 'legacy' */
async function legacyOwner(env: Env): Promise<string> {
  const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'legacy_owner'").first()
  return row ? String(row.value) : 'legacy'
}

async function configValue(env: Env, key: string): Promise<string | null> {
  const row = await env.DB.prepare('SELECT value FROM config WHERE key = ?1').bind(key).first()
  return row ? String(row.value) : null
}

/** Чи можна цій пошті входити: адміністратор, адреса зі списку або вільний вхід */
async function emailAllowed(env: Env, email: string): Promise<boolean> {
  if (isBootstrapAdmin(env, email)) return true
  if ((await configValue(env, 'open_registration')) === '1') return true
  return !!(await env.DB.prepare('SELECT 1 AS x FROM allowed WHERE email = ?1').bind(email.toLowerCase()).first())
}

interface UserRow {
  id: string
  email: string
  gname: string
  gphoto: string
  is_admin: number
  prefs: string
}

/** Створює або оновлює профіль за даними Google. Поки профіль нічого не змінював, ім'я й фото беруться з Google */
async function upsertUser(env: Env, g: GoogleUser): Promise<UserRow> {
  const now = Date.now()
  const admin = isBootstrapAdmin(env, g.email) ? 1 : 0
  await env.DB
    .prepare(
      `INSERT INTO users (id, email, gname, gphoto, prefs, is_admin, created, last_login)
       VALUES (?1, ?2, ?3, ?4, '{}', ?5, ?6, ?6)
       ON CONFLICT(id) DO UPDATE SET email = excluded.email, gname = excluded.gname, gphoto = excluded.gphoto,
         last_login = excluded.last_login, is_admin = MAX(users.is_admin, excluded.is_admin)`,
    )
    .bind(g.sub, g.email, g.name, g.picture, admin, now)
    .run()
  return (await env.DB.prepare('SELECT id, email, gname, gphoto, is_admin, prefs FROM users WHERE id = ?1').bind(g.sub).first()) as UserRow
}

/** Старі дані до профілів переходять до першого адміністратора, який увійшов через Google */
async function claimLegacy(env: Env, user: UserRow) {
  if (!isBootstrapAdmin(env, user.email)) return
  if (await configValue(env, 'legacy_owner')) return
  const stmts = ['notes', 'collections', 'tombstones', 'files', 'devices', 'pair_codes', 'note_versions', 'shares'].map((t) =>
    env.DB.prepare(`UPDATE OR IGNORE ${t} SET owner = ?1 WHERE owner = 'legacy'`).bind(user.id),
  )
  stmts.push(env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('legacy_owner', ?1)").bind(user.id))
  await env.DB.batch(stmts)
}

const isAdminUser = (env: Env, u: Pick<UserRow, 'email' | 'is_admin'>) => u.is_admin === 1 || isBootstrapAdmin(env, u.email)

const publicUser = (env: Env, u: UserRow) => ({ id: u.id, email: u.email, gname: u.gname, gphoto: u.gphoto, admin: isAdminUser(env, u) })

/** Хто викликає: головний ключ, ключ пристрою або ніхто */
async function authenticate(req: Request, env: Env): Promise<Caller | null> {
  const header = req.headers.get('authorization') ?? ''
  // trim: при збереженні секрету в кінець міг потрапити символ переносу рядка
  const given = (header.startsWith('Bearer ') ? header.slice(7) : '').trim()
  if (!given) return null
  if (env.SYNC_TOKEN && (await sameSecret(given, env.SYNC_TOKEN.trim()))) return { kind: 'master', owner: await legacyOwner(env) }
  const hash = await sha256Hex(given)
  const row = await env.DB.prepare('SELECT id, owner, last_seen FROM devices WHERE token_hash = ?1').bind(hash).first()
  if (!row) return null
  // «Остання активність» оновлюємо не частіше за раз на хвилину
  const now = Date.now()
  if (now - Number(row.last_seen) > 60_000) {
    await env.DB.prepare('UPDATE devices SET last_seen = ?2 WHERE id = ?1').bind(row.id, now).run()
  }
  return { kind: 'device', deviceId: row.id as string, owner: String(row.owner || 'legacy') }
}

async function requireAdmin(env: Env, caller: Caller): Promise<UserRow | null> {
  const u = (await env.DB.prepare('SELECT id, email, gname, gphoto, is_admin, prefs FROM users WHERE id = ?1').bind(caller.owner).first()) as UserRow | null
  if (u && isAdminUser(env, u)) return u
  // Головний ключ (секрет сервера) завжди має права адміністратора
  if (caller.kind === 'master') return u ?? ({ id: caller.owner, email: '', gname: '', gphoto: '', is_admin: 1, prefs: '{}' } as UserRow)
  throw new AuthError('Це дія адміністратора', 403)
}

// Історія версій тексту: знімок попереднього стану робимо не частіше за раз на 5 хвилин
// (одразу, якщо текст різко скоротився), зберігаємо до 50 останніх і не старші за 90 днів
/** Початок шифртексту нотатки, захищеної паролем (див. src/core/lock-crypto.ts) */
const LOCK_PREFIX = 'mnlock1:'
const VERSION_GAP = 5 * 60_000
const VERSION_KEEP = 50
const VERSION_DAYS = 90

/** Нагадування нотатки для розсилки push: рядок є, поки нагадування не спрацювало; змінилось чи знято, рядок оновлюється або видаляється */
function remindStmts(db: Env['DB'], owner: string, id: string, data: Entity) {
  const meta = (data as { meta?: { remind?: { at?: unknown; fired?: unknown } } }).meta
  const r = meta?.remind
  if (r && typeof r.at === 'number' && !r.fired) {
    const title = String((data as { title?: unknown }).title ?? '').slice(0, 120)
    return [
      db
        .prepare('INSERT INTO reminders (owner, note_id, at, title) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(owner, note_id) DO UPDATE SET at = excluded.at, title = excluded.title')
        .bind(owner, id, r.at, title),
    ]
  }
  return [db.prepare('DELETE FROM reminders WHERE owner = ?1 AND note_id = ?2').bind(owner, id)]
}

/** Записує нотатки з merge: тексти зливаються, а перед зміною тексту лишається знімок попереднього. Повертає кількість пропущених завеликих */
async function storeNotes(db: Env['DB'], owner: string, items: Entity[], now: number): Promise<number> {
  let skipped = 0
  let todo = items.filter((i) => i && typeof i.id === 'string' && i.id).map((i) => clampStamp(i, now))
  for (let round = 0; round < 3 && todo.length; round++) {
    const stored = new Map<string, { data: Entity; ts: number }>()
    for (let i = 0; i < todo.length; i += 80) {
      const ids = todo.slice(i, i + 80).map((t) => t.id)
      const rows = await db
        .prepare(`SELECT id, data, server_ts FROM notes WHERE owner = ?1 AND id IN (${ids.map((_, k) => `?${k + 2}`).join(',')})`)
        .bind(owner, ...ids)
        .all()
      for (const r of rows.results as { id: string; data: string; server_ts: number }[]) {
        stored.set(r.id, { data: JSON.parse(r.data), ts: Number(r.server_ts) })
      }
    }
    const stmts = []
    /** Номер оператора UPDATE у списку → нотатка, яку треба повторити, якщо хтось устиг змінити рядок */
    const guarded = new Map<number, Entity>()
    for (const item of todo) {
      const s = stored.get(item.id)
      const data = s ? mergeNote(s.data, item) : item
      if (!data) continue
      const json = JSON.stringify(data)
      if (json.length > MAX_ROW) {
        skipped++
        continue
      }
      if (!s) {
        stmts.push(db.prepare(upsert('notes')).bind(owner, item.id, json, stamp(data), now), ...remindStmts(db, owner, item.id, data))
        continue
      }
      const before = String(s.data.text ?? '')
      const after = String(data.text ?? '')
      if (after.startsWith(LOCK_PREFIX)) {
        // Нотатку захистили паролем: старі відкриті знімки й посилання для читання більше не мають лишатися
        stmts.push(
          db.prepare('DELETE FROM note_versions WHERE owner = ?1 AND note_id = ?2').bind(owner, item.id),
          db.prepare('DELETE FROM share_files WHERE token IN (SELECT token FROM shares WHERE owner = ?1 AND note_id = ?2)').bind(owner, item.id),
          db.prepare('DELETE FROM shares WHERE owner = ?1 AND note_id = ?2').bind(owner, item.id),
        )
      } else if (before !== after && (before || s.data.title) && !before.startsWith(LOCK_PREFIX)) {
        const shrunk = before.length > 200 && after.length < before.length * 0.7 ? 1 : 0
        stmts.push(
          db
            .prepare(
              `INSERT INTO note_versions (owner, note_id, saved, title, len, preview, text)
               SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
               WHERE ?8 = 1 OR NOT EXISTS (SELECT 1 FROM note_versions WHERE owner = ?1 AND note_id = ?2 AND saved > ?9)`,
            )
            .bind(owner, item.id, now, String(s.data.title ?? ''), before.length, before.slice(0, 160), before, shrunk, now - VERSION_GAP),
          db
            .prepare(
              `DELETE FROM note_versions WHERE owner = ?1 AND note_id = ?2 AND (saved < ?3
                 OR id NOT IN (SELECT id FROM note_versions WHERE owner = ?1 AND note_id = ?2 ORDER BY saved DESC LIMIT ?4))`,
            )
            .bind(owner, item.id, now - VERSION_DAYS * 86_400_000, VERSION_KEEP),
        )
      }
      guarded.set(stmts.length, item)
      stmts.push(
        db
          .prepare(
            `UPDATE notes SET data = ?3, updated = ?4, server_ts = ?5
             WHERE owner = ?1 AND id = ?2 AND server_ts = ?6
               AND NOT EXISTS (SELECT 1 FROM tombstones WHERE owner = ?1 AND id = ?2 AND at >= ?4)`,
          )
          .bind(owner, item.id, json, stamp(data), now, s.ts),
        ...remindStmts(db, owner, item.id, data),
      )
    }
    const results: { meta?: { changes?: number } }[] = []
    for (let i = 0; i < stmts.length; i += CHUNK) results.push(...(await db.batch(stmts.slice(i, i + CHUNK))))
    // Рядок змінили між читанням і записом (інший пристрій синхронізувався одночасно): зливаємо ще раз
    todo = []
    for (const [index, item] of guarded) if (!results[index]?.meta?.changes) todo.push(item)
  }
  return skipped
}

// Вставка або оновлення, якщо прийшла новіша версія і об'єкт не видалено пізніше
const upsert = (table: 'notes' | 'collections') =>
  `INSERT INTO ${table} (owner, id, data, updated, server_ts)
   SELECT ?1, ?2, ?3, ?4, ?5
   WHERE NOT EXISTS (SELECT 1 FROM tombstones WHERE owner = ?1 AND id = ?2 AND at >= ?4)
   ON CONFLICT(owner, id) DO UPDATE SET data = excluded.data, updated = excluded.updated, server_ts = excluded.server_ts
   WHERE excluded.updated > ${table}.updated
      OR (json_extract(${table}.data, '$.enc') IS NULL AND json_extract(excluded.data, '$.enc') IS NOT NULL)`

/** Історія версій профілю не росте без межі: разом не більше за ліміт нотаток, найстаріші прибираються */
async function pruneVersions(env: Env, owner: string): Promise<void> {
  const mb = (await limitsOf(env)).notes
  if (!mb) return
  await env.DB.prepare(
    'DELETE FROM note_versions WHERE owner = ?1 AND id IN (SELECT id FROM (SELECT id, SUM(len) OVER (ORDER BY saved DESC, id DESC) AS total FROM note_versions WHERE owner = ?1) WHERE total > ?2)',
  )
    .bind(owner, mb * 1_000_000)
    .run()
}

/** Чи вмістяться нові нотатки й теки: повний профіль не приймає нічого, а один запит не може перевищити ліміт удвічі */
async function notesRefused(env: Env, owner: string, incomingBytes: number): Promise<boolean> {
  const limits = await limitsOf(env)
  const total = Number(env.QUOTA_MB || 0)
  if (!total && !limits.notes && !limits.count) return false
  const used = await usedBy(env, owner)
  return full('notes', used, limits, total) || (limits.notes > 0 && used.notes + incomingBytes > limits.notes * 2_000_000)
}

/** Скільки займає профіль, за видами; копії для посилань рахуються до свого виду */
async function usedBy(env: Env, owner: string): Promise<Used> {
  const [notes, files] = await Promise.all([
    env.DB.prepare(
      'SELECT (SELECT COUNT(*) FROM notes WHERE owner = ?1) + (SELECT COUNT(DISTINCT id) FROM note_log WHERE owner = ?1) AS n, (SELECT COALESCE(SUM(LENGTH(data)), 0) FROM notes WHERE owner = ?1) + (SELECT COALESCE(SUM(LENGTH(blob)), 0) FROM note_log WHERE owner = ?1) + (SELECT COALESCE(SUM(LENGTH(data)), 0) FROM collections WHERE owner = ?1) + (SELECT COALESCE(SUM(LENGTH(text)), 0) FROM shares WHERE owner = ?1) AS b',
    )
      .bind(owner)
      .first(),
    env.DB.prepare(
      'SELECT mime, SUM(size) AS b FROM files WHERE owner = ?1 GROUP BY mime UNION ALL SELECT mime, SUM(LENGTH(data) * 3 / 4) AS b FROM share_files WHERE owner = ?1 GROUP BY mime',
    )
      .bind(owner)
      .all(),
  ])
  const used: Used = { count: Number(notes?.n ?? 0), notes: Number(notes?.b ?? 0), images: 0, files: 0, audio: 0, encrypted: 0 }
  for (const r of files.results as { mime: string; b: number }[]) {
    const kind = kindOfMime(r.mime)
    if (kind !== 'notes') used[kind] += Number(r.b)
  }
  return used
}

const limitsOf = async (env: Env): Promise<Limits> => withOverrides(defaultLimits(env), await configValue(env, 'limits'))

/** Чи вичерпано місце для цього виду. Перевіряється лише при записі, щоб читання не коштувало зайвих рядків бази */
async function overQuota(env: Env, owner: string, kind: Kind | 'encrypted'): Promise<boolean> {
  const limits = await limitsOf(env)
  const total = Number(env.QUOTA_MB || 0)
  if (!total && !Object.values(limits).some(Boolean)) return false
  return full(kind, await usedBy(env, owner), limits, total)
}

const KIND_FULL: Record<Kind | 'encrypted', string> = {
  notes: 'Закінчилося місце для нотаток',
  images: 'Закінчилося місце для картинок',
  files: 'Закінчилося місце для прикріплених файлів',
  audio: 'Закінчилося місце для аудіозаписів',
  encrypted: 'Закінчилося місце для файлів',
}

/** Розмір усієї бази: D1 повідомляє його з кожним запитом */
async function databaseSize(env: Env): Promise<number> {
  const res = await env.DB.prepare('SELECT 1 AS x').run()
  return Number(res.meta?.size_after ?? 0)
}

/** Зайняте місце профілю та ліміти; адміністратору ще й розмір усієї бази, якщо задано її межу (DB_LIMIT_MB) */
async function usage(env: Env, caller: Caller): Promise<Response> {
  const [used, limits, admin] = await Promise.all([usedBy(env, caller.owner), limitsOf(env), requireAdmin(env, caller).catch(() => null)])
  const dbLimit = Number(env.DB_LIMIT_MB || 0) * 1_000_000
  return json({
    used,
    limits: { notes: limits.notes * 1_000_000, images: limits.images * 1_000_000, files: limits.files * 1_000_000, audio: limits.audio * 1_000_000, count: limits.count },
    limitBytes: Number(env.QUOTA_MB || 0) * 1_000_000,
    ...(admin && dbLimit ? { database: { size: await databaseSize(env), limit: dbLimit } } : {}),
  })
}

async function adminLimits(env: Env): Promise<Response> {
  return json({ limits: await limitsOf(env), defaults: defaultLimits(env) })
}

/** Посилання на спільний простір і книга з нього; інакше готова відповідь */
async function openJoint(env: Env, token: unknown): Promise<{ owner: string; space: Entity } | Response> {
  const row = await openShare(env, token)
  if (row instanceof Response) return row
  const space = row.edit === 2 && !(await hasKeybag(env, row.owner)) ? await liveNote(env, row.owner, SPACE_ID) : null
  return space ? { owner: row.owner, space } : json({ error: 'Посилання недійсне або вимкнене' }, 404)
}

/** Усі дні, рецепти й імена. since: позначка з попередньої відповіді, щоб без змін нічого не читати й не надсилати */
async function jointGet(req: Request, env: Env): Promise<Response> {
  const { token, since } = (await req.json().catch(() => ({}))) as { token?: string; since?: number }
  const open = await openJoint(env, token)
  if (open instanceof Response) return open
  // Службові нотатки мають id, що починається з «joint-» (далі за абеткою лише «joint.»)
  const range = "FROM notes WHERE owner = ?1 AND id >= 'joint-' AND id < 'joint.'"
  const last = await env.DB.prepare('SELECT MAX(server_ts) AS ts ' + range).bind(open.owner).first()
  const mark = Number(last?.ts ?? 0)
  if (since === mark) return json({ same: true })
  const rows = (await env.DB.prepare('SELECT data ' + range).bind(open.owner).all()).results as { data: string }[]
  const days: Record<string, Item[]> = {}
  for (const r of rows) {
    const note = JSON.parse(r.data) as Entity
    const iso = dayOfId(note.id)
    const data = jointOf(note.meta)
    if (iso && data && !note.deletedAt) days[iso] = data.items
  }
  const book = jointOf(open.space.meta)
  return json({ since: mark, days, recipes: book?.items ?? [], names: book?.names ?? null, cities: book?.cities?.list ?? [] })
}

const JOINT_LIMIT = 300 // змін з однієї адреси за вікно
const JOINT_PHOTOS = 40 // фото з однієї адреси за вікно
const JOINT_DAYS_MAX = 1500 // скільки спільних днів може бути, щоб посиланням не забити профіль

/** Гість пише лише в близькі дати: два роки назад і п'ять уперед */
function guestDay(iso: string, now: number): boolean {
  const year = new Date(now).getUTCFullYear()
  const asked = Number(iso.slice(0, 4))
  return asked >= year - 2 && asked <= year + 5
}

/** Один запис від гостя: у день (day) чи в книгу рецептів (day: null). Новий день створюється тут */
async function jointPut(req: Request, env: Env): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { token?: string; day?: unknown; item?: Item; from?: unknown }
  if (await tooMany(env.DB, req, 'joint', JOINT_LIMIT, TASK_WINDOW, true)) return json({ error: 'Забагато змін поспіль: зачекайте кілька хвилин' }, 429)
  const open = await openJoint(env, body.token)
  if (open instanceof Response) return open
  const day = body.day
  const now = Date.now()
  const probe = cleanItem({ ...body.item, t: now })
  if (!probe || (day === null ? !BOOK_KINDS.includes(probe.kind) : !isIsoDay(day) || !guestDay(day, now) || BOOK_KINDS.includes(probe.kind))) return json({ error: 'Некоректний запит' }, 400)
  const id = day === null ? SPACE_ID : dayId(day as string)
  const row = await env.DB.prepare('SELECT data FROM notes WHERE owner = ?1 AND id = ?2').bind(open.owner, id).first()
  const note: Entity = row
    ? (JSON.parse(String(row.data)) as Entity)
    : { id, title: String(day), text: '', created: now, updated: now, source: '', tags: [], collectionId: ROOT_COLLECTION, lang: '', pinned: false, archived: false, deletedAt: null, meta: {} }
  if (!row && day !== null) {
    const days = await env.DB.prepare("SELECT COUNT(*) AS n FROM notes WHERE owner = ?1 AND id >= 'joint-day-' AND id < 'joint-day.'").bind(open.owner).first()
    if (Number(days?.n ?? 0) >= JOINT_DAYS_MAX) return json({ error: 'У цій нотатці більше немає місця' }, 413)
  }
  const data: JointData = jointOf(note.meta) ?? { items: [] }
  // Перенесення з іншого дня: автора й виконавця беремо з того запису, а не зі слів гостя
  let origin: Item | undefined
  if (isIsoDay(body.from) && day !== null && body.from !== day) {
    const source = await env.DB.prepare('SELECT data FROM notes WHERE owner = ?1 AND id = ?2').bind(open.owner, dayId(body.from)).first()
    if (source) origin = jointOf((JSON.parse(String(source.data)) as Entity).meta)?.items.find((i) => i.id === probe.id)
  }
  const next = putItem(data, probe, 'g', now, origin)
  if (!next) return json({ error: 'Список уже змінився: перевірте його й спробуйте ще раз' }, 409)
  if (await overQuota(env, open.owner, 'notes')) return json({ error: 'У цій нотатці більше немає місця' }, 413)
  const updated = Math.max(now, stamp(note) + 1)
  const changed = { ...note, deletedAt: null, meta: { ...(note.meta as object), joint: next }, updated }
  if (await storeNotes(env.DB, open.owner, [changed], now)) return json({ error: 'У цій нотатці більше немає місця' }, 413)
  const saved = await liveNote(env, open.owner, id)
  return json({ items: jointOf(saved?.meta)?.items ?? next.items })
}

/** Фото страви від гостя. Лише картинки й лише з id «jf-…»: решту файлів профілю гість не бачить і не змінює */
async function jointFilePut(req: Request, env: Env): Promise<Response> {
  const { token, id, mime, data } = (await req.json().catch(() => ({}))) as { token?: string; id?: string; mime?: string; data?: string }
  if (await tooMany(env.DB, req, 'joint-photo', JOINT_PHOTOS, TASK_WINDOW, true)) return json({ error: 'Забагато змін поспіль: зачекайте кілька хвилин' }, 429)
  const open = await openJoint(env, token)
  if (open instanceof Response) return open
  if (typeof id !== 'string' || !JOINT_FILE.test(id) || typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || !/^image\/(webp|jpeg|png)$/.test(String(mime))) return json({ error: 'Некоректний файл' }, 400)
  if (data.length > MAX_FILE_B64) return json({ error: 'Файл завеликий' }, 413)
  if (await overQuota(env, open.owner, 'images')) return json({ error: KIND_FULL.images }, 413)
  await env.DB.prepare('INSERT OR IGNORE INTO files (owner, id, mime, size, data, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(open.owner, id, mime, Math.floor((data.length * 3) / 4), data, Date.now())
    .run()
  return json({ ok: true })
}

async function jointFileGet(req: Request, env: Env): Promise<Response> {
  const { token, id } = (await req.json().catch(() => ({}))) as { token?: string; id?: string }
  const open = await openJoint(env, token)
  if (open instanceof Response) return open
  if (typeof id !== 'string' || !JOINT_FILE.test(id)) return json({ error: 'Файл не знайдено' }, 404)
  const row = await env.DB.prepare("SELECT mime, data FROM files WHERE owner = ?1 AND id = ?2 AND mime LIKE 'image/%'").bind(open.owner, id).first()
  return row ? json({ mime: row.mime, data: row.data }) : json({ error: 'Файл не знайдено' }, 404)
}

/** Нові ліміти для всіх профілів; порожнє тіло повертає значення сервера */
async function adminSetLimits(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ limits?: Record<string, unknown> | null }>(req)
  if (!body || body.limits === undefined) return json({ error: 'Некоректний запит' }, 400)
  if (body.limits === null) await env.DB.prepare("DELETE FROM config WHERE key = 'limits'").run()
  else {
    const clean = withOverrides(defaultLimits(env), JSON.stringify(body.limits))
    await env.DB.prepare("INSERT INTO config (key, value) VALUES ('limits', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(clean)).run()
  }
  return adminLimits(env)
}

/** Те, чим конектор ШІ користується з сервера: ті самі злиття, ліміти й правила шифрування */
const aiDeps = (env: Env): AiDeps => ({
  db: env.DB,
  encrypted: (owner) => hasKeybag(env, owner),
  overQuota: (owner) => overQuota(env, owner, 'notes'),
  storeNote: (owner, note, now) => storeNotes(env.DB, owner, [note], now),
  version: SERVER_VERSION,
  redirects: env.AI_REDIRECTS,
})

async function handleSync(req: Request, env: Env, owner: string): Promise<Response> {
  let body: SyncRequest
  try {
    body = (await req.json()) as SyncRequest
  } catch {
    return json({ error: 'Некоректний JSON' }, 400)
  }

  const now = Date.now()
  const since = Number(body.since) || 0
  const db = env.DB
  const statements = []
  let skipped = 0

  // Профіль із наскрізним шифруванням приймає лише шифртекст: застарілий застосунок не може надіслати відкритий текст
  const encrypted = await hasKeybag(env, owner)
  if (encrypted && [...(body.notes ?? []), ...(body.collections ?? [])].some((e) => typeof (e as { enc?: unknown })?.enc !== 'string')) {
    return json({ error: 'Профіль зашифровано: оновіть застосунок і введіть фразу шифрування', e2e: true }, 409)
  }

  // Ліміт профілю: нові й змінені нотатки не приймаються, видалення й читання працюють
  const incoming = (body.notes?.length ?? 0) + (body.collections?.length ?? 0)
  const outOfSpace = incoming > 0 && (await notesRefused(env, owner, JSON.stringify([body.notes ?? [], body.collections ?? []]).length))
  if (outOfSpace) {
    skipped += incoming
    body = { ...body, notes: [], collections: [] }
  }

  skipped += encrypted ? await storeNoteLog(db, owner, (body.notes ?? []) as unknown as LogEntry[], now) : await storeNotes(db, owner, body.notes ?? [], now)

  for (const raw of body.collections ?? []) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || raw.id.length > 80) continue
    const item = clampStamp(raw, now)
    const data = JSON.stringify(item)
    if (data.length > MAX_ROW) {
      skipped++
      continue
    }
    statements.push(db.prepare(upsert('collections')).bind(owner, item.id, data, stamp(item), now))
  }

  for (const t of body.tombstones ?? []) {
    if (!t || typeof t.id !== 'string' || !t.id || t.id.length > 80 || typeof t.at !== 'number' || !['note', 'collection', 'file'].includes(t.kind)) continue
    statements.push(
      db
        .prepare(
          `INSERT INTO tombstones (owner, id, kind, at, server_ts) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT(owner, id) DO UPDATE SET kind = excluded.kind, at = excluded.at, server_ts = excluded.server_ts
           WHERE excluded.at > tombstones.at`,
        )
        .bind(owner, t.id, t.kind, t.at, now),
    )
    if (t.kind === 'note') {
      statements.push(db.prepare('DELETE FROM notes WHERE owner = ?1 AND id = ?2 AND updated <= ?3').bind(owner, t.id, t.at))
      statements.push(db.prepare('DELETE FROM note_log WHERE owner = ?1 AND id = ?2 AND updated <= ?3').bind(owner, t.id, t.at))
      statements.push(db.prepare('DELETE FROM reminders WHERE owner = ?1 AND note_id = ?2').bind(owner, t.id))
    }
    else if (t.kind === 'collection') statements.push(db.prepare('DELETE FROM collections WHERE owner = ?1 AND id = ?2 AND updated <= ?3').bind(owner, t.id, t.at))
  }

  for (let i = 0; i < statements.length; i += CHUNK) {
    await db.batch(statements.slice(i, i + CHUNK))
  }

  if (body.notes?.length) await pruneVersions(env, owner)

  if (Array.isArray(body.localOnly) && body.localOnly.length) {
    // Сервер без таблиць конектора (міграцію ще не застосовано) синхронізує далі
    await aiHide(db, owner, body.localOnly).catch((e) => console.error(e))
  }

  // Усе, що змінилось на сервері з моменту останньої синхронізації клієнта
  const [notes, collections, tombstones, entries] = await Promise.all([
    db.prepare('SELECT data FROM notes WHERE owner = ?1 AND server_ts > ?2').bind(owner, since).all(),
    db.prepare('SELECT data FROM collections WHERE owner = ?1 AND server_ts > ?2').bind(owner, since).all(),
    db.prepare('SELECT id, kind, at FROM tombstones WHERE owner = ?1 AND server_ts > ?2').bind(owner, since).all(),
    encrypted ? db.prepare('SELECT id, eid, blob AS enc, updated FROM note_log WHERE owner = ?1 AND server_ts > ?2 ORDER BY server_ts').bind(owner, since).all() : Promise.resolve({ results: [] }),
  ])

  let counts: { notes: number; collections: number } | undefined
  if (body.counts) {
    const [n, c] = await Promise.all([
      encrypted
        ? db.prepare('SELECT COUNT(DISTINCT id) AS n FROM note_log WHERE owner = ?1').bind(owner).first()
        : db.prepare('SELECT COUNT(*) AS n FROM notes WHERE owner = ?1').bind(owner).first(),
      db.prepare('SELECT COUNT(*) AS n FROM collections WHERE owner = ?1').bind(owner).first(),
    ])
    counts = { notes: Number(n?.n ?? 0), collections: Number(c?.n ?? 0) }
  }

  return json({
    now,
    skipped,
    quota: outOfSpace || undefined,
    counts,
    e2e: encrypted || undefined,
    notes: notes.results.map((r: { data: string }) => JSON.parse(r.data)),
    entries: entries.results,
    collections: collections.results.map((r: { data: string }) => JSON.parse(r.data)),
    tombstones: tombstones.results,
  })
}

// ---------- Наскрізне шифрування ----------

async function hasKeybag(env: Env, owner: string): Promise<boolean> {
  return !!(await env.DB.prepare('SELECT 1 AS x FROM keybag WHERE owner = ?1').bind(owner).first())
}

/** Журнал зашифрованих нотаток: дописуємо стан пристрою, прибираємо ті, які пристрій уже злив, і не тримаємо понад 10 на нотатку */
async function storeNoteLog(db: Env['DB'], owner: string, entries: LogEntry[], now: number): Promise<number> {
  let skipped = 0
  const stmts = []
  for (const e of entries) {
    if (!e || typeof e.id !== 'string' || !e.id || e.id.length > 80 || typeof e.eid !== 'string' || !/^[A-Za-z0-9_-]{4,80}$/.test(e.eid) || typeof e.enc !== 'string' || typeof e.updated !== 'number') continue
    if (e.enc.length > MAX_ROW) {
      skipped++
      continue
    }
    const updated = Math.min(Math.round(e.updated), now + 60_000)
    stmts.push(
      db
        .prepare(
          `INSERT INTO note_log (owner, id, eid, blob, updated, server_ts)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6
           WHERE NOT EXISTS (SELECT 1 FROM tombstones WHERE owner = ?1 AND id = ?2 AND at >= ?5)
           ON CONFLICT(owner, id, eid) DO UPDATE SET blob = excluded.blob, updated = excluded.updated, server_ts = excluded.server_ts`,
        )
        .bind(owner, e.id, e.eid, e.enc, updated, now),
    )
    for (const old of (Array.isArray(e.supersedes) ? e.supersedes : []).slice(0, 50)) {
      if (typeof old === 'string' && old !== e.eid) stmts.push(db.prepare('DELETE FROM note_log WHERE owner = ?1 AND id = ?2 AND eid = ?3').bind(owner, e.id, old))
    }
    stmts.push(
      db
        .prepare('DELETE FROM note_log WHERE owner = ?1 AND id = ?2 AND eid NOT IN (SELECT eid FROM note_log WHERE owner = ?1 AND id = ?2 ORDER BY server_ts DESC, updated DESC LIMIT 10)')
        .bind(owner, e.id),
    )
    if (typeof e.remind === 'number') {
      stmts.push(
        db
          .prepare("INSERT INTO reminders (owner, note_id, at, title) VALUES (?1, ?2, ?3, '') ON CONFLICT(owner, note_id) DO UPDATE SET at = excluded.at, title = ''")
          .bind(owner, e.id, Math.round(e.remind)),
      )
    } else {
      stmts.push(db.prepare('DELETE FROM reminders WHERE owner = ?1 AND note_id = ?2').bind(owner, e.id))
    }
  }
  for (let i = 0; i < stmts.length; i += CHUNK) await db.batch(stmts.slice(i, i + CHUNK))
  return skipped
}

const KEYBAG_MAX = 2000

async function e2eKeybag(env: Env, owner: string): Promise<Response> {
  const row = (await env.DB.prepare('SELECT data FROM keybag WHERE owner = ?1').bind(owner).first()) as { data: string } | null
  return json({ keybag: row ? JSON.parse(row.data) : null })
}

/** Вмикає шифрування: зберігає в'язку ключів. Далі сервер приймає лише шифртекст. Вимкнути не можна */
async function e2eEnable(req: Request, env: Env, owner: string): Promise<Response> {
  if (owner === 'legacy') return json({ error: 'Цей пристрій підключено без профілю' }, 400)
  const body = await readBody<{ keybag?: Record<string, unknown> }>(req)
  const kb = body?.keybag
  if (!kb || kb.v !== 1 || typeof kb.salt !== 'string' || typeof kb.wrapped !== 'string' || typeof kb.check !== 'string' || typeof kb.iter !== 'number' || kb.iter < 1000) {
    return json({ error: 'Некоректний запит' }, 400)
  }
  const data = JSON.stringify({ v: 1, salt: kb.salt, iter: kb.iter, wrapped: kb.wrapped, check: kb.check })
  if (data.length > KEYBAG_MAX) return json({ error: 'Некоректний запит' }, 400)
  const res = await env.DB.prepare('INSERT OR IGNORE INTO keybag (owner, data, created) VALUES (?1, ?2, ?3)').bind(owner, data, Date.now()).run()
  if (!res.meta?.changes) return json({ error: 'Шифрування вже ввімкнено' }, 409)
  // Зашифрований профіль конектору ШІ недоступний: підключення відкликаються
  await env.DB.prepare('DELETE FROM ai_grants WHERE owner = ?1').bind(owner).run()
  // Списки завдань за посиланням теж: сервер більше не може читати ці нотатки
  await env.DB.prepare('DELETE FROM shares WHERE owner = ?1 AND edit > 0').bind(owner).run()
  return json({ ok: true })
}

/**
 * Після того як застосунок надіслав усі нотатки в зашифрованому вигляді: видаляє відкриті копії
 * (нотатки, теки, версії, відкриті картинки). Посилання для читання лишаються: це свідомо опублікований вміст.
 */
async function e2ePurge(env: Env, owner: string): Promise<Response> {
  if (!(await hasKeybag(env, owner))) return json({ error: 'Шифрування не ввімкнено' }, 400)
  const run = (sql: string) => env.DB.prepare(sql).bind(owner)
  const res = await env.DB.batch([
    run("DELETE FROM notes WHERE owner = ?1"),
    run("DELETE FROM collections WHERE owner = ?1 AND json_extract(data, '$.enc') IS NULL"),
    run('DELETE FROM note_versions WHERE owner = ?1'),
    run(`DELETE FROM files WHERE owner = ?1 AND mime != '${ENC_MIME}'`),
    run("DELETE FROM reminders WHERE owner = ?1 AND note_id NOT LIKE 'ev:%' AND title != ''"),
  ])
  return json({ ok: true, notes: res[0]?.meta?.changes ?? 0 })
}

const ENC_MIME = 'application/x-mnemos-enc'

// Картинки, аудіозаписи та прикріплені файли: до ~1 МБ, надсилаються як base64 у JSON.
// Довільні файли приймаються лише як «набір байтів» і віддаються тільки своєму профілю (за посиланням їх немає)
const MAX_FILE_B64 = 1_500_000
const FILE_ID = /^[A-Za-z0-9_-]{6,64}$/

async function putFile(req: Request, env: Env, owner: string): Promise<Response> {
  const { id, mime, data } = (await req.json().catch(() => ({}))) as { id?: string; mime?: string; data?: string }
  if (typeof id !== 'string' || !FILE_ID.test(id) || typeof data !== 'string' || typeof mime !== 'string') return json({ error: 'Некоректний файл' }, 400)
  // Профіль із шифруванням тримає лише зашифровані файли (тип файлу теж всередині шифртексту), і вони замінюють відкриті
  const encrypted = await hasKeybag(env, owner)
  if (encrypted !== (mime === ENC_MIME)) return json({ error: encrypted ? 'Профіль зашифровано: оновіть застосунок і введіть фразу шифрування' : 'Підтримуються лише зображення й аудіозаписи' }, encrypted ? 409 : 415)
  if (!encrypted && !/^(image\/(webp|jpeg|png|gif)|audio\/(webm|ogg|mp4)|application\/octet-stream)$/.test(mime)) return json({ error: 'Такий тип файлу не підтримується' }, 415)
  if (data.length > MAX_FILE_B64) return json({ error: 'Файл завеликий' }, 413)
  const kind = kindOfMime(mime)
  if (await overQuota(env, owner, kind)) return json({ error: KIND_FULL[kind] }, 413)
  await env.DB.prepare(`${encrypted ? 'INSERT OR REPLACE' : 'INSERT OR IGNORE'} INTO files (owner, id, mime, size, data, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`)
    .bind(owner, id, mime, Math.floor((data.length * 3) / 4), data, Date.now())
    .run()
  return json({ ok: true })
}

async function getFile(req: Request, env: Env, owner: string): Promise<Response> {
  const { id } = (await req.json().catch(() => ({}))) as { id?: string }
  if (typeof id !== 'string' || !FILE_ID.test(id)) return json({ error: 'Некоректний файл' }, 400)
  const row = await env.DB.prepare('SELECT mime, data FROM files WHERE owner = ?1 AND id = ?2').bind(owner, id).first()
  if (!row) return json({ error: 'Файл не знайдено' }, 404)
  return json(row)
}

// Посилання для читання: знімок нотатки за довгим випадковим кодом (його не підібрати), з терміном дії
async function shareCreate(req: Request, env: Env, owner: string): Promise<Response> {
  const { noteId, title, text, ttlDays, edit } = (await req.json().catch(() => ({}))) as { noteId?: string; title?: string; text?: string; ttlDays?: number | null; edit?: boolean | 'joint' }
  if (typeof noteId !== 'string' || !noteId || noteId.length > 80 || typeof text !== 'string' || text.length > MAX_ROW) return json({ error: 'Некоректний запит' }, 400)
  const live = edit === true
  // Спільний простір: одне постійне посилання на всі спільні дні (edit = 2)
  const joint = edit === 'joint'
  if (joint && noteId !== SPACE_ID) return json({ error: 'Некоректний запит' }, 400)
  if (live || joint) {
    if (await hasKeybag(env, owner)) return json({ error: 'У зашифрованому профілі список завдань за посиланням недоступний' }, 400)
    if (!(await liveNote(env, owner, noteId))) return json({ error: 'Нотатки ще немає на сервері: дочекайтеся синхронізації' }, 409)
  }
  const now = Date.now()
  const others = await env.DB.prepare('SELECT COUNT(*) AS n FROM shares WHERE owner = ?1 AND note_id != ?2 AND (expires IS NULL OR expires > ?3)').bind(owner, noteId, now).first()
  if (Number(others?.n ?? 0) >= MAX_SHARES) return json({ error: 'Забагато посилань: вимкніть непотрібні' }, 429)
  if (await overQuota(env, owner, 'notes')) return json({ error: KIND_FULL.notes }, 413)
  const expires = typeof ttlDays === 'number' && ttlDays > 0 ? now + Math.min(ttlDays, 365) * 86_400_000 : null
  const token = randomToken(18)
  await env.DB.batch([
    dropShareFiles(env, owner, noteId),
    env.DB.prepare('DELETE FROM shares WHERE owner = ?1 AND note_id = ?2').bind(owner, noteId),
    env.DB.prepare('INSERT INTO shares (token, owner, note_id, title, text, created, expires, edit) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(token, owner, noteId, String(title ?? '').slice(0, 300), live || joint ? '' : text, now, expires, joint ? 2 : live ? 1 : 0),
  ])
  if (live) return json({ token, expires, edit: true })
  if (joint) return json({ token, expires, joint: true })
  // Зашифрований профіль: сервер не може прочитати файли, тож застосунок надішле їхні відкриті копії для посилання
  return json({ token, expires, needFiles: await hasKeybag(env, owner) })
}

const SHARE_MIME = /^(image\/(webp|jpeg|png|gif)|audio\/(webm|ogg|mp4))$/
const SHARE_MAX_FILES = 20
/** Скільки чинних посилань може мати профіль */
const MAX_SHARES = 200
const sharedIds = (text: string) => [...new Set([...text.matchAll(/\(mn:([A-Za-z0-9_-]{6,64})\)/g)].map((m) => m[1]))].slice(0, SHARE_MAX_FILES)
const dropShareFiles = (env: Env, owner: string, noteId: string) =>
  env.DB.prepare('DELETE FROM share_files WHERE token IN (SELECT token FROM shares WHERE owner = ?1 AND note_id = ?2)').bind(owner, noteId)

/** Відкрита копія одного файлу для власного посилання: лише того, що згаданий у тексті знімка */
async function shareFile(req: Request, env: Env, owner: string): Promise<Response> {
  const { token, id, mime, data } = (await req.json().catch(() => ({}))) as { token?: string; id?: string; mime?: string; data?: string }
  if (typeof token !== 'string' || typeof id !== 'string' || !FILE_ID.test(id) || typeof mime !== 'string' || typeof data !== 'string') return json({ error: 'Некоректний файл' }, 400)
  if (!SHARE_MIME.test(mime)) return json({ error: 'Підтримуються лише зображення й аудіозаписи' }, 415)
  if (data.length > MAX_FILE_B64) return json({ error: 'Файл завеликий' }, 413)
  const row = await env.DB.prepare('SELECT text FROM shares WHERE token = ?1 AND owner = ?2').bind(token, owner).first()
  if (!row || !sharedIds(String(row.text)).includes(id)) return json({ error: 'Некоректний запит' }, 400)
  const kind = kindOfMime(mime)
  if (await overQuota(env, owner, kind)) return json({ error: KIND_FULL[kind] }, 413)
  await env.DB.prepare('INSERT OR REPLACE INTO share_files (token, id, owner, mime, data) VALUES (?1, ?2, ?3, ?4, ?5)').bind(token, id, owner, mime, data).run()
  return json({ ok: true })
}

async function shareRevoke(req: Request, env: Env, owner: string): Promise<Response> {
  const { noteId } = (await req.json().catch(() => ({}))) as { noteId?: string }
  if (typeof noteId !== 'string' || !noteId) return json({ error: 'Некоректний запит' }, 400)
  await env.DB.batch([dropShareFiles(env, owner, noteId), env.DB.prepare('DELETE FROM shares WHERE owner = ?1 AND note_id = ?2').bind(owner, noteId), ...(noteId === SPACE_ID ? dropGuestPush(env, owner) : [])])
  return json({ ok: true })
}

/** Нотатка, яку можна показувати й змінювати за посиланням: є на сервері, не в кошику й не під паролем */
async function liveNote(env: Env, owner: string, noteId: string): Promise<Entity | null> {
  const row = await env.DB.prepare('SELECT data FROM notes WHERE owner = ?1 AND id = ?2').bind(owner, noteId).first()
  if (!row) return null
  const note = JSON.parse(String(row.data)) as Entity
  return note.deletedAt || String(note.text ?? '').startsWith(LOCK_PREFIX) ? null : note
}

interface ShareRow {
  owner: string
  note_id: string
  title: string
  text: string
  created: number
  expires: number | null
  edit: number
}

/** Посилання за кодом, якщо воно чинне; інакше готова відповідь із поясненням */
async function openShare(env: Env, token: unknown): Promise<ShareRow | Response> {
  if (typeof token !== 'string' || token.length < 16 || token.length > 64) return json({ error: 'Посилання недійсне' }, 404)
  const row = (await env.DB.prepare('SELECT owner, note_id, title, text, created, expires, edit FROM shares WHERE token = ?1').bind(token).first()) as ShareRow | null
  if (!row) return json({ error: 'Посилання недійсне або вимкнене' }, 404)
  if (row.expires && Number(row.expires) < Date.now()) {
    await env.DB.batch([env.DB.prepare('DELETE FROM share_files WHERE token = ?1').bind(token), env.DB.prepare('DELETE FROM shares WHERE token = ?1').bind(token)])
    return json({ error: 'Термін дії посилання минув' }, 410)
  }
  return row
}

/** Відкрите читання за кодом: без ключа, лише одна нотатка й її картинки */
async function shareGet(req: Request, env: Env): Promise<Response> {
  const { token, since } = (await req.json().catch(() => ({}))) as { token?: string; since?: number }
  const row = await openShare(env, token)
  if (row instanceof Response) return row
  if (row.edit === 2) return json({ error: 'Посилання недійсне або вимкнене' }, 404)
  let version = 0
  if (row.edit) {
    const note = (await hasKeybag(env, row.owner)) ? null : await liveNote(env, row.owner, row.note_id)
    if (!note) return json({ error: 'Нотатка більше недоступна' }, 404)
    version = stamp(note)
    // Сторінка гостя перепитує щокілька секунд: без змін не надсилаємо нічого зайвого
    if (since === version) return json({ same: true })
    row.title = String(note.title ?? '')
    row.text = String(note.text ?? '')
  }
  const images: Record<string, { mime: string; data: string }> = {}
  for (const id of sharedIds(String(row.text))) {
    // Спершу копія, надіслана для посилання; інакше звичайний файл профілю (шифртекст читачеві не віддаємо)
    const f =
      (await env.DB.prepare('SELECT mime, data FROM share_files WHERE token = ?1 AND id = ?2').bind(token, id).first()) ??
      (await env.DB.prepare("SELECT mime, data FROM files WHERE owner = ?1 AND id = ?2 AND mime != ?3 AND mime != 'application/octet-stream'").bind(row.owner, id, ENC_MIME).first())
    if (f) images[id] = { mime: String(f.mime), data: String(f.data) }
  }
  return json({ ...(row.edit ? { edit: true, updated: version } : {}), title: row.title, text: row.text, created: row.created, expires: row.expires, images })
}

const TASK_LIMIT = 150 // дій з однієї адреси за вікно
const TASK_WINDOW = 10 * 60_000
const TASK_TEXT_MAX = 200_000

/** Дія гостя з одним завданням: сервер сам змінює текст і зливає його з нотаткою, як правку з іншого пристрою */
async function shareTask(req: Request, env: Env): Promise<Response> {
  const { token, op } = (await req.json().catch(() => ({}))) as { token?: string; op?: TaskOp }
  if (await tooMany(env.DB, req, 'share-task', TASK_LIMIT, TASK_WINDOW, true)) return json({ error: 'Забагато змін поспіль: зачекайте кілька хвилин' }, 429)
  const row = await openShare(env, token)
  if (row instanceof Response) return row
  if (row.edit !== 1) return json({ error: 'Це посилання лише для читання' }, 403)
  const note = (await hasKeybag(env, row.owner)) ? null : await liveNote(env, row.owner, row.note_id)
  if (!note) return json({ error: 'Нотатка більше недоступна' }, 404)
  if (!op || typeof op !== 'object') return json({ error: 'Некоректний запит' }, 400)
  const before = String(note.text ?? '')
  const text = applyTaskOp(before, op)
  if (text === null) return json({ error: 'Список уже змінився: перевірте його й спробуйте ще раз' }, 409)
  const now = Date.now()
  const updated = Math.max(now, stamp(note) + 1)
  if (text !== before) {
    const grows = text.length > before.length
    if (grows && (text.length > TASK_TEXT_MAX || (await overQuota(env, row.owner, 'notes')))) return json({ error: 'У цій нотатці більше немає місця' }, 413)
    const doc = docFrom(note.ystate, before)
    applyText(doc, text)
    if (await storeNotes(env.DB, row.owner, [{ ...note, text, ystate: stateOf(doc), updated }], now)) return json({ error: 'У цій нотатці більше немає місця' }, 413)
  }
  const saved = await liveNote(env, row.owner, row.note_id)
  if (!saved) return json({ error: 'Нотатка більше недоступна' }, 404)
  return json({ title: String(saved.title ?? ''), text: String(saved.text ?? ''), updated: stamp(saved) })
}

async function listVersions(req: Request, env: Env, owner: string): Promise<Response> {
  const { id } = (await req.json().catch(() => ({}))) as { id?: string }
  if (typeof id !== 'string' || !id) return json({ error: 'Не вказано нотатку' }, 400)
  const rows = await env.DB.prepare(
    'SELECT id, saved, title, len, preview FROM note_versions WHERE owner = ?1 AND note_id = ?2 ORDER BY saved DESC LIMIT ?3',
  )
    .bind(owner, id, VERSION_KEEP)
    .all()
  return json({ versions: rows.results })
}

/** Явний знімок поточного вмісту (перед відновленням старої версії), без обмеження за часом */
async function saveVersion(req: Request, env: Env, owner: string): Promise<Response> {
  const { noteId, title, text } = (await req.json().catch(() => ({}))) as { noteId?: string; title?: string; text?: string }
  if (typeof noteId !== 'string' || !noteId || noteId.length > 80 || typeof text !== 'string' || text.length > MAX_ROW) return json({ error: 'Некоректний запит' }, 400)
  if (await hasKeybag(env, owner)) return json({ error: 'Історія версій на сервері вимкнена для зашифрованого профілю' }, 403)
  await env.DB.batch([
    env.DB.prepare('INSERT INTO note_versions (owner, note_id, saved, title, len, preview, text) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(owner, noteId, Date.now(), String(title ?? '').slice(0, 300), text.length, text.slice(0, 160), text),
    env.DB.prepare('DELETE FROM note_versions WHERE owner = ?1 AND note_id = ?2 AND id NOT IN (SELECT id FROM note_versions WHERE owner = ?1 AND note_id = ?2 ORDER BY saved DESC, id DESC LIMIT ?3)').bind(owner, noteId, VERSION_KEEP),
  ])
  await pruneVersions(env, owner)
  return json({ ok: true })
}

async function getVersion(req: Request, env: Env, owner: string): Promise<Response> {
  const { id, noteId } = (await req.json().catch(() => ({}))) as { id?: number; noteId?: string }
  if (typeof id !== 'number' || typeof noteId !== 'string') return json({ error: 'Не вказано версію' }, 400)
  const row = await env.DB.prepare('SELECT saved, title, text FROM note_versions WHERE id = ?1 AND owner = ?2 AND note_id = ?3').bind(id, owner, noteId).first()
  if (!row) return json({ error: 'Версію не знайдено' }, 404)
  return json(row)
}

// ---------- Підключення пристроїв без введення ключа ----------

/** Створює одноразовий код підключення нового пристрою (діє 10 хвилин) до профілю того, хто його просить */
async function pairCreate(env: Env, owner: string): Promise<Response> {
  const now = Date.now()
  await env.DB.prepare('DELETE FROM pair_codes WHERE expires < ?1').bind(now).run()
  const code = randomCode()
  const expires = now + PAIR_TTL
  await env.DB.prepare('INSERT INTO pair_codes (code, expires, owner) VALUES (?1, ?2, ?3)').bind(code, expires, owner).run()
  return json({ code, expires })
}

/** Обмінює код на ключ пристрою. Невдалі спроби обмежено, щоб код не можна було підібрати */
async function pairClaim(req: Request, env: Env): Promise<Response> {
  let body: { code?: string; name?: string }
  try {
    body = (await req.json()) as { code?: string; name?: string }
  } catch {
    return json({ error: 'Некоректний запит' }, 400)
  }
  const now = Date.now()
  if (await tooMany(env.DB, req, 'claim', CLAIM_LIMIT, CLAIM_WINDOW, false)) {
    return json({ error: 'Забагато невдалих спроб. Зачекайте кілька хвилин' }, 429)
  }

  const code = String(body.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const row = code ? await env.DB.prepare('SELECT code, owner FROM pair_codes WHERE code = ?1 AND expires > ?2').bind(code, now).first() : null
  if (!row) {
    await tooMany(env.DB, req, 'claim', CLAIM_LIMIT, CLAIM_WINDOW, true)
    return json({ error: 'Код недійсний або застарів' }, 400)
  }

  // Код одноразовий
  await env.DB.prepare('DELETE FROM pair_codes WHERE code = ?1').bind(code).run()
  const device = await issueDevice(env, String(body.name ?? 'Пристрій').slice(0, 60) || 'Пристрій', String(row.owner))
  return json({ token: device.token, deviceId: device.id })
}

async function listDevices(env: Env, caller: Caller): Promise<Response> {
  const res = await env.DB.prepare('SELECT id, name, created, last_seen FROM devices WHERE owner = ?1 ORDER BY created').bind(caller.owner).all()
  return json({ devices: res.results, current: caller.deviceId ?? null })
}

async function revokeDevice(req: Request, env: Env, owner: string): Promise<Response> {
  let body: { id?: string }
  try {
    body = (await req.json()) as { id?: string }
  } catch {
    return json({ error: 'Некоректний запит' }, 400)
  }
  if (!body.id) return json({ error: 'Не вказано пристрій' }, 400)
  await env.DB.prepare('DELETE FROM devices WHERE id = ?1 AND owner = ?2').bind(body.id, owner).run()
  return json({ ok: true })
}

// ---------- Вхід через Google ----------

const DEVICE_TTL = 10 * 60 * 1000
const DEVICE_MAX_PENDING = 200

const cleanName = (v: unknown, fallback: string) => String(v ?? '').trim().slice(0, 60) || fallback

async function readBody<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T
  } catch {
    return null
  }
}

/** Створює пристрій профілю й його ключ. У базі лишається лише хеш ключа */
async function issueDevice(env: Env, name: string, owner: string): Promise<{ token: string; id: string }> {
  const token = randomToken()
  const id = crypto.randomUUID()
  const now = Date.now()
  await env.DB
    .prepare('INSERT INTO devices (id, token_hash, name, created, last_seen, owner) VALUES (?1, ?2, ?3, ?4, ?4, ?5)')
    .bind(id, await sha256Hex(token), name, now, owner)
    .run()
  return { token, id }
}

/** Що клієнту показувати на екрані входу (відкритий ідентифікатор Google, секретів немає) */
function authConfig(env: Env): Response {
  const enabled = googleEnabled(env)
  return json({ enabled, googleClientId: enabled ? env.GOOGLE_CLIENT_ID : null, e2eDefault: env.E2E_DEFAULT === '1' })
}

/** Перевіряє токен Google, пускає лише дозволені адреси й повертає профіль */
async function signInUser(env: Env, idToken: unknown): Promise<UserRow> {
  const g = await verifyGoogleIdToken(String(idToken ?? ''), env)
  if (!(await emailAllowed(env, g.email))) throw new AuthError('Цей акаунт Google не має доступу до цього сервера. Попросіть адміністратора додати вашу адресу', 403)
  const user = await upsertUser(env, g)
  await claimLegacy(env, user)
  return user
}

/** Вхід у браузері: токен Google → профіль і ключ пристрою */
async function googleSignIn(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ idToken?: string; name?: string }>(req)
  if (!body) return json({ error: 'Некоректний запит' }, 400)
  const user = await signInUser(env, body.idToken)
  const device = await issueDevice(env, cleanName(body.name, 'Браузер'), user.id)
  return json({ token: device.token, deviceId: device.id, email: user.email, user: publicUser(env, user), prefs: JSON.parse(user.prefs || '{}') })
}

/** Windows-застосунок просить вхід: отримує довгий код для себе й короткий код для браузера */
async function deviceStart(req: Request, env: Env): Promise<Response> {
  if (!googleEnabled(env)) return json({ error: 'Вхід через Google ще не налаштований на сервері' }, 503)
  const body = (await readBody<{ name?: string }>(req)) ?? {}
  const now = Date.now()
  if (await tooMany(env.DB, req, 'device', 20, DEVICE_TTL, true)) return json({ error: 'Забагато незавершених входів. Зачекайте кілька хвилин' }, 429)
  await env.DB.prepare('DELETE FROM device_requests WHERE expires < ?1').bind(now).run()
  const pending = await env.DB.prepare('SELECT COUNT(*) AS n FROM device_requests').first()
  if (Number(pending?.n ?? 0) >= DEVICE_MAX_PENDING) return json({ error: 'Забагато незавершених входів. Зачекайте кілька хвилин' }, 429)

  const deviceCode = randomToken()
  const name = cleanName(body.name, 'Пристрій')
  for (let attempt = 0; attempt < 5; attempt++) {
    const userCode = randomCode(8)
    try {
      await env.DB
        .prepare("INSERT INTO device_requests (code_hash, user_code, name, expires, status) VALUES (?1, ?2, ?3, ?4, 'pending')")
        .bind(await sha256Hex(deviceCode), userCode, name, now + DEVICE_TTL)
        .run()
      return json({ deviceCode, userCode, expires: now + DEVICE_TTL, interval: 2000 })
    } catch {
      /* збіг короткого коду: пробуємо інший */
    }
  }
  return json({ error: 'Не вдалося створити код входу. Спробуйте ще раз' }, 500)
}

/** Ви підтверджуєте вхід Windows-застосунку в браузері, увійшовши через Google: пристрій потрапляє у ваш профіль */
async function deviceApprove(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ userCode?: string; idToken?: string }>(req)
  if (!body) return json({ error: 'Некоректний запит' }, 400)
  const user = await signInUser(env, body.idToken)
  const userCode = String(body.userCode ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const row = await env.DB
    .prepare("SELECT code_hash, name FROM device_requests WHERE user_code = ?1 AND status = 'pending' AND expires > ?2")
    .bind(userCode, Date.now())
    .first()
  if (!row) return json({ error: 'Код входу недійсний або застарів. Створіть новий у застосунку' }, 400)
  const device = await issueDevice(env, String(row.name), user.id)
  await env.DB
    .prepare("UPDATE device_requests SET status = 'approved', token = ?2 WHERE code_hash = ?1")
    .bind(row.code_hash, device.token)
    .run()
  return json({ ok: true, name: row.name, email: user.email })
}

/** Застосунок опитує, чи підтвердили вхід. Ключ віддається один раз і одразу стирається з сервера */
async function devicePoll(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ deviceCode?: string }>(req)
  if (!body?.deviceCode) return json({ error: 'Некоректний запит' }, 400)
  const hash = await sha256Hex(String(body.deviceCode))
  const row = await env.DB.prepare('SELECT status, token, expires FROM device_requests WHERE code_hash = ?1').bind(hash).first()
  if (!row || Number(row.expires) < Date.now()) {
    if (row) await env.DB.prepare('DELETE FROM device_requests WHERE code_hash = ?1').bind(hash).run()
    return json({ error: 'Запит на вхід застарів. Почніть знову' }, 410)
  }
  if (row.status !== 'approved') return json({ status: 'pending' })
  await env.DB.prepare('DELETE FROM device_requests WHERE code_hash = ?1').bind(hash).run()
  return json({ status: 'approved', token: row.token })
}

// ---------- Профіль: ім'я, фото й налаштування ----------

/** Одне значення профілю: v (будь-який JSON) і t (час зміни, мс) */
type Pref = { v: unknown; t: number }
const MAX_PREF = 150_000
const MAX_PREFS_TOTAL = 400_000

/** Профіль профілю й адмін-ознака; профіль без запису (legacy) повертає null */
async function getMe(env: Env, caller: Caller): Promise<Response> {
  const u = (await env.DB.prepare('SELECT id, email, gname, gphoto, is_admin, prefs FROM users WHERE id = ?1').bind(caller.owner).first()) as UserRow | null
  if (!u) {
    // Старий ключ без профілю (до першого входу адміністратора через Google)
    return json({ user: null, prefs: {}, admin: caller.kind === 'master' })
  }
  return json({ user: publicUser(env, u), prefs: JSON.parse(u.prefs || '{}'), admin: isAdminUser(env, u) })
}

/** Зливає зміни профілю по пунктах: новіша зміна пункту перемагає. Повертає повний набір пунктів */
async function profileSync(req: Request, env: Env, caller: Caller): Promise<Response> {
  const body = await readBody<{ prefs?: Record<string, Pref> }>(req)
  if (!body) return json({ error: 'Некоректний запит' }, 400)
  const u = (await env.DB.prepare('SELECT prefs FROM users WHERE id = ?1').bind(caller.owner).first()) as { prefs: string } | null
  if (!u) return json({ error: 'Профіль створюється під час входу через Google' }, 400)
  const now = Date.now()
  const stored = JSON.parse(u.prefs || '{}') as Record<string, Pref>
  let changed = false
  for (const [k, p] of Object.entries(body.prefs ?? {})) {
    if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(k) || !p || typeof p.t !== 'number') continue
    const t = Math.min(p.t, now + 60_000)
    if (JSON.stringify(p.v ?? null).length > MAX_PREF) continue
    if (stored[k] && stored[k].t >= t) continue
    stored[k] = { v: p.v ?? null, t }
    changed = true
  }
  const out = JSON.stringify(stored)
  if (out.length > MAX_PREFS_TOTAL) return json({ error: 'Налаштування профілю завеликі' }, 413)
  if (changed) await env.DB.prepare('UPDATE users SET prefs = ?2 WHERE id = ?1').bind(caller.owner, out).run()
  return json({ prefs: stored, now })
}

// ---------- Імпорт календаря за посиланням ----------

const MAX_ICS = 6_000_000

/** Читає публічний календар iCalendar (наприклад, «Публічний календар» Apple) за посиланням: браузер сам не може через CORS */
async function icsFetch(req: Request): Promise<Response> {
  const body = await readBody<{ url?: string }>(req)
  let u: URL
  try {
    u = new URL(String(body?.url ?? '').trim().replace(/^webcal:\/\//i, 'https://'))
  } catch {
    return json({ error: 'Некоректне посилання на календар' }, 400)
  }
  const host = u.hostname.toLowerCase()
  if (u.protocol !== 'https:' || host === 'localhost' || !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || host.endsWith('.local') || host.endsWith('.internal')) {
    return json({ error: 'Потрібне публічне посилання https:// або webcal:// на календар' }, 400)
  }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 12_000)
  try {
    const res = await fetch(u.toString(), { headers: { accept: 'text/calendar, text/plain, */*', 'user-agent': 'MnemosNote-calendar-import' }, redirect: 'follow', signal: ctl.signal })
    if (!res.ok) return json({ error: `Календар відповів помилкою ${res.status}` }, 502)
    if (Number(res.headers.get('content-length') ?? 0) > MAX_ICS) return json({ error: 'Календар завеликий' }, 413)
    const text = await res.text()
    if (text.length > MAX_ICS) return json({ error: 'Календар завеликий' }, 413)
    if (!text.includes('BEGIN:VCALENDAR')) return json({ error: 'За цим посиланням немає календаря iCalendar' }, 422)
    return json({ text })
  } catch (e) {
    return json({ error: e instanceof Error && e.name === 'AbortError' ? 'Календар не відповів вчасно' : 'Не вдалося отримати календар' }, 502)
  } finally {
    clearTimeout(timer)
  }
}

// ---------- Адміністратор ----------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function adminState(env: Env): Promise<Response> {
  const [allowed, users, open, counts] = await Promise.all([
    env.DB.prepare('SELECT email, added, added_by FROM allowed ORDER BY email').all(),
    env.DB.prepare('SELECT id, email, gname, is_admin, created, last_login FROM users ORDER BY created').all(),
    configValue(env, 'open_registration'),
    env.DB.prepare('SELECT owner, COUNT(*) AS n FROM notes GROUP BY owner').all(),
  ])
  const byOwner = new Map<string, number>((counts.results as { owner: string; n: number }[]).map((r) => [r.owner, Number(r.n)]))
  return json({
    open: open === '1',
    admins: adminEmails(env),
    allowed: allowed.results,
    users: (users.results as { id: string; email: string; gname: string; is_admin: number; created: number; last_login: number }[]).map((u) => ({
      id: u.id,
      email: u.email,
      name: u.gname,
      admin: u.is_admin === 1 || isBootstrapAdmin(env, u.email),
      bootstrap: isBootstrapAdmin(env, u.email),
      created: u.created,
      lastLogin: u.last_login,
      notes: byOwner.get(u.id) ?? 0,
    })),
  })
}

async function adminAllow(req: Request, env: Env, by: string): Promise<Response> {
  const body = await readBody<{ email?: string }>(req)
  const email = String(body?.email ?? '').trim().toLowerCase()
  if (!EMAIL.test(email) || email.length > 120) return json({ error: 'Вкажіть правильну адресу пошти' }, 400)
  await env.DB.prepare('INSERT OR IGNORE INTO allowed (email, added, added_by) VALUES (?1, ?2, ?3)').bind(email, Date.now(), by).run()
  return adminState(env)
}

async function adminUnallow(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ email?: string }>(req)
  const email = String(body?.email ?? '').trim().toLowerCase()
  if (!email) return json({ error: 'Не вказано адресу' }, 400)
  await env.DB.prepare('DELETE FROM allowed WHERE email = ?1').bind(email).run()
  // Ключі цього профілю перестають діяти: доступ припиняється одразу
  const u = (await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first()) as { id: string } | null
  if (u && !isBootstrapAdmin(env, email) && (await configValue(env, 'open_registration')) !== '1') {
    await env.DB.batch([...['devices', 'ai_grants', 'ai_pending', 'push_subs', 'share_files', 'shares'].map((t) => env.DB.prepare('DELETE FROM ' + t + ' WHERE owner = ?1').bind(u.id)), ...dropGuestPush(env, u.id)])
  }
  return adminState(env)
}

async function adminOpen(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ open?: boolean }>(req)
  await env.DB.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?1, ?2)').bind('open_registration', body?.open ? '1' : '0').run()
  return adminState(env)
}

/** Видалення профілю з усіма даними на сервері (вимога до відкритих сервісів). Нотатки на пристроях користувача лишаються */
async function profileDelete(req: Request, env: Env, owner: string): Promise<Response> {
  const body = await readBody<{ confirm?: boolean }>(req)
  if (body?.confirm !== true) return json({ error: 'Потрібне підтвердження' }, 400)
  if (owner === 'legacy') return json({ error: 'Цей пристрій підключено без профілю' }, 400)
  const exists = await env.DB.prepare('SELECT 1 AS x FROM users WHERE id = ?1').bind(owner).first()
  if (!exists) return json({ error: 'Профіль не знайдено' }, 404)
  const tables = ['notes', 'collections', 'tombstones', 'files', 'note_versions', 'shares', 'devices', 'pair_codes', 'push_subs', 'reminders', 'note_log', 'keybag', 'share_files', 'ai_access', 'ai_grants', 'ai_pending', 'ai_log']
  await env.DB.batch([...tables.map((t) => env.DB.prepare('DELETE FROM ' + t + ' WHERE owner = ?1').bind(owner)), ...dropGuestPush(env, owner), env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(owner)])
  return json({ ok: true })
}

// ---------- Web Push ----------
const vapidOf = (env: Env): VapidKeys | null =>
  env.VAPID_PUBLIC && env.VAPID_PRIVATE ? { publicKey: env.VAPID_PUBLIC, privateJwk: env.VAPID_PRIVATE, subject: 'https://github.com/EvilTwinHL/mnemos-note' } : null

type SubBody = { endpoint?: string; keys?: { p256dh?: string; auth?: string } }

async function pushSubscribe(req: Request, env: Env, owner: string): Promise<Response> {
  return saveSubscription(env, owner, await readBody<SubBody>(req), 20)
}

async function saveSubscription(env: Env, owner: string, body: SubBody | null, max: number): Promise<Response> {
  const endpoint = body?.endpoint
  const p256dh = body?.keys?.p256dh
  const auth = body?.keys?.auth
  if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint) || endpoint.length > 600 || typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) {
    return json({ error: 'Некоректна підписка' }, 400)
  }
  await env.DB.prepare('INSERT OR REPLACE INTO push_subs (owner, endpoint, p256dh, auth, created) VALUES (?1, ?2, ?3, ?4, ?5)').bind(owner, endpoint, p256dh, auth, Date.now()).run()
  // Обмежена кількість пристроїв: найстаріші підписки прибираються
  await env.DB.prepare('DELETE FROM push_subs WHERE owner = ?1 AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE owner = ?1 ORDER BY created DESC LIMIT ?2)').bind(owner, max).run()
  return json({ ok: true })
}

async function pushUnsubscribe(req: Request, env: Env, owner: string): Promise<Response> {
  const body = await readBody<{ endpoint?: string }>(req)
  if (typeof body?.endpoint !== 'string') return json({ error: 'Некоректний запит' }, 400)
  await env.DB.prepare('DELETE FROM push_subs WHERE owner = ?1 AND endpoint = ?2').bind(owner, body.endpoint).run()
  return json({ ok: true })
}

/**
 * Нагадування про події щоденника. Повтори рахує застосунок, тож він надсилає готовий список найближчих спрацювань,
 * а сервер замінює ним попередній (рядки з префіксом «ev:» у таблиці reminders) і розсилає push у свій час.
 */
async function pushEvents(req: Request, env: Env, owner: string): Promise<Response> {
  return saveEvents(env, owner, await readBody<EventsBody>(req))
}

type EventsBody = { items?: { k?: unknown; at?: unknown; t?: unknown }[] }

async function saveEvents(env: Env, owner: string, body: EventsBody | null): Promise<Response> {
  if (!Array.isArray(body?.items)) return json({ error: 'Некоректний запит' }, 400)
  const now = Date.now()
  const rows: { id: string; at: number; title: string }[] = []
  for (const it of body.items.slice(0, 300)) {
    if (typeof it?.k !== 'string' || typeof it.at !== 'number' || typeof it.t !== 'string') continue
    if (!it.k || it.at < now - 3_600_000 || it.at > now + 32 * 86_400_000) continue
    rows.push({ id: 'ev:' + it.k.slice(0, 120), at: Math.round(it.at), title: it.t.slice(0, 160) })
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM reminders WHERE owner = ?1 AND note_id LIKE 'ev:%'").bind(owner),
    ...rows.map((r) =>
      env.DB.prepare('INSERT INTO reminders (owner, note_id, at, title) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(owner, note_id) DO UPDATE SET at = excluded.at, title = excluded.title').bind(owner, r.id, r.at, r.title),
    ),
  ])
  return json({ ok: true, count: rows.length })
}

/**
 * Сповіщення людини за постійним посиланням «Спільних»: підписка й нагадування лежать під ключем «g:власник»
 * (без входу й профілю). Сторінка гостя сама рахує найближчі нагадування й передає їх сюди, як застосунок власника.
 */
const GUEST_DEVICES = 6
async function jointPush(req: Request, env: Env, what: 'subscribe' | 'unsubscribe' | 'events'): Promise<Response> {
  const body = (await req.json().catch(() => null)) as (SubBody & EventsBody & { token?: string }) | null
  if (await tooMany(env.DB, req, 'joint-push', 120, TASK_WINDOW, true)) return json({ error: 'Забагато змін поспіль: зачекайте кілька хвилин' }, 429)
  const open = await openJoint(env, body?.token)
  if (open instanceof Response) return open
  const key = 'g:' + open.owner
  if (what === 'subscribe') return saveSubscription(env, key, body, GUEST_DEVICES)
  if (what === 'events') return saveEvents(env, key, body)
  if (typeof body?.endpoint !== 'string') return json({ error: 'Некоректний запит' }, 400)
  await env.DB.prepare('DELETE FROM push_subs WHERE owner = ?1 AND endpoint = ?2').bind(key, body.endpoint).run()
  return json({ ok: true })
}

/** Усе, що стосується сповіщень гостя цього профілю: коли профіль чи посилання зникають */
const dropGuestPush = (env: Env, owner: string): D1PreparedStatement[] => [
  env.DB.prepare('DELETE FROM push_subs WHERE owner = ?1').bind('g:' + owner),
  env.DB.prepare('DELETE FROM reminders WHERE owner = ?1').bind('g:' + owner),
]

/**
 * Таймер (щохвилини): надсилає push про нагадування. Бере й ті, чий час настане до наступного запуску, і чекає
 * точної секунди (очікування не витрачає процесорний час). Пропущені понад добу не надсилаються.
 */
const PUSH_HORIZON = 55_000
async function sendDueReminders(env: Env): Promise<void> {
  const vapid = vapidOf(env)
  if (!vapid) return
  const now = Date.now()
  const due = (await env.DB.prepare('SELECT owner, note_id, at, title FROM reminders WHERE at <= ?1 ORDER BY at LIMIT 100').bind(now + PUSH_HORIZON).all()).results as {
    owner: string
    note_id: string
    at: number
    title: string
  }[]
  for (const r of due) {
    const wait = r.at - Date.now()
    if (wait > 0) {
      await new Promise((done) => setTimeout(done, wait))
      // Поки чекали, нагадування могли скасувати чи перенести
      const still = await env.DB.prepare('SELECT 1 FROM reminders WHERE owner = ?1 AND note_id = ?2 AND at = ?3').bind(r.owner, r.note_id, r.at).first()
      if (!still) continue
    }
    if (now - r.at < 86_400_000) {
      const subs = (await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE owner = ?1').bind(r.owner).all()).results as {
        endpoint: string
        p256dh: string
        auth: string
      }[]
      const payload = JSON.stringify({ t: r.title, id: r.note_id, ...(r.owner.startsWith('g:') ? { g: 1 } : {}) })
      for (const s of subs) {
        try {
          const status = await sendPush(s, payload, vapid)
          if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE owner = ?1 AND endpoint = ?2').bind(r.owner, s.endpoint).run()
        } catch {
          /* служба недоступна: підписку не чіпаємо */
        }
      }
    }
    await env.DB.prepare('DELETE FROM reminders WHERE owner = ?1 AND note_id = ?2 AND at = ?3').bind(r.owner, r.note_id, r.at).run()
  }
}

async function adminRole(req: Request, env: Env): Promise<Response> {
  const body = await readBody<{ id?: string; admin?: boolean }>(req)
  if (!body?.id) return json({ error: 'Не вказано профіль' }, 400)
  const u = (await env.DB.prepare('SELECT email FROM users WHERE id = ?1').bind(body.id).first()) as { email: string } | null
  if (!u) return json({ error: 'Профіль не знайдено' }, 404)
  if (isBootstrapAdmin(env, u.email)) return json({ error: 'Головного адміністратора змінити не можна' }, 400)
  await env.DB.prepare('UPDATE users SET is_admin = ?2 WHERE id = ?1').bind(body.id, body.admin ? 1 : 0).run()
  return adminState(env)
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })

    const url = new URL(req.url)
    const path = url.pathname

    if (path === '/health') return json({ ok: true, configured: !!env.SYNC_TOKEN })
    if (path === '/' && req.method === 'GET') {
      return new Response(`${SERVER_NAME} ${SERVER_VERSION}`, { headers: { 'content-type': 'text/plain; charset=utf-8', ...CORS } })
    }
    if (path === '/version' && req.method === 'GET') {
      return new Response(JSON.stringify({ name: SERVER_NAME, version: SERVER_VERSION }), { headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } })
    }
    if (path === '/push/key' && req.method === 'GET') return json({ key: env.VAPID_PUBLIC ?? null })
    // Конектор ШІ: власна перевірка доступу (ключ чи вхід OAuth), не ключі пристроїв
    if (path === '/mcp' || path === '/icon.png' || path === '/favicon.ico' || path.startsWith('/oauth/') || path.startsWith('/.well-known/oauth') || path.startsWith('/.well-known/openid')) {
      try {
        const res = await aiPublic(req, aiDeps(env), path)
        return res ?? json({ error: 'Не знайдено' }, 404)
      } catch (e) {
        console.error(e)
        return json({ error: 'server_error' }, 500)
      }
    }
    if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'Не знайдено' }, 404)

    try {
      // Обмін коду на ключ пристрою: єдиний запит без ключа (захищений одноразовим кодом і лімітом спроб)
      if (path === '/pair/claim' && req.method === 'POST') return await pairClaim(req, env)

      // Відкрите читання нотатки за посиланням (код довгий і випадковий)
      if (path === '/share/get' && req.method === 'POST') return await shareGet(req, env)
      // Список завдань за посиланням: лише дії з завданнями, обмежені за частотою
      if (path === '/share/task' && req.method === 'POST') return await shareTask(req, env)
      // Спільний простір за постійним посиланням
      if (path === '/joint/get' && req.method === 'POST') return await jointGet(req, env)
      if (path === '/joint/put' && req.method === 'POST') return await jointPut(req, env)
      if (path === '/joint/file/put' && req.method === 'POST') return await jointFilePut(req, env)
      if (path === '/joint/file/get' && req.method === 'POST') return await jointFileGet(req, env)
      if (path === '/joint/push/key') return json({ key: env.VAPID_PUBLIC ?? null })
      if (path === '/joint/push/subscribe' && req.method === 'POST') return await jointPush(req, env, 'subscribe')
      if (path === '/joint/push/unsubscribe' && req.method === 'POST') return await jointPush(req, env, 'unsubscribe')
      if (path === '/joint/push/events' && req.method === 'POST') return await jointPush(req, env, 'events')

      // Вхід через Google: ці запити без ключа, їх захищає перевірка токена Google та перелік дозволених адрес
      if (path === '/auth/config' && req.method === 'GET') return authConfig(env)
      if (path === '/auth/google' && req.method === 'POST') return await googleSignIn(req, env)
      if (path === '/auth/device/start' && req.method === 'POST') return await deviceStart(req, env)
      if (path === '/auth/device/approve' && req.method === 'POST') return await deviceApprove(req, env)
      if (path === '/auth/device/poll' && req.method === 'POST') return await devicePoll(req, env)

      const known = [
        '/sync', '/pair/create', '/devices', '/devices/revoke', '/versions', '/versions/get', '/versions/save', '/files/put', '/files/get',
        '/share/create', '/share/file', '/share/revoke', '/me', '/profile/sync', '/ics/fetch', '/push/subscribe', '/push/unsubscribe', '/push/events', '/e2e/keybag', '/e2e/enable', '/e2e/purge', '/profile/delete', '/usage', '/ai/state', '/ai/log', '/ai/config', '/ai/key', '/ai/code', '/ai/revoke',
        '/admin/state', '/admin/limits', '/admin/allow', '/admin/unallow', '/admin/open', '/admin/role',
      ]
      if (!known.includes(path)) return json({ error: 'Не знайдено' }, 404)
      // Головний ключ SYNC_TOKEN необов'язковий: публічний сервер працює лише з входом через Google
      if (!env.SYNC_TOKEN && !googleEnabled(env)) return json({ error: 'Сервер ще не налаштований: немає ні SYNC_TOKEN, ні GOOGLE_CLIENT_ID' }, 503)
      const caller = await authenticate(req, env)
      if (!caller) return json({ error: 'Невірний ключ' }, 401)
      const owner = caller.owner

      if (path === '/sync' && req.method === 'POST') return await handleSync(req, env, owner)
      if (path === '/usage' && req.method === 'GET') return await usage(env, caller)
      if (path === '/ai/state' && req.method === 'GET') return await aiState(aiDeps(env), owner)
      if (path === '/ai/log' && req.method === 'GET') return await aiLog(aiDeps(env), owner)
      if (path === '/ai/config' && req.method === 'POST') return await aiSaveConfig(req, aiDeps(env), owner)
      if (path === '/ai/key' && req.method === 'POST') return await aiCreateKey(req, aiDeps(env), owner)
      if (path === '/ai/code' && req.method === 'POST') return await aiCreateCode(aiDeps(env), owner)
      if (path === '/ai/revoke' && req.method === 'POST') return await aiRevoke(req, aiDeps(env), owner)
      if (path === '/versions' && req.method === 'POST') return await listVersions(req, env, owner)
      if (path === '/versions/get' && req.method === 'POST') return await getVersion(req, env, owner)
      if (path === '/versions/save' && req.method === 'POST') return await saveVersion(req, env, owner)
      if (path === '/share/create' && req.method === 'POST') return await shareCreate(req, env, owner)
      if (path === '/share/file' && req.method === 'POST') return await shareFile(req, env, owner)
      if (path === '/share/revoke' && req.method === 'POST') return await shareRevoke(req, env, owner)
      if (path === '/files/put' && req.method === 'POST') return await putFile(req, env, owner)
      if (path === '/files/get' && req.method === 'POST') return await getFile(req, env, owner)
      if (path === '/pair/create' && req.method === 'POST') return await pairCreate(env, owner)
      if (path === '/devices' && req.method === 'GET') return await listDevices(env, caller)
      if (path === '/devices/revoke' && req.method === 'POST') return await revokeDevice(req, env, owner)
      if (path === '/me' && req.method === 'GET') return await getMe(env, caller)
      if (path === '/profile/sync' && req.method === 'POST') return await profileSync(req, env, caller)
      if (path === '/ics/fetch' && req.method === 'POST') return await icsFetch(req)
      if (path === '/profile/delete' && req.method === 'POST') return await profileDelete(req, env, owner)
      if (path === '/push/subscribe' && req.method === 'POST') return await pushSubscribe(req, env, owner)
      if (path === '/push/unsubscribe' && req.method === 'POST') return await pushUnsubscribe(req, env, owner)
      if (path === '/push/events' && req.method === 'POST') return await pushEvents(req, env, owner)
      if (path === '/e2e/keybag' && req.method === 'GET') return await e2eKeybag(env, owner)
      if (path === '/e2e/enable' && req.method === 'POST') return await e2eEnable(req, env, owner)
      if (path === '/e2e/purge' && req.method === 'POST') return await e2ePurge(env, owner)

      if (path.startsWith('/admin/')) {
        const admin = await requireAdmin(env, caller)
        if (path === '/admin/state' && req.method === 'GET') return await adminState(env)
        if (path === '/admin/limits' && req.method === 'GET') return await adminLimits(env)
        if (path === '/admin/limits' && req.method === 'POST') return await adminSetLimits(req, env)
        if (path === '/admin/allow' && req.method === 'POST') return await adminAllow(req, env, admin?.email ?? '')
        if (path === '/admin/unallow' && req.method === 'POST') return await adminUnallow(req, env)
        if (path === '/admin/open' && req.method === 'POST') return await adminOpen(req, env)
        if (path === '/admin/role' && req.method === 'POST') return await adminRole(req, env)
      }
      return json({ error: 'Не знайдено' }, 404)
    } catch (e) {
      if (e instanceof AuthError) return json({ error: e.message }, e.status)
      console.error(e)
      return json({ error: 'Помилка сервера' }, 500)
    }
  },

  /** Таймер Cloudflare (cron у wrangler.jsonc): розсилка push про нагадування */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await sendDueReminders(env)
  },
}
