// Двигун синхронізації: надсилає локальні зміни на сервер і забирає чужі.
// Працює офлайн: без інтернету зміни просто чекають, а при появі зв'язку підуть самі.
import { nowStamp, setSkew } from './clock'
import { fromB64, toB64 } from './crdt-core'
import { decryptFile, encryptFile, ENC_MIME, fromRecoveryKey as parseRecovery, generateMasterKey, makeKeyBag, masterMatches, toRecoveryKey, unwrapMaster, type KeyBag } from './e2e-crypto'
import {
  commitSent,
  cryptoKey,
  dismissPrompt,
  dropSent,
  e2e,
  forgetKey,
  loadKey,
  openCollections,
  openEntries,
  promptDismissed,
  purgePending,
  sealCollection,
  sealNote,
  setPurgePending,
  storeKey,
  storedMaster,
  type EntryIn,
} from './e2e.svelte'
import { on } from './events'
import * as db from './storage'
import type { StoredFile } from './storage'
import { app, flushPending, mergeRemote, notify, setProfile, updateNote, type RemoteChanges } from './store.svelte'
import { applyRemotePrefs, markPrefsPushed, onPrefsDirty, pendingPrefs, seedPrefs, startPrefs, type Pref } from './prefs.svelte'
import { activate, activeProfileId, profileInfo, prefsKeyFor, syncKeyFor, updateInfo, type ProfileInfo } from './profiles'
import { isLocalOnly, type Collection, type Note } from './types'

import { tt } from './i18n'
/** Ключ підключення до сервера: окремий для кожного профілю (для гостя старий загальний) */
const KEY = syncKeyFor(activeProfileId())

/** Акаунт Google, під яким відкрито профіль (id = null: гостьовий режим без входу) */
export const account = $state({
  id: activeProfileId(),
  email: profileInfo(activeProfileId())?.email ?? '',
  gname: profileInfo(activeProfileId())?.gname ?? '',
  gphoto: profileInfo(activeProfileId())?.gphoto ?? '',
  admin: profileInfo(activeProfileId())?.admin ?? false,
})

/** Типова адреса вашого сервера; її можна змінити в «Додатково» */
export const DEFAULT_URL: string = import.meta.env.VITE_SYNC_URL || 'https://mynote-sync.mvoron.workers.dev'

/** Як часто питати сервер про чужі зміни, поки вікно відкрите / у фоні */
const POLL_VISIBLE = 8_000
const POLL_HIDDEN = 60_000
const REQUEST_TIMEOUT = 20_000

interface Config {
  url: string
  /** Ключ пристрою (або головний ключ, якщо його вказали вручну) */
  token: string
  /** Час сервера, з якого брати чужі зміни */
  pulled: number
  /** Час (цього пристрою), з якого надсилати власні зміни */
  pushed: number
  /** Різниця годинника сервера й цього пристрою, мс */
  skew?: number
}

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error'

export const sync = $state({
  configured: false,
  status: 'off' as SyncStatus,
  last: 0,
  error: '',
  url: '',
  /** Скільки змін надіслано й отримано під час останньої синхронізації */
  sent: 0,
  received: 0,
  /** Скільки нотаток ще не надіслано на сервер */
  pending: 0,
  /** Результат звіряння з сервером: скільки там нотаток і тек проти локальних */
  check: null as null | { serverNotes: number; serverCollections: number; localNotes: number; localCollections: number },
})

function readConfig(): Config | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Config) : null
  } catch {
    return null
  }
}

function writeConfig(cfg: Config | null) {
  try {
    if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg))
    else localStorage.removeItem(KEY)
  } catch {
    /* сховище може бути недоступним */
  }
}

/** Нотатки, змінені після останнього успішного надсилання */
function countPending(): number {
  const cfg = readConfig()
  if (!cfg) return 0
  return app.notes.filter((n: Note) => !isLocalOnly(n) && n.updated > cfg.pushed - 1000).length
}

/** Стан синхронізації однієї нотатки для «Відомостей» */
export function noteSyncState(n: Note): { kind: 'local' | 'unset' | 'pending' | 'error' | 'ok'; label: string } {
  void sync.last // залежність: стан оновлюється після кожної синхронізації
  void sync.pending
  if (isLocalOnly(n)) return { kind: 'local', label: tt('Лише на цьому пристрої') }
  const cfg = readConfig()
  if (!cfg?.url || !cfg.token) return { kind: 'unset', label: tt('Сервер не підключено') }
  if (sync.status === 'error') return { kind: 'error', label: tt('Помилка синхронізації') }
  if (n.updated > cfg.pushed - 1000) return { kind: 'pending', label: sync.status === 'syncing' ? tt('Надсилається…') : tt('Очікує надсилання') }
  return { kind: 'ok', label: tt('Синхронізовано з сервером') }
}

/** Вмикає чи вимикає синхронізацію однієї нотатки. Вимкнена лишається тільки на цьому пристрої. */
export function setNoteSynced(noteId: string, synced: boolean) {
  const n = app.notes.find((x: Note) => x.id === noteId)
  if (!n) return
  const { localOnly: _old, ...rest } = n.meta
  updateNote(noteId, { meta: synced ? rest : { ...rest, localOnly: true } })
  if (synced) schedule(500)
}

function refreshState() {
  const cfg = readConfig()
  setSkew(cfg?.skew ?? 0)
  sync.configured = !!cfg?.url && !!cfg.token
  sync.url = cfg?.url ?? DEFAULT_URL
  if (!sync.configured) sync.status = 'off'
  else if (sync.status === 'off') sync.status = 'idle'
}

export function hasSavedToken(): boolean {
  return !!readConfig()?.token
}

/** Зберігає адресу й ключ; пустий ключ означає «лишити попередній» */
export function configureSync(url: string, token: string) {
  const prev = readConfig()
  const cleanUrl = url.trim().replace(/\/+$/, '')
  const cleanToken = token.trim() || prev?.token || ''
  const sameServer = prev?.url === cleanUrl && prev?.token === cleanToken
  writeConfig({
    url: cleanUrl,
    token: cleanToken,
    pulled: sameServer ? prev!.pulled : 0,
    pushed: sameServer ? prev!.pushed : 0,
  })
  refreshState()
}

export function disableSync() {
  writeConfig(null)
  sync.status = 'off'
  sync.error = ''
  refreshState()
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const stampOf = (c: Collection) => c.updated ?? c.created

function friendly(e: unknown): string {
  if (e instanceof DOMException && e.name === 'AbortError') return tt('Сервер не відповів вчасно')
  const msg = e instanceof Error ? e.message : String(e)
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return tt('Немає зв\'язку із сервером')
  return msg
}

/** Запит до сервера з обмеженням часу: зависле з'єднання не блокує наступні синхронізації */
async function api<T>(
  url: string,
  path: string,
  opts: { token?: string; body?: unknown; method?: 'GET' | 'POST'; keepalive?: boolean } = {},
): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT)
  try {
    const payload = opts.method === 'GET' ? undefined : JSON.stringify(opts.body ?? {})
    const res = await fetch(`${url.replace(/\/+$/, '')}${path}`, {
      method: opts.method ?? 'POST',
      headers: {
        'content-type': 'application/json',
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      },
      body: payload,
      // Під час закриття вікна запит має дожити сам; браузер дозволяє це лише для малих запитів
      keepalive: !!opts.keepalive && (payload?.length ?? 0) < 60_000,
      signal: ctrl.signal,
    })
    if (res.status === 401) {
      throw Object.assign(new Error(tt('Пристрій не підключено або його відключили. Увійдіть знову')), { status: 401 })
    }
    let data: unknown = null
    try {
      data = await res.json()
    } catch {
      /* відповідь без JSON */
    }
    if (!res.ok) {
      const msg = (data as { error?: string } | null)?.error
      throw Object.assign(new Error(msg ? tt(msg) : tt('Сервер відповів помилкою {status}', { status: res.status })), { status: res.status })
    }
    return data as T
  } finally {
    clearTimeout(timer)
  }
}

// ---------- Синхронізація ----------

let running = false
let queued = false
/** Статус шифрування вже звірено із сервером у цьому сеансі */
let e2eChecked = false
/** Вікно «Введіть фразу» вже показували в цьому сеансі */
let lockedPrompted = false
let timer: ReturnType<typeof setTimeout> | undefined

export interface SyncOptions {
  /** Звірити кількість із сервером (для першого підключення та ручної перевірки) */
  verify?: boolean
  /** Вікно закривається чи ховається: надіслати негайно й так, щоб запит дожив */
  urgent?: boolean
}

export async function syncNow(opts: SyncOptions = {}): Promise<void> {
  const cfg = readConfig()
  if (!cfg?.url || !cfg.token) {
    refreshState()
    return
  }
  if (running) {
    queued = true
    return
  }
  flushPending() // спершу все набране на диск, разом зі станом CRDT
  running = true
  sync.status = 'syncing'
  sync.error = ''
  try {
    // Шифрування: статус звіряємо з сервером раз за сеанс. Без ключа синхронізація стоїть, нотатки лишаються на пристрої
    const mode = await ensureE2E(cfg)
    if (mode === 'locked') {
      sync.status = 'error'
      sync.error = tt('Профіль зашифровано. Введіть фразу шифрування або ключ відновлення, щоб продовжити синхронізацію')
      if (!lockedPrompted) {
        lockedPrompted = true
        app.e2eOpen = true
      }
      return
    }
    const startedAt = nowStamp()
    const t0 = Date.now()
    const from = Math.max(0, cfg.pushed - 1000) // невеликий запас: повторне надсилання безпечне
    const tombstones = await db.getAll<{ id: string; kind: 'note' | 'collection' | 'file'; at: number }>('tombstones')
    const plain = {
      notes: clone(app.notes.filter((n: Note) => !isLocalOnly(n) && n.updated > from)),
      collections: clone(app.collections.filter((c) => stampOf(c) > from)),
      tombstones: tombstones.filter((t) => t.at > from),
    }
    const encrypted = mode === 'on'
    // З шифруванням на сервер іде лише шифртекст: назви, текст і теги він не бачить
    const out = {
      notes: encrypted ? await Promise.all(plain.notes.map(sealNote)) : plain.notes,
      collections: encrypted ? await Promise.all(plain.collections.map(sealCollection)) : plain.collections,
      tombstones: plain.tombstones,
    }
    const firstRun = cfg.pulled === 0
    const reply = await api<RemoteChanges & { now: number; skipped?: number; quota?: boolean; counts?: { notes: number; collections: number }; entries?: EntryIn[] }>(cfg.url, '/sync', {
      token: cfg.token,
      body: { since: cfg.pulled, counts: firstRun || !!opts.verify, ...out },
      keepalive: opts.urgent,
    })
    commitSent()
    let data: typeof reply = reply
    if (encrypted) {
      const opened = await openEntries(reply.entries ?? [])
      const cols = await openCollections(reply.collections as unknown as { id: string; enc?: string }[])
      data = { ...reply, notes: opened.notes, collections: cols.collections }
      if (opened.bad + cols.bad > 0) {
        notify(tt('Не вдалося розшифрувати записів: {n}. Перевірте, що введено правильну фразу', { n: opened.bad + cols.bad }))
        // Усе не розшифрувалось: ключ на цьому пристрої, найімовірніше, чужий
        if (opened.notes.length + cols.collections.length === 0 && opened.bad + cols.bad >= 3) {
          forgetKey()
          e2e.status = 'locked'
        }
      }
    }
    // Час сервера: позначки «змінено» ставимо за ним, щоб неточний годинник не вирішував, чия правка новіша
    const skew = data.now - (t0 + Date.now()) / 2
    const changed = await mergeRemote(data, new Map(tombstones.map((t) => [t.id, t.at])), cfg.pushed)
    if (data.counts) {
      sync.check = {
        serverNotes: data.counts.notes,
        serverCollections: data.counts.collections,
        localNotes: app.notes.filter((n: Note) => !isLocalOnly(n)).length,
        localCollections: app.collections.length,
      }
    }
    if (firstRun) {
      // Перше підключення: одразу показуємо, що саме прийшло, щоб було видно, що все працює
      notify(tt('Підключено. Отримано нотаток: {length}, тек: {length2}', { length: data.notes.length, length2: data.collections.length }))
    }
    // Перечитуємо налаштування: поки йшов запит, їх могли змінити (вимкнули чи підключили інший сервер)
    const now = readConfig()
    if (now && now.url === cfg.url && now.token === cfg.token) {
      const prevSkew = now.skew ?? 0
      const newSkew = Math.abs(skew) < 2000 ? 0 : Math.round(skew)
      setSkew(newSkew)
      // Годинник змінився помітно: позначки часу зсунулись, тож надішлемо все ще раз (це безпечно)
      const moved = Math.abs(newSkew - prevSkew) > 2000
      writeConfig({ ...now, pulled: Math.max(0, data.now - 5000), pushed: moved ? 0 : startedAt, skew: newSkew })
      if (moved) queued = true
    }
    sync.status = 'idle'
    sync.last = Date.now()
    sync.sent = out.notes.length + out.collections.length + out.tombstones.length
    sync.received = changed
    sync.pending = countPending()
    pushFiles(cfg).then(() => maybePurge(cfg)).catch(() => {})
    void syncPrefsRemote(cfg)
    if (data.quota) notify(tt('Перевищено ліміт обсягу на сервері. Нові зміни не зберігаються: видаліть непотрібне або зверніться до адміністратора'))
    else if (data.skipped) notify(tt('Не синхронізовано великих нотаток: {skipped}', { skipped: data.skipped }))
  } catch (e) {
    dropSent()
    if ((e as { status?: number }).status === 409 && e2e.status !== 'on') {
      // Профіль тим часом зашифрували на іншому пристрої: перевіримо статус і запросимо фразу
      e2eChecked = false
      schedule(500)
    }
    if ((e as { status?: number }).status === 401 && readConfig()?.token === cfg.token) {
      // Ключ недійсний (відключений або введений неправильно): забуваємо його, нотатки на пристрої лишаються
      writeConfig(null)
      refreshState()
      sync.error = tt('Ключ цього пристрою більше не діє. Увійдіть знову, нотатки на пристрої збережені.')
    } else {
      sync.status = 'error'
      sync.error = friendly(e)
    }
  } finally {
    running = false
    sync.pending = countPending()
    if (queued) {
      queued = false
      schedule(1000)
    }
  }
}

/** Відкладена синхронізація: кілька змін поспіль дають один запит */
export function schedule(delay = 1500) {
  if (!sync.configured) return
  sync.pending = countPending()
  clearTimeout(timer)
  timer = setTimeout(syncNow, delay)
}

/** Запускає автоматичну синхронізацію; повертає функцію зупинки */
export function startSync(): () => void {
  refreshState()
  // Налаштування профілю (тема, шрифт, модулі, ім'я, фото) стежать за змінами, коли застосунок готовий
  let stopPrefs: (() => void) | null = null
  const beginPrefs = () => {
    if (stopPrefs) return
    stopPrefs = startPrefs(account.id)
    // Фото профілю автоматично береться з акаунта Google (один раз на профіль; далі можна змінити чи прибрати)
    void refreshAccount().then(() => {
      try {
        const key = 'mynote.gphoto.' + account.id
        if (account.id && account.gphoto && !app.profile.photo && !localStorage.getItem(key)) {
          setProfile({ photo: account.gphoto })
          localStorage.setItem(key, '1')
        }
      } catch {
        /* ігноруємо */
      }
      void refreshPush()
      return localizePhoto()
    })
  }
  let prefsTimer: ReturnType<typeof setTimeout> | undefined
  onPrefsDirty(() => {
    clearTimeout(prefsTimer)
    prefsTimer = setTimeout(() => {
      const c = readConfig()
      if (c) void syncPrefsRemote(c, true)
    }, 1500)
  })
  if (app.ready) beginPrefs()
  const offs = [
    on('app:ready', beginPrefs),
    on('note:created', () => schedule()),
    on('note:updated', () => schedule()),
    on('note:trashed', () => schedule(500)),
    on('note:restored', () => schedule(500)),
    on('note:deleted', () => schedule(500)),
    on('collection:changed', () => schedule(800)),
    on('app:ready', () => {
      autoPairFromLink().finally(syncNow)
    }),
  ]
  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      syncNow()
      void refreshPush()
    } else syncNow({ urgent: true }) // вікно сховали чи закривають: усе набране одразу на сервер
  }
  const onHide = () => syncNow({ urgent: true })
  const onOnline = () => syncNow()
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  window.addEventListener('online', onOnline)
  window.addEventListener('pagehide', onHide)
  void refreshPush()

  // Постійне опитування: у відкритому вікні кожні 8 с, у фоні раз на хвилину
  let stopped = false
  let poll: ReturnType<typeof setTimeout>
  const loop = () => {
    if (stopped) return
    poll = setTimeout(
      async () => {
        await syncNow()
        loop()
      },
      document.visibilityState === 'visible' ? POLL_VISIBLE : POLL_HIDDEN,
    )
  }
  loop()
  if (app.ready) {
    autoPairFromLink().finally(syncNow)
  }

  return () => {
    stopped = true
    stopPrefs?.()
    clearTimeout(prefsTimer)
    for (const off of offs) off()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('pagehide', onHide)
    clearTimeout(poll)
    clearTimeout(timer)
  }
}

// ---------- Підключення нових пристроїв без введення ключа ----------

/** Назва пристрою для списку підключених */
export function deviceName(): string {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) return tt('Windows-застосунок')
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : tt('Браузер')
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} · ${os}` : browser
}

/** Створює код для нового пристрою та посилання, яке підключає його одним відкриттям */
export async function createPairing(): Promise<{ code: string; expires: number; link: string }> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Спершу підключіть цей пристрій'))
  const res = await api<{ code: string; expires: number }>(cfg.url, '/pair/create', { token: cfg.token })
  const base = typeof location !== 'undefined' && location.protocol.startsWith('http') && !/tauri\.localhost$/.test(location.hostname)
    ? location.origin + location.pathname
    : WEB_URL
  const server = cfg.url === DEFAULT_URL ? '' : `&s=${encodeURIComponent(cfg.url)}`
  return { ...res, link: `${base}#pair=${res.code}${server}` }
}

/** Обмінює код на ключ пристрою й вмикає синхронізацію */
export async function claimPairing(code: string, url = DEFAULT_URL): Promise<void> {
  const res = await api<{ token: string }>(url, '/pair/claim', { body: { code, name: deviceName() } })
  configureSync(url, res.token)
  await syncNow()
}

/** Якщо сторінку відкрито за посиланням підключення (#pair=КОД), підключаємо пристрій автоматично */
export async function autoPairFromLink(): Promise<void> {
  if (typeof location === 'undefined' || !location.hash.includes('pair=')) return
  const params = new URLSearchParams(location.hash.slice(1))
  const code = params.get('pair')
  const server = params.get('s') ?? DEFAULT_URL
  // Код з адресного рядка прибираємо одразу: в історії браузера він не потрібен
  history.replaceState(null, '', location.pathname + location.search)
  if (!code || readConfig()?.token) return
  try {
    await claimPairing(code, server)
    notify(tt('Пристрій підключено до синхронізації'))
  } catch (e) {
    notify(tt('Не вдалося підключити: {friendly}', { friendly: friendly(e) }))
  }
}

/** Завантажити все з сервера заново й надіслати все локальне (лікує будь-які розбіжності) */
export async function fullResync(): Promise<void> {
  const cfg = readConfig()
  if (!cfg) return
  writeConfig({ ...cfg, pulled: 0, pushed: 0 })
  await syncNow({ verify: true })
}

// ---------- Наскрізне шифрування ----------

const fetchKeyBag = async (cfg: Config): Promise<KeyBag | null> => (await api<{ keybag: KeyBag | null }>(cfg.url, '/e2e/keybag', { token: cfg.token, method: 'GET' })).keybag

/** Звіряє статус шифрування профілю з сервером (раз за сеанс). Без мережі лишається те, що відомо на пристрої */
async function ensureE2E(cfg: Config): Promise<typeof e2e.status> {
  if (e2eChecked) return e2e.status
  try {
    const bag = await fetchKeyBag(cfg)
    if (!bag) {
      forgetKey()
      e2e.status = 'off'
    } else {
      const ok = (await loadKey()) && (await masterMatches(bag, storedMaster()!))
      if (!ok) forgetKey()
      e2e.status = ok ? 'on' : 'locked'
    }
    e2eChecked = true
    // Публічний сервер радить шифрування: один раз пропонуємо його профілям, які ще без нього
    if (e2e.status === 'off' && account.id && !promptDismissed()) {
      const c = await authConfig(cfg.url).catch(() => null)
      if (c?.e2eDefault) {
        e2e.suggest = true
        app.e2eOpen = true
      }
    }
  } catch {
    if (e2e.status === 'on') await loadKey()
  }
  return e2e.status
}

/** Усе локальне надсилаємо заново вже зашифрованим, а чужі зашифровані записи забираємо й зливаємо */
async function resetForFullPush(cfg: Config) {
  const files = await db.getAll<StoredFile>('files')
  if (files.length) await db.putMany('files', files.map((f) => ({ ...f, synced: false })))
  filesDirty = true
  writeConfig({ ...cfg, pulled: 0, pushed: 0 })
  void syncNow({ verify: true })
}

/** Картинки, що є лише на сервері, забираємо на пристрій: далі вони підуть на сервер уже зашифрованими */
async function downloadMissingFiles() {
  const ids = new Set<string>()
  for (const n of app.notes) for (const m of n.text.matchAll(/\(mn:([A-Za-z0-9_-]+)\)/g)) ids.add(m[1])
  for (const id of ids) {
    if (await db.getOne<StoredFile>('files', id)) continue
    const r = await fetchRemoteFile(id)
    if (r) await db.putMany('files', [{ id, name: '', type: r.mime, size: r.blob.size, noteId: null, created: Date.now(), blob: r.blob, synced: true } satisfies StoredFile])
  }
}

/** Після повного надсилання шифрованого: сервер видаляє відкриті копії нотаток, тек, версій і картинок */
async function maybePurge(cfg: Config) {
  if (!purgePending() || e2e.status !== 'on' || countPending() > 0) return
  if ((await db.getAll<StoredFile>('files')).some((f) => !f.synced)) return
  try {
    await api(cfg.url, '/e2e/purge', { token: cfg.token, body: {} })
    setPurgePending(false)
  } catch {
    /* повторимо після наступної синхронізації */
  }
}

/** Вмикає шифрування профілю. Повертає ключ відновлення, який користувач має зберегти (його не можна показати повторно без ключа на пристрої) */
export async function e2eSetup(passphrase: string): Promise<string> {
  const cfg = readConfig()
  if (!cfg?.token || !account.id) throw new Error(tt('Шифрування доступне для профілю: спершу увійдіть'))
  if (passphrase.length < 8) throw new Error(tt('Фраза має бути не коротшою за 8 символів'))
  await syncNow() // свіжі дані перед перемиканням
  await downloadMissingFiles()
  const master = generateMasterKey()
  await api(cfg.url, '/e2e/enable', { token: cfg.token, body: { keybag: await makeKeyBag(master, passphrase) } })
  await storeKey(master)
  e2e.status = 'on'
  e2e.suggest = false
  e2eChecked = true
  setPurgePending(true)
  await resetForFullPush(readConfig() ?? cfg)
  return toRecoveryKey(master)
}

/** Вводить ключ на цьому пристрої: за фразою або за ключем відновлення */
export async function e2eUnlock(secret: string): Promise<void> {
  const cfg = readConfig()
  if (!cfg?.token) throw new Error(tt('Спершу увійдіть у профіль'))
  const bag = await fetchKeyBag(cfg)
  if (!bag) throw new Error(tt('Шифрування для цього профілю не ввімкнено'))
  const text = secret.trim()
  let master = parseRecovery(text)
  if (master && !(await masterMatches(bag, master))) master = null
  if (!master) master = await unwrapMaster(bag, text)
  if (!master) throw new Error(tt('Неправильна фраза або ключ відновлення'))
  await storeKey(master)
  e2e.status = 'on'
  e2eChecked = true
  sync.error = ''
  await resetForFullPush(cfg)
}

/** «Не зараз» у пропозиції шифрування: більше не питаємо автоматично (увімкнути можна в Налаштуваннях) */
export function e2eDismiss() {
  dismissPrompt()
  e2e.suggest = false
  app.e2eOpen = false
}

// ---------- Вхід через Google ----------

export interface AuthConfig {
  enabled: boolean
  googleClientId: string | null
  e2eDefault?: boolean
}

export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** Адреса веб-версії: на ній відбувається вхід через Google (у Windows-застосунку Google не відкривається) */
export const WEB_URL: string = import.meta.env.VITE_WEB_URL || 'https://mynote.mvoron.workers.dev/'

export async function authConfig(url = DEFAULT_URL): Promise<AuthConfig> {
  return api<AuthConfig>(url, '/auth/config', { method: 'GET' })
}

interface LoginResult {
  token: string
  user: { id: string; email: string; gname: string; gphoto: string; admin: boolean }
  prefs: Record<string, Pref>
}

/**
 * Вхід у профіль: зберігає ключ профілю й відкриває його базу. Якщо це інший профіль, ніж активний,
 * застосунок перезавантажується, щоб відкрити локальну базу цього профілю (нотатки лишаються на пристрої).
 */
async function adoptLogin(url: string, res: LoginResult): Promise<void> {
  const info: ProfileInfo = { id: res.user.id, email: res.user.email, gname: res.user.gname, gphoto: res.user.gphoto, admin: res.user.admin }
  const key = syncKeyFor(info.id)
  const wasGuest = activeProfileId() === null
  if (activeProfileId() === info.id) {
    // Той самий профіль: просто новий ключ пристрою
    updateInfo(info.id, info)
    Object.assign(account, info)
    configureSync(url, res.token)
    await syncNow({ verify: true })
    return
  }
  activate(info.id, info)
  // Ім'я й фото профілю: з Google, поки ви не змінили їх самі (сервер їх уже має, якщо профіль не новий)
  try {
    const pk = prefsKeyFor(info.id)
    const merged: Record<string, Pref> = { ...(JSON.parse(localStorage.getItem(pk) ?? '{}') as Record<string, Pref>), ...res.prefs }
    const now = Date.now()
    if (!merged['profile.name'] && info.gname) merged['profile.name'] = { v: info.gname, t: now }
    if (!merged['profile.photo'] && info.gphoto) merged['profile.photo'] = { v: info.gphoto, t: now }
    localStorage.setItem(pk, JSON.stringify(merged))
    localStorage.setItem(`${pk}.pushed`, '0')
    localStorage.setItem(key, JSON.stringify({ url, token: res.token, pulled: 0, pushed: 0 }))
    // Старий загальний ключ належав базі, яку тепер забрав профіль
    if (wasGuest) localStorage.removeItem('mynote.sync')
  } catch {
    /* сховище може бути недоступним */
  }
  location.reload()
}

/** Фото з Google (посилання) зберігаємо в застосунку стисненим, щоб воно було й без мережі та синхронізувалось */
async function localizePhoto(): Promise<void> {
  const src = app.profile.photo
  if (!src.startsWith('https://')) return
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error(tt('фото не завантажилось')))
      img.src = src
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const cv = document.createElement('canvas')
    cv.width = cv.height = 128
    cv.getContext('2d')?.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 128, 128)
    const data = cv.toDataURL('image/jpeg', 0.85)
    if (app.profile.photo === src) setProfile({ photo: data })
  } catch {
    /* лишається посилання: працює, поки є мережа */
  }
}

/** Вихід із профілю: ключ забуваємо, локальна база профілю лишається на пристрої, відкривається гостьова */
export function signOut() {
  writeConfig(null)
  activate(null)
  location.reload()
}

/** Видаляє профіль і всі його дані на сервері; нотатки на цьому пристрої лишаються. Після цього виходить із профілю */
export async function deleteAccount(): Promise<string | null> {
  const cfg = readConfig()
  if (!cfg?.token) return tt('Спершу увійдіть у профіль')
  try {
    await api(cfg.url, '/profile/delete', { token: cfg.token, body: { confirm: true } })
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
  signOut()
  return null
}

/** Оновлює відомості про акаунт (пошта, права адміністратора) з сервера */
export async function refreshAccount(): Promise<void> {
  const cfg = readConfig()
  if (!cfg || !account.id) return
  try {
    const me = await api<{ user: LoginResult['user'] | null; admin: boolean }>(cfg.url, '/me', { token: cfg.token, method: 'GET' })
    if (me.user) {
      const info: ProfileInfo = { id: me.user.id, email: me.user.email, gname: me.user.gname, gphoto: me.user.gphoto, admin: me.user.admin }
      updateInfo(info.id, info)
      Object.assign(account, info)
    }
  } catch {
    /* офлайн: лишається збережене */
  }
}

let prefsSyncing = false
let prefsLast = 0

/** Надсилає змінені налаштування профілю й застосовує чужі (раз на 20 с або одразу, якщо є зміни) */
async function syncPrefsRemote(cfg: Config, force = false): Promise<void> {
  if (!account.id || prefsSyncing) return
  const pending = pendingPrefs()
  if (!force && !Object.keys(pending).length && Date.now() - prefsLast < 20_000) return
  prefsSyncing = true
  try {
    const startedAt = Date.now()
    const res = await api<{ prefs: Record<string, Pref>; now: number }>(cfg.url, '/profile/sync', { token: cfg.token, body: { prefs: pending } })
    applyRemotePrefs(res.prefs)
    markPrefsPushed(startedAt)
    prefsLast = Date.now()
  } catch {
    /* повторимо наступного разу */
  } finally {
    prefsSyncing = false
  }
}

/** Веб: обмінює токен Google на профіль і ключ цього пристрою; відкриває базу профілю */
export async function signInWithGoogle(idToken: string, url = DEFAULT_URL): Promise<string> {
  const res = await api<LoginResult & { email: string }>(url, '/auth/google', { body: { idToken, name: deviceName() } })
  await adoptLogin(url, res)
  return res.email
}

// ---------- Адміністратор ----------

export interface AdminState {
  open: boolean
  admins: string[]
  allowed: { email: string; added: number; added_by: string }[]
  users: { id: string; email: string; name: string; admin: boolean; bootstrap: boolean; created: number; lastLogin: number; notes: number }[]
}

async function adminCall<T>(path: string, body?: unknown): Promise<T> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Спершу увійдіть у профіль'))
  return api<T>(cfg.url, path, { token: cfg.token, ...(body === undefined ? { method: 'GET' as const } : { body }) })
}
/** Запит до сервера профілю від імені цього пристрою (для модулів: наприклад, імпорт календаря) */
export async function serverCall<T>(path: string, body?: unknown): Promise<T> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Для імпорту календаря увійдіть у профіль (Налаштування → Профіль)'))
  return api<T>(cfg.url, path, { token: cfg.token, body })
}

export const adminState = () => adminCall<AdminState>('/admin/state')
export const adminAllow = (email: string) => adminCall<AdminState>('/admin/allow', { email })
export const adminUnallow = (email: string) => adminCall<AdminState>('/admin/unallow', { email })
export const adminOpen = (open: boolean) => adminCall<AdminState>('/admin/open', { open })
export const adminRole = (id: string, admin: boolean) => adminCall<AdminState>('/admin/role', { id, admin })

/** Windows: починає вхід через браузер. Повертає коди та посилання, яке треба відкрити в браузері */
export async function startBrowserLogin(url = DEFAULT_URL): Promise<{ deviceCode: string; userCode: string; expires: number; link: string }> {
  const res = await api<{ deviceCode: string; userCode: string; expires: number }>(url, '/auth/device/start', { body: { name: deviceName() } })
  const server = url === DEFAULT_URL ? '' : `&s=${encodeURIComponent(url)}`
  return { ...res, link: `${WEB_URL}#link=${res.userCode}${server}` }
}

/** Чекає, поки вхід підтвердять у браузері; потім вмикає синхронізацію. Повертає false, якщо скасовано або вийшов час */
export async function waitBrowserLogin(deviceCode: string, expires: number, url = DEFAULT_URL, signal?: AbortSignal): Promise<boolean> {
  while (Date.now() < expires && !signal?.aborted) {
    await new Promise((r) => setTimeout(r, 2000))
    if (signal?.aborted) return false
    try {
      const res = await api<{ status: 'pending' | 'approved'; token?: string }>(url, '/auth/device/poll', { body: { deviceCode } })
      if (res.status === 'approved' && res.token) {
        // Профіль, під яким підтвердили вхід у браузері
        const me = await api<{ user: LoginResult['user'] | null; prefs: Record<string, Pref> }>(url, '/me', { token: res.token, method: 'GET' })
        if (me.user) await adoptLogin(url, { token: res.token, user: me.user, prefs: me.prefs })
        else {
          configureSync(url, res.token)
          await syncNow({ verify: true })
        }
        return true
      }
    } catch (e) {
      // 410: запит прострочений або вже використаний. Мережеві збої просто повторюємо
      if ((e as { status?: number }).status === 410) return false
      if (!/зв'язку|вчасно/i.test(friendly(e))) throw e
    }
  }
  return false
}

/** Веб: підтверджує вхід Windows-застосунку (за коротким кодом із посилання) від імені користувача Google */
export async function approveBrowserLogin(userCode: string, idToken: string, url = DEFAULT_URL): Promise<void> {
  await api(url, '/auth/device/approve', { body: { userCode, idToken } })
}

/** Код із посилання входу (#link=КОД), якщо сторінку відкрито з Windows-застосунку */
export function readLinkRequest(): { code: string; url: string } | null {
  if (typeof location === 'undefined' || !location.hash.includes('link=')) return null
  const params = new URLSearchParams(location.hash.slice(1))
  const code = params.get('link')
  if (!code) return null
  return { code, url: params.get('s') ?? DEFAULT_URL }
}

export function clearLinkRequest() {
  history.replaceState(null, '', location.pathname + location.search)
}

// ---------- Картинки ----------

let filesDirty = true

/** З'явився новий файл: його треба надіслати на сервер */
export function markFilesDirty() {
  filesDirty = true
  schedule()
}

/** Надсилає на сервер картинки, яких там ще немає. Помилка мережі не страшна: спробуємо наступного разу */
async function pushFiles(cfg: Config) {
  if (!filesDirty) return
  const files = (await db.getAll<StoredFile>('files')).filter((f) => !f.synced)
  const k = e2e.status === 'on' ? cryptoKey() : null
  for (const f of files) {
    try {
      const bytes = new Uint8Array(await f.blob.arrayBuffer())
      // З шифруванням файл (разом із типом) шифрується на пристрої; сервер бачить лише шифртекст
      const body = k ? { id: f.id, mime: ENC_MIME, data: await encryptFile(k, f.id, f.type, bytes) } : { id: f.id, mime: f.type, data: toB64(bytes) }
      await api(cfg.url, '/files/put', { token: cfg.token, body })
    } catch (e) {
      const status = (e as { status?: number }).status
      // Сервер назавжди відмовив (завеликий чи не картинка): більше не пробуємо
      if (status !== 413 && status !== 415 && status !== 400) return
      // Старіший сервер ще не приймає звук: запис лишається в черзі до його оновлення
      if (status === 415 && f.type.startsWith('audio/')) continue
    }
    await db.putMany('files', [{ ...f, synced: true }])
  }
  filesDirty = false
}

/** Завантажує картинку із сервера (якщо її ще немає на цьому пристрої) */
export async function fetchRemoteFile(id: string): Promise<{ blob: Blob; mime: string } | null> {
  const cfg = readConfig()
  if (!cfg?.url || !cfg.token) return null
  try {
    const res = await api<{ mime: string; data: string }>(cfg.url, '/files/get', { token: cfg.token, body: { id } })
    if (res.mime === ENC_MIME) {
      const k = cryptoKey()
      if (!k) return null
      const f = await decryptFile(k, id, res.data)
      return { blob: new Blob([f.bytes as BlobPart], { type: f.mime }), mime: f.mime }
    }
    return { blob: new Blob([fromB64(res.data) as BlobPart], { type: res.mime }), mime: res.mime }
  } catch {
    return null
  }
}

// ---------- Посилання для читання ----------

export interface ShareInfo {
  token: string
  expires: number | null
  /** Коли зроблено знімок */
  at: number
}

/** Зашифрований профіль: посилання відкрите, тож картинки й записи нотатки надсилаються для нього у відкритому вигляді */
async function uploadShareFiles(cfg: Config, token: string, text: string) {
  const ids = [...new Set([...text.matchAll(/\(mn:([A-Za-z0-9_-]{6,64})\)/g)].map((m) => m[1]))].slice(0, 20)
  for (const id of ids) {
    const blob = (await db.getOne<StoredFile>('files', id))?.blob ?? (await fetchRemoteFile(id))?.blob
    if (!blob) continue
    await api(cfg.url, '/share/file', { token: cfg.token, body: { token, id, mime: blob.type, data: toB64(new Uint8Array(await blob.arrayBuffer())) } })
  }
}

/** Створює (чи оновлює) посилання для читання зі знімком нотатки; ttlDays: null без обмеження */
export async function createShare(noteId: string, title: string, text: string, ttlDays: number | null): Promise<ShareInfo> {
  const cfg = requireCfg()
  const res = await api<{ token: string; expires: number | null; needFiles?: boolean }>(cfg.url, '/share/create', { token: cfg.token, body: { noteId, title, text, ttlDays } })
  if (res.needFiles) await uploadShareFiles(cfg, res.token, text)
  return { token: res.token, expires: res.expires, at: Date.now() }
}

export async function revokeShare(noteId: string): Promise<void> {
  const cfg = requireCfg()
  await api(cfg.url, '/share/revoke', { token: cfg.token, body: { noteId } })
}

/** Повне посилання на знімок: відкривається в браузері без входу */
export function shareLink(token: string): string {
  const cfg = readConfig()
  const base =
    typeof location !== 'undefined' && location.protocol.startsWith('http') && !/tauri\.localhost$/.test(location.hostname) ? location.origin + location.pathname : WEB_URL
  const server = cfg && cfg.url !== DEFAULT_URL ? `&s=${encodeURIComponent(cfg.url)}` : ''
  return `${base}#share=${token}${server}`
}

/** Читання за посиланням: без ключа, лише за кодом */
export async function fetchShare(token: string, url = DEFAULT_URL) {
  return api<{ title: string; text: string; created: number; expires: number | null; images: Record<string, { mime: string; data: string }> }>(url, '/share/get', { body: { token } })
}

/** Код із адреси (#share=КОД), якщо сторінку відкрито як посилання на нотатку */
export function readShareRequest(): { token: string; url: string } | null {
  if (typeof location === 'undefined' || !location.hash.includes('share=')) return null
  const params = new URLSearchParams(location.hash.slice(1))
  const token = params.get('share')
  return token ? { token, url: params.get('s') ?? DEFAULT_URL } : null
}

// ---------- Історія версій ----------

export interface VersionInfo {
  id: number
  saved: number
  title: string
  len: number
  preview: string
}

function requireCfg(): Config {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Історія версій доступна після підключення синхронізації'))
  return cfg
}

export async function listVersions(noteId: string): Promise<VersionInfo[]> {
  const cfg = requireCfg()
  return (await api<{ versions: VersionInfo[] }>(cfg.url, '/versions', { token: cfg.token, body: { id: noteId } })).versions
}

export async function getVersion(noteId: string, id: number): Promise<{ saved: number; title: string; text: string }> {
  const cfg = requireCfg()
  return api(cfg.url, '/versions/get', { token: cfg.token, body: { id, noteId } })
}

/** Зберігає поточний вміст як версію (щоб відновлення можна було скасувати) */
export async function saveVersion(noteId: string, title: string, text: string): Promise<void> {
  const cfg = requireCfg()
  await api(cfg.url, '/versions/save', { token: cfg.token, body: { noteId, title, text } })
}

export interface DeviceInfo {
  id: string
  name: string
  created: number
  last_seen: number
}

export async function listDevices(): Promise<{ devices: DeviceInfo[]; current: string | null }> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Синхронізацію не підключено'))
  return api(cfg.url, '/devices', { token: cfg.token, method: 'GET' })
}

export async function revokeDevice(id: string): Promise<void> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Синхронізацію не підключено'))
  await api(cfg.url, '/devices/revoke', { token: cfg.token, body: { id } })
}

// ---------- Web Push (нагадування з закритим застосунком) ----------
const PUSH_KEY = 'mynote.push'

const b64uToBytes = (s: string): Uint8Array => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** Push доступний у браузері й PWA; у Windows-застосунку нагадування показує сама оболонка */
export function pushSupported(): boolean {
  return typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window) && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** iPhone дає push лише застосунку, доданому на екран «Початок» */
export function pushNeedsInstall(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
  return ios && !standalone
}

export function pushActive(): boolean {
  try {
    return localStorage.getItem(PUSH_KEY) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted'
  } catch {
    return false
  }
}

async function pushSubscription(create: boolean): Promise<PushSubscription | null> {
  const cfg = readConfig()
  if (!cfg?.token) return null
  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing || !create) return existing
  const { key } = await api<{ key: string | null }>(cfg.url, '/push/key', { method: 'GET' })
  if (!key) throw new Error(tt('Сервер не підтримує push: його ще не налаштовано'))
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) as BufferSource })
}

/** Вмикає push на цьому пристрої: дозвіл, підписка, реєстрація на сервері. Повертає причину невдачі або null */
export async function enablePush(): Promise<string | null> {
  const cfg = readConfig()
  if (!pushSupported()) return tt('Цей браузер не підтримує push')
  if (pushNeedsInstall()) return tt('На iPhone спершу додайте застосунок на екран «Початок» (Поділитися → На початковий екран) і відкрийте його звідти.')
  if (!cfg?.token) return tt('Спершу увійдіть у профіль')
  try {
    if ((await Notification.requestPermission()) !== 'granted') return tt('Дозвіл на сповіщення не надано')
    const sub = await pushSubscription(true)
    if (!sub) return tt('Спершу увійдіть у профіль')
    await api(cfg.url, '/push/subscribe', { token: cfg.token, body: sub.toJSON() })
    localStorage.setItem(PUSH_KEY, '1')
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

export async function disablePush(): Promise<void> {
  const cfg = readConfig()
  try {
    localStorage.removeItem(PUSH_KEY)
    const sub = await pushSubscription(false)
    if (sub) {
      if (cfg?.token) await api(cfg.url, '/push/unsubscribe', { token: cfg.token, body: { endpoint: sub.endpoint } }).catch(() => {})
      await sub.unsubscribe()
    }
  } catch {
    /* ігноруємо */
  }
}

let lastEventPush = ''

/** Передає серверу найближчі нагадування про події щоденника (час спрацювання в мс і текст), щоб push прийшов і з закритим застосунком */
export async function syncEventPushes(items: { k: string; at: number; t: string }[]): Promise<void> {
  const cfg = readConfig()
  if (!pushSupported() || !pushActive() || !cfg?.token) return
  // З шифруванням текст події сервер не бачить: у push іде загальний напис
  if (e2e.status === 'on') items = items.map((i) => ({ ...i, t: tt('Нагадування про подію щоденника') }))
  const sig = JSON.stringify(items)
  if (sig === lastEventPush) return
  try {
    await api(cfg.url, '/push/events', { token: cfg.token, body: { items } })
    lastEventPush = sig
  } catch {
    /* повторимо, коли щоденник зміниться або застосунок відкриють знову */
  }
}

let pushChecked = 0

/**
 * Якщо push увімкнено, заново реєструє підписку на сервері: сервер видаляє «мертві» підписки, а браузер може
 * їх змінювати чи губити. Якщо підписки вже немає, створює нову (дозвіл на сповіщення вже надано).
 */
export async function refreshPush(): Promise<void> {
  const cfg = readConfig()
  if (!pushSupported() || !pushActive() || !cfg?.token || Date.now() - pushChecked < 10 * 60_000) return
  try {
    const sub = await pushSubscription(true)
    if (!sub) return
    await api(cfg.url, '/push/subscribe', { token: cfg.token, body: sub.toJSON() })
    pushChecked = Date.now()
  } catch {
    /* повторимо при наступному поверненні в застосунок */
  }
}
 Двигун синхронізації: надсилає локальні зміни на сервер і забирає чужі.
// Працює офлайн: без інтернету зміни просто чекають, а при появі зв'язку підуть самі.
import { nowStamp, setSkew } from './clock'
import { fromB64, toB64 } from './crdt-core'
import { decryptFile, encryptFile, ENC_MIME, fromRecoveryKey as parseRecovery, generateMasterKey, makeKeyBag, masterMatches, toRecoveryKey, unwrapMaster, type KeyBag } from './e2e-crypto'
import {
  commitSent,
  cryptoKey,
  dismissPrompt,
  dropSent,
  e2e,
  forgetKey,
  loadKey,
  openCollections,
  openEntries,
  promptDismissed,
  purgePending,
  sealCollection,
  sealNote,
  setPurgePending,
  storeKey,
  storedMaster,
  type EntryIn,
} from './e2e.svelte'
import { on } from './events'
import * as db from './storage'
import type { StoredFile } from './storage'
import { app, flushPending, mergeRemote, notify, setProfile, updateNote, type RemoteChanges } from './store.svelte'
import { applyRemotePrefs, markPrefsPushed, onPrefsDirty, pendingPrefs, seedPrefs, startPrefs, type Pref } from './prefs.svelte'
import { activate, activeProfileId, profileInfo, prefsKeyFor, syncKeyFor, updateInfo, type ProfileInfo } from './profiles'
import { isLocalOnly, type Collection, type Note } from './types'

import { tt } from './i18n'
/** Ключ підключення до сервера: окремий для кожного профілю (для гостя старий загальний) */
const KEY = syncKeyFor(activeProfileId())

/** Акаунт Google, під яким відкрито профіль (id = null: гостьовий режим без входу) */
export const account = $state({
  id: activeProfileId(),
  email: profileInfo(activeProfileId())?.email ?? '',
  gname: profileInfo(activeProfileId())?.gname ?? '',
  gphoto: profileInfo(activeProfileId())?.gphoto ?? '',
  admin: profileInfo(activeProfileId())?.admin ?? false,
})

/** Типова адреса вашого сервера; її можна змінити в «Додатково» */
export const DEFAULT_URL: string = import.meta.env.VITE_SYNC_URL || 'https://mynote-sync.mvoron.workers.dev'

/** Як часто питати сервер про чужі зміни, поки вікно відкрите / у фоні */
const POLL_VISIBLE = 8_000
const POLL_HIDDEN = 60_000
const REQUEST_TIMEOUT = 20_000

interface Config {
  url: string
  /** Ключ пристрою (або головний ключ, якщо його вказали вручну) */
  token: string
  /** Час сервера, з якого брати чужі зміни */
  pulled: number
  /** Час (цього пристрою), з якого надсилати власні зміни */
  pushed: number
  /** Різниця годинника сервера й цього пристрою, мс */
  skew?: number
}

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error'

export const sync = $state({
  configured: false,
  status: 'off' as SyncStatus,
  last: 0,
  error: '',
  url: '',
  /** Скільки змін надіслано й отримано під час останньої синхронізації */
  sent: 0,
  received: 0,
  /** Скільки нотаток ще не надіслано на сервер */
  pending: 0,
  /** Результат звіряння з сервером: скільки там нотаток і тек проти локальних */
  check: null as null | { serverNotes: number; serverCollections: number; localNotes: number; localCollections: number },
})

function readConfig(): Config | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Config) : null
  } catch {
    return null
  }
}

function writeConfig(cfg: Config | null) {
  try {
    if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg))
    else localStorage.removeItem(KEY)
  } catch {
    /* сховище може бути недоступним */
  }
}

/** Нотатки, змінені після останнього успішного надсилання */
function countPending(): number {
  const cfg = readConfig()
  if (!cfg) return 0
  return app.notes.filter((n: Note) => !isLocalOnly(n) && n.updated > cfg.pushed - 1000).length
}

/** Стан синхронізації однієї нотатки для «Відомостей» */
export function noteSyncState(n: Note): { kind: 'local' | 'unset' | 'pending' | 'error' | 'ok'; label: string } {
  void sync.last // залежність: стан оновлюється після кожної синхронізації
  void sync.pending
  if (isLocalOnly(n)) return { kind: 'local', label: tt('Лише на цьому пристрої') }
  const cfg = readConfig()
  if (!cfg?.url || !cfg.token) return { kind: 'unset', label: tt('Сервер не підключено') }
  if (sync.status === 'error') return { kind: 'error', label: tt('Помилка синхронізації') }
  if (n.updated > cfg.pushed - 1000) return { kind: 'pending', label: sync.status === 'syncing' ? tt('Надсилається…') : tt('Очікує надсилання') }
  return { kind: 'ok', label: tt('Синхронізовано з сервером') }
}

/** Вмикає чи вимикає синхронізацію однієї нотатки. Вимкнена лишається тільки на цьому пристрої. */
export function setNoteSynced(noteId: string, synced: boolean) {
  const n = app.notes.find((x: Note) => x.id === noteId)
  if (!n) return
  const { localOnly: _old, ...rest } = n.meta
  updateNote(noteId, { meta: synced ? rest : { ...rest, localOnly: true } })
  if (synced) schedule(500)
}

function refreshState() {
  const cfg = readConfig()
  setSkew(cfg?.skew ?? 0)
  sync.configured = !!cfg?.url && !!cfg.token
  sync.url = cfg?.url ?? DEFAULT_URL
  if (!sync.configured) sync.status = 'off'
  else if (sync.status === 'off') sync.status = 'idle'
}

export function hasSavedToken(): boolean {
  return !!readConfig()?.token
}

/** Зберігає адресу й ключ; пустий ключ означає «лишити попередній» */
export function configureSync(url: string, token: string) {
  const prev = readConfig()
  const cleanUrl = url.trim().replace(/\/+$/, '')
  const cleanToken = token.trim() || prev?.token || ''
  const sameServer = prev?.url === cleanUrl && prev?.token === cleanToken
  writeConfig({
    url: cleanUrl,
    token: cleanToken,
    pulled: sameServer ? prev!.pulled : 0,
    pushed: sameServer ? prev!.pushed : 0,
  })
  refreshState()
}

export function disableSync() {
  writeConfig(null)
  sync.status = 'off'
  sync.error = ''
  refreshState()
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const stampOf = (c: Collection) => c.updated ?? c.created

function friendly(e: unknown): string {
  if (e instanceof DOMException && e.name === 'AbortError') return tt('Сервер не відповів вчасно')
  const msg = e instanceof Error ? e.message : String(e)
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return tt('Немає зв\'язку із сервером')
  return msg
}

/** Запит до сервера з обмеженням часу: зависле з'єднання не блокує наступні синхронізації */
async function api<T>(
  url: string,
  path: string,
  opts: { token?: string; body?: unknown; method?: 'GET' | 'POST'; keepalive?: boolean } = {},
): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT)
  try {
    const payload = opts.method === 'GET' ? undefined : JSON.stringify(opts.body ?? {})
    const res = await fetch(`${url.replace(/\/+$/, '')}${path}`, {
      method: opts.method ?? 'POST',
      headers: {
        'content-type': 'application/json',
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      },
      body: payload,
      // Під час закриття вікна запит має дожити сам; браузер дозволяє це лише для малих запитів
      keepalive: !!opts.keepalive && (payload?.length ?? 0) < 60_000,
      signal: ctrl.signal,
    })
    if (res.status === 401) {
      throw Object.assign(new Error(tt('Пристрій не підключено або його відключили. Увійдіть знову')), { status: 401 })
    }
    let data: unknown = null
    try {
      data = await res.json()
    } catch {
      /* відповідь без JSON */
    }
    if (!res.ok) {
      const msg = (data as { error?: string } | null)?.error
      throw Object.assign(new Error(msg ? tt(msg) : tt('Сервер відповів помилкою {status}', { status: res.status })), { status: res.status })
    }
    return data as T
  } finally {
    clearTimeout(timer)
  }
}

// ---------- Синхронізація ----------

let running = false
let queued = false
/** Статус шифрування вже звірено із сервером у цьому сеансі */
let e2eChecked = false
/** Вікно «Введіть фразу» вже показували в цьому сеансі */
let lockedPrompted = false
let timer: ReturnType<typeof setTimeout> | undefined

export interface SyncOptions {
  /** Звірити кількість із сервером (для першого підключення та ручної перевірки) */
  verify?: boolean
  /** Вікно закривається чи ховається: надіслати негайно й так, щоб запит дожив */
  urgent?: boolean
}

export async function syncNow(opts: SyncOptions = {}): Promise<void> {
  const cfg = readConfig()
  if (!cfg?.url || !cfg.token) {
    refreshState()
    return
  }
  if (running) {
    queued = true
    return
  }
  flushPending() // спершу все набране на диск, разом зі станом CRDT
  running = true
  sync.status = 'syncing'
  sync.error = ''
  try {
    // Шифрування: статус звіряємо з сервером раз за сеанс. Без ключа синхронізація стоїть, нотатки лишаються на пристрої
    const mode = await ensureE2E(cfg)
    if (mode === 'locked') {
      sync.status = 'error'
      sync.error = tt('Профіль зашифровано. Введіть фразу шифрування або ключ відновлення, щоб продовжити синхронізацію')
      if (!lockedPrompted) {
        lockedPrompted = true
        app.e2eOpen = true
      }
      return
    }
    const startedAt = nowStamp()
    const t0 = Date.now()
    const from = Math.max(0, cfg.pushed - 1000) // невеликий запас: повторне надсилання безпечне
    const tombstones = await db.getAll<{ id: string; kind: 'note' | 'collection' | 'file'; at: number }>('tombstones')
    const plain = {
      notes: clone(app.notes.filter((n: Note) => !isLocalOnly(n) && n.updated > from)),
      collections: clone(app.collections.filter((c) => stampOf(c) > from)),
      tombstones: tombstones.filter((t) => t.at > from),
    }
    const encrypted = mode === 'on'
    // З шифруванням на сервер іде лише шифртекст: назви, текст і теги він не бачить
    const out = {
      notes: encrypted ? await Promise.all(plain.notes.map(sealNote)) : plain.notes,
      collections: encrypted ? await Promise.all(plain.collections.map(sealCollection)) : plain.collections,
      tombstones: plain.tombstones,
    }
    const firstRun = cfg.pulled === 0
    const reply = await api<RemoteChanges & { now: number; skipped?: number; quota?: boolean; counts?: { notes: number; collections: number }; entries?: EntryIn[] }>(cfg.url, '/sync', {
      token: cfg.token,
      body: { since: cfg.pulled, counts: firstRun || !!opts.verify, ...out },
      keepalive: opts.urgent,
    })
    commitSent()
    let data: typeof reply = reply
    if (encrypted) {
      const opened = await openEntries(reply.entries ?? [])
      const cols = await openCollections(reply.collections as unknown as { id: string; enc?: string }[])
      data = { ...reply, notes: opened.notes, collections: cols.collections }
      if (opened.bad + cols.bad > 0) {
        notify(tt('Не вдалося розшифрувати записів: {n}. Перевірте, що введено правильну фразу', { n: opened.bad + cols.bad }))
        // Усе не розшифрувалось: ключ на цьому пристрої, найімовірніше, чужий
        if (opened.notes.length + cols.collections.length === 0 && opened.bad + cols.bad >= 3) {
          forgetKey()
          e2e.status = 'locked'
        }
      }
    }
    // Час сервера: позначки «змінено» ставимо за ним, щоб неточний годинник не вирішував, чия правка новіша
    const skew = data.now - (t0 + Date.now()) / 2
    const changed = await mergeRemote(data, new Map(tombstones.map((t) => [t.id, t.at])), cfg.pushed)
    if (data.counts) {
      sync.check = {
        serverNotes: data.counts.notes,
        serverCollections: data.counts.collections,
        localNotes: app.notes.filter((n: Note) => !isLocalOnly(n)).length,
        localCollections: app.collections.length,
      }
    }
    if (firstRun) {
      // Перше підключення: одразу показуємо, що саме прийшло, щоб було видно, що все працює
      notify(tt('Підключено. Отримано нотаток: {length}, тек: {length2}', { length: data.notes.length, length2: data.collections.length }))
    }
    // Перечитуємо налаштування: поки йшов запит, їх могли змінити (вимкнули чи підключили інший сервер)
    const now = readConfig()
    if (now && now.url === cfg.url && now.token === cfg.token) {
      const prevSkew = now.skew ?? 0
      const newSkew = Math.abs(skew) < 2000 ? 0 : Math.round(skew)
      setSkew(newSkew)
      // Годинник змінився помітно: позначки часу зсунулись, тож надішлемо все ще раз (це безпечно)
      const moved = Math.abs(newSkew - prevSkew) > 2000
      writeConfig({ ...now, pulled: Math.max(0, data.now - 5000), pushed: moved ? 0 : startedAt, skew: newSkew })
      if (moved) queued = true
    }
    sync.status = 'idle'
    sync.last = Date.now()
    sync.sent = out.notes.length + out.collections.length + out.tombstones.length
    sync.received = changed
    sync.pending = countPending()
    pushFiles(cfg).then(() => maybePurge(cfg)).catch(() => {})
    void syncPrefsRemote(cfg)
    if (data.quota) notify(tt('Перевищено ліміт обсягу на сервері. Нові зміни не зберігаються: видаліть непотрібне або зверніться до адміністратора'))
    else if (data.skipped) notify(tt('Не синхронізовано великих нотаток: {skipped}', { skipped: data.skipped }))
  } catch (e) {
    dropSent()
    if ((e as { status?: number }).status === 409 && e2e.status !== 'on') {
      // Профіль тим часом зашифрували на іншому пристрої: перевіримо статус і запросимо фразу
      e2eChecked = false
      schedule(500)
    }
    if ((e as { status?: number }).status === 401 && readConfig()?.token === cfg.token) {
      // Ключ недійсний (відключений або введений неправильно): забуваємо його, нотатки на пристрої лишаються
      writeConfig(null)
      refreshState()
      sync.error = tt('Ключ цього пристрою більше не діє. Увійдіть знову, нотатки на пристрої збережені.')
    } else {
      sync.status = 'error'
      sync.error = friendly(e)
    }
  } finally {
    running = false
    sync.pending = countPending()
    if (queued) {
      queued = false
      schedule(1000)
    }
  }
}

/** Відкладена синхронізація: кілька змін поспіль дають один запит */
export function schedule(delay = 1500) {
  if (!sync.configured) return
  sync.pending = countPending()
  clearTimeout(timer)
  timer = setTimeout(syncNow, delay)
}

/** Запускає автоматичну синхронізацію; повертає функцію зупинки */
export function startSync(): () => void {
  refreshState()
  // Налаштування профілю (тема, шрифт, модулі, ім'я, фото) стежать за змінами, коли застосунок готовий
  let stopPrefs: (() => void) | null = null
  const beginPrefs = () => {
    if (stopPrefs) return
    stopPrefs = startPrefs(account.id)
    // Фото профілю автоматично береться з акаунта Google (один раз на профіль; далі можна змінити чи прибрати)
    void refreshAccount().then(() => {
      try {
        const key = 'mynote.gphoto.' + account.id
        if (account.id && account.gphoto && !app.profile.photo && !localStorage.getItem(key)) {
          setProfile({ photo: account.gphoto })
          localStorage.setItem(key, '1')
        }
      } catch {
        /* ігноруємо */
      }
      void refreshPush()
      return localizePhoto()
    })
  }
  let prefsTimer: ReturnType<typeof setTimeout> | undefined
  onPrefsDirty(() => {
    clearTimeout(prefsTimer)
    prefsTimer = setTimeout(() => {
      const c = readConfig()
      if (c) void syncPrefsRemote(c, true)
    }, 1500)
  })
  if (app.ready) beginPrefs()
  const offs = [
    on('app:ready', beginPrefs),
    on('note:created', () => schedule()),
    on('note:updated', () => schedule()),
    on('note:trashed', () => schedule(500)),
    on('note:restored', () => schedule(500)),
    on('note:deleted', () => schedule(500)),
    on('collection:changed', () => schedule(800)),
    on('app:ready', () => {
      autoPairFromLink().finally(syncNow)
    }),
  ]
  const onVisible = () => {
    if (document.visibilityState === 'visible') syncNow()
    else syncNow({ urgent: true }) // вікно сховали чи закривають: усе набране одразу на сервер
  }
  const onHide = () => syncNow({ urgent: true })
  const onOnline = () => syncNow()
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  window.addEventListener('online', onOnline)
  window.addEventListener('pagehide', onHide)

  // Постійне опитування: у відкритому вікні кожні 8 с, у фоні раз на хвилину
  let stopped = false
  let poll: ReturnType<typeof setTimeout>
  const loop = () => {
    if (stopped) return
    poll = setTimeout(
      async () => {
        await syncNow()
        loop()
      },
      document.visibilityState === 'visible' ? POLL_VISIBLE : POLL_HIDDEN,
    )
  }
  loop()
  if (app.ready) {
    autoPairFromLink().finally(syncNow)
  }

  return () => {
    stopped = true
    stopPrefs?.()
    clearTimeout(prefsTimer)
    for (const off of offs) off()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('pagehide', onHide)
    clearTimeout(poll)
    clearTimeout(timer)
  }
}

// ---------- Підключення нових пристроїв без введення ключа ----------

/** Назва пристрою для списку підключених */
export function deviceName(): string {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) return tt('Windows-застосунок')
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : tt('Браузер')
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} · ${os}` : browser
}

/** Створює код для нового пристрою та посилання, яке підключає його одним відкриттям */
export async function createPairing(): Promise<{ code: string; expires: number; link: string }> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Спершу підключіть цей пристрій'))
  const res = await api<{ code: string; expires: number }>(cfg.url, '/pair/create', { token: cfg.token })
  const base = typeof location !== 'undefined' && location.protocol.startsWith('http') && !/tauri\.localhost$/.test(location.hostname)
    ? location.origin + location.pathname
    : WEB_URL
  const server = cfg.url === DEFAULT_URL ? '' : `&s=${encodeURIComponent(cfg.url)}`
  return { ...res, link: `${base}#pair=${res.code}${server}` }
}

/** Обмінює код на ключ пристрою й вмикає синхронізацію */
export async function claimPairing(code: string, url = DEFAULT_URL): Promise<void> {
  const res = await api<{ token: string }>(url, '/pair/claim', { body: { code, name: deviceName() } })
  configureSync(url, res.token)
  await syncNow()
}

/** Якщо сторінку відкрито за посиланням підключення (#pair=КОД), підключаємо пристрій автоматично */
export async function autoPairFromLink(): Promise<void> {
  if (typeof location === 'undefined' || !location.hash.includes('pair=')) return
  const params = new URLSearchParams(location.hash.slice(1))
  const code = params.get('pair')
  const server = params.get('s') ?? DEFAULT_URL
  // Код з адресного рядка прибираємо одразу: в історії браузера він не потрібен
  history.replaceState(null, '', location.pathname + location.search)
  if (!code || readConfig()?.token) return
  try {
    await claimPairing(code, server)
    notify(tt('Пристрій підключено до синхронізації'))
  } catch (e) {
    notify(tt('Не вдалося підключити: {friendly}', { friendly: friendly(e) }))
  }
}

/** Завантажити все з сервера заново й надіслати все локальне (лікує будь-які розбіжності) */
export async function fullResync(): Promise<void> {
  const cfg = readConfig()
  if (!cfg) return
  writeConfig({ ...cfg, pulled: 0, pushed: 0 })
  await syncNow({ verify: true })
}

// ---------- Наскрізне шифрування ----------

const fetchKeyBag = async (cfg: Config): Promise<KeyBag | null> => (await api<{ keybag: KeyBag | null }>(cfg.url, '/e2e/keybag', { token: cfg.token, method: 'GET' })).keybag

/** Звіряє статус шифрування профілю з сервером (раз за сеанс). Без мережі лишається те, що відомо на пристрої */
async function ensureE2E(cfg: Config): Promise<typeof e2e.status> {
  if (e2eChecked) return e2e.status
  try {
    const bag = await fetchKeyBag(cfg)
    if (!bag) {
      forgetKey()
      e2e.status = 'off'
    } else {
      const ok = (await loadKey()) && (await masterMatches(bag, storedMaster()!))
      if (!ok) forgetKey()
      e2e.status = ok ? 'on' : 'locked'
    }
    e2eChecked = true
    // Публічний сервер радить шифрування: один раз пропонуємо його профілям, які ще без нього
    if (e2e.status === 'off' && account.id && !promptDismissed()) {
      const c = await authConfig(cfg.url).catch(() => null)
      if (c?.e2eDefault) {
        e2e.suggest = true
        app.e2eOpen = true
      }
    }
  } catch {
    if (e2e.status === 'on') await loadKey()
  }
  return e2e.status
}

/** Усе локальне надсилаємо заново вже зашифрованим, а чужі зашифровані записи забираємо й зливаємо */
async function resetForFullPush(cfg: Config) {
  const files = await db.getAll<StoredFile>('files')
  if (files.length) await db.putMany('files', files.map((f) => ({ ...f, synced: false })))
  filesDirty = true
  writeConfig({ ...cfg, pulled: 0, pushed: 0 })
  void syncNow({ verify: true })
}

/** Картинки, що є лише на сервері, забираємо на пристрій: далі вони підуть на сервер уже зашифрованими */
async function downloadMissingFiles() {
  const ids = new Set<string>()
  for (const n of app.notes) for (const m of n.text.matchAll(/\(mn:([A-Za-z0-9_-]+)\)/g)) ids.add(m[1])
  for (const id of ids) {
    if (await db.getOne<StoredFile>('files', id)) continue
    const r = await fetchRemoteFile(id)
    if (r) await db.putMany('files', [{ id, name: '', type: r.mime, size: r.blob.size, noteId: null, created: Date.now(), blob: r.blob, synced: true } satisfies StoredFile])
  }
}

/** Після повного надсилання шифрованого: сервер видаляє відкриті копії нотаток, тек, версій і картинок */
async function maybePurge(cfg: Config) {
  if (!purgePending() || e2e.status !== 'on' || countPending() > 0) return
  if ((await db.getAll<StoredFile>('files')).some((f) => !f.synced)) return
  try {
    await api(cfg.url, '/e2e/purge', { token: cfg.token, body: {} })
    setPurgePending(false)
  } catch {
    /* повторимо після наступної синхронізації */
  }
}

/** Вмикає шифрування профілю. Повертає ключ відновлення, який користувач має зберегти (його не можна показати повторно без ключа на пристрої) */
export async function e2eSetup(passphrase: string): Promise<string> {
  const cfg = readConfig()
  if (!cfg?.token || !account.id) throw new Error(tt('Шифрування доступне для профілю: спершу увійдіть'))
  if (passphrase.length < 8) throw new Error(tt('Фраза має бути не коротшою за 8 символів'))
  await syncNow() // свіжі дані перед перемиканням
  await downloadMissingFiles()
  const master = generateMasterKey()
  await api(cfg.url, '/e2e/enable', { token: cfg.token, body: { keybag: await makeKeyBag(master, passphrase) } })
  await storeKey(master)
  e2e.status = 'on'
  e2e.suggest = false
  e2eChecked = true
  setPurgePending(true)
  await resetForFullPush(readConfig() ?? cfg)
  return toRecoveryKey(master)
}

/** Вводить ключ на цьому пристрої: за фразою або за ключем відновлення */
export async function e2eUnlock(secret: string): Promise<void> {
  const cfg = readConfig()
  if (!cfg?.token) throw new Error(tt('Спершу увійдіть у профіль'))
  const bag = await fetchKeyBag(cfg)
  if (!bag) throw new Error(tt('Шифрування для цього профілю не ввімкнено'))
  const text = secret.trim()
  let master = parseRecovery(text)
  if (master && !(await masterMatches(bag, master))) master = null
  if (!master) master = await unwrapMaster(bag, text)
  if (!master) throw new Error(tt('Неправильна фраза або ключ відновлення'))
  await storeKey(master)
  e2e.status = 'on'
  e2eChecked = true
  sync.error = ''
  await resetForFullPush(cfg)
}

/** «Не зараз» у пропозиції шифрування: більше не питаємо автоматично (увімкнути можна в Налаштуваннях) */
export function e2eDismiss() {
  dismissPrompt()
  e2e.suggest = false
  app.e2eOpen = false
}

// ---------- Вхід через Google ----------

export interface AuthConfig {
  enabled: boolean
  googleClientId: string | null
  e2eDefault?: boolean
}

export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** Адреса веб-версії: на ній відбувається вхід через Google (у Windows-застосунку Google не відкривається) */
export const WEB_URL: string = import.meta.env.VITE_WEB_URL || 'https://mynote.mvoron.workers.dev/'

export async function authConfig(url = DEFAULT_URL): Promise<AuthConfig> {
  return api<AuthConfig>(url, '/auth/config', { method: 'GET' })
}

interface LoginResult {
  token: string
  user: { id: string; email: string; gname: string; gphoto: string; admin: boolean }
  prefs: Record<string, Pref>
}

/**
 * Вхід у профіль: зберігає ключ профілю й відкриває його базу. Якщо це інший профіль, ніж активний,
 * застосунок перезавантажується, щоб відкрити локальну базу цього профілю (нотатки лишаються на пристрої).
 */
async function adoptLogin(url: string, res: LoginResult): Promise<void> {
  const info: ProfileInfo = { id: res.user.id, email: res.user.email, gname: res.user.gname, gphoto: res.user.gphoto, admin: res.user.admin }
  const key = syncKeyFor(info.id)
  const wasGuest = activeProfileId() === null
  if (activeProfileId() === info.id) {
    // Той самий профіль: просто новий ключ пристрою
    updateInfo(info.id, info)
    Object.assign(account, info)
    configureSync(url, res.token)
    await syncNow({ verify: true })
    return
  }
  activate(info.id, info)
  // Ім'я й фото профілю: з Google, поки ви не змінили їх самі (сервер їх уже має, якщо профіль не новий)
  try {
    const pk = prefsKeyFor(info.id)
    const merged: Record<string, Pref> = { ...(JSON.parse(localStorage.getItem(pk) ?? '{}') as Record<string, Pref>), ...res.prefs }
    const now = Date.now()
    if (!merged['profile.name'] && info.gname) merged['profile.name'] = { v: info.gname, t: now }
    if (!merged['profile.photo'] && info.gphoto) merged['profile.photo'] = { v: info.gphoto, t: now }
    localStorage.setItem(pk, JSON.stringify(merged))
    localStorage.setItem(`${pk}.pushed`, '0')
    localStorage.setItem(key, JSON.stringify({ url, token: res.token, pulled: 0, pushed: 0 }))
    // Старий загальний ключ належав базі, яку тепер забрав профіль
    if (wasGuest) localStorage.removeItem('mynote.sync')
  } catch {
    /* сховище може бути недоступним */
  }
  location.reload()
}

/** Фото з Google (посилання) зберігаємо в застосунку стисненим, щоб воно було й без мережі та синхронізувалось */
async function localizePhoto(): Promise<void> {
  const src = app.profile.photo
  if (!src.startsWith('https://')) return
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error(tt('фото не завантажилось')))
      img.src = src
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const cv = document.createElement('canvas')
    cv.width = cv.height = 128
    cv.getContext('2d')?.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 128, 128)
    const data = cv.toDataURL('image/jpeg', 0.85)
    if (app.profile.photo === src) setProfile({ photo: data })
  } catch {
    /* лишається посилання: працює, поки є мережа */
  }
}

/** Вихід із профілю: ключ забуваємо, локальна база профілю лишається на пристрої, відкривається гостьова */
export function signOut() {
  writeConfig(null)
  activate(null)
  location.reload()
}

/** Видаляє профіль і всі його дані на сервері; нотатки на цьому пристрої лишаються. Після цього виходить із профілю */
export async function deleteAccount(): Promise<string | null> {
  const cfg = readConfig()
  if (!cfg?.token) return tt('Спершу увійдіть у профіль')
  try {
    await api(cfg.url, '/profile/delete', { token: cfg.token, body: { confirm: true } })
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
  signOut()
  return null
}

/** Оновлює відомості про акаунт (пошта, права адміністратора) з сервера */
export async function refreshAccount(): Promise<void> {
  const cfg = readConfig()
  if (!cfg || !account.id) return
  try {
    const me = await api<{ user: LoginResult['user'] | null; admin: boolean }>(cfg.url, '/me', { token: cfg.token, method: 'GET' })
    if (me.user) {
      const info: ProfileInfo = { id: me.user.id, email: me.user.email, gname: me.user.gname, gphoto: me.user.gphoto, admin: me.user.admin }
      updateInfo(info.id, info)
      Object.assign(account, info)
    }
  } catch {
    /* офлайн: лишається збережене */
  }
}

let prefsSyncing = false
let prefsLast = 0

/** Надсилає змінені налаштування профілю й застосовує чужі (раз на 20 с або одразу, якщо є зміни) */
async function syncPrefsRemote(cfg: Config, force = false): Promise<void> {
  if (!account.id || prefsSyncing) return
  const pending = pendingPrefs()
  if (!force && !Object.keys(pending).length && Date.now() - prefsLast < 20_000) return
  prefsSyncing = true
  try {
    const startedAt = Date.now()
    const res = await api<{ prefs: Record<string, Pref>; now: number }>(cfg.url, '/profile/sync', { token: cfg.token, body: { prefs: pending } })
    applyRemotePrefs(res.prefs)
    markPrefsPushed(startedAt)
    prefsLast = Date.now()
  } catch {
    /* повторимо наступного разу */
  } finally {
    prefsSyncing = false
  }
}

/** Веб: обмінює токен Google на профіль і ключ цього пристрою; відкриває базу профілю */
export async function signInWithGoogle(idToken: string, url = DEFAULT_URL): Promise<string> {
  const res = await api<LoginResult & { email: string }>(url, '/auth/google', { body: { idToken, name: deviceName() } })
  await adoptLogin(url, res)
  return res.email
}

// ---------- Адміністратор ----------

export interface AdminState {
  open: boolean
  admins: string[]
  allowed: { email: string; added: number; added_by: string }[]
  users: { id: string; email: string; name: string; admin: boolean; bootstrap: boolean; created: number; lastLogin: number; notes: number }[]
}

async function adminCall<T>(path: string, body?: unknown): Promise<T> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Спершу увійдіть у профіль'))
  return api<T>(cfg.url, path, { token: cfg.token, ...(body === undefined ? { method: 'GET' as const } : { body }) })
}
/** Запит до сервера профілю від імені цього пристрою (для модулів: наприклад, імпорт календаря) */
export async function serverCall<T>(path: string, body?: unknown): Promise<T> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Для імпорту календаря увійдіть у профіль (Налаштування → Профіль)'))
  return api<T>(cfg.url, path, { token: cfg.token, body })
}

export const adminState = () => adminCall<AdminState>('/admin/state')
export const adminAllow = (email: string) => adminCall<AdminState>('/admin/allow', { email })
export const adminUnallow = (email: string) => adminCall<AdminState>('/admin/unallow', { email })
export const adminOpen = (open: boolean) => adminCall<AdminState>('/admin/open', { open })
export const adminRole = (id: string, admin: boolean) => adminCall<AdminState>('/admin/role', { id, admin })

/** Windows: починає вхід через браузер. Повертає коди та посилання, яке треба відкрити в браузері */
export async function startBrowserLogin(url = DEFAULT_URL): Promise<{ deviceCode: string; userCode: string; expires: number; link: string }> {
  const res = await api<{ deviceCode: string; userCode: string; expires: number }>(url, '/auth/device/start', { body: { name: deviceName() } })
  const server = url === DEFAULT_URL ? '' : `&s=${encodeURIComponent(url)}`
  return { ...res, link: `${WEB_URL}#link=${res.userCode}${server}` }
}

/** Чекає, поки вхід підтвердять у браузері; потім вмикає синхронізацію. Повертає false, якщо скасовано або вийшов час */
export async function waitBrowserLogin(deviceCode: string, expires: number, url = DEFAULT_URL, signal?: AbortSignal): Promise<boolean> {
  while (Date.now() < expires && !signal?.aborted) {
    await new Promise((r) => setTimeout(r, 2000))
    if (signal?.aborted) return false
    try {
      const res = await api<{ status: 'pending' | 'approved'; token?: string }>(url, '/auth/device/poll', { body: { deviceCode } })
      if (res.status === 'approved' && res.token) {
        // Профіль, під яким підтвердили вхід у браузері
        const me = await api<{ user: LoginResult['user'] | null; prefs: Record<string, Pref> }>(url, '/me', { token: res.token, method: 'GET' })
        if (me.user) await adoptLogin(url, { token: res.token, user: me.user, prefs: me.prefs })
        else {
          configureSync(url, res.token)
          await syncNow({ verify: true })
        }
        return true
      }
    } catch (e) {
      // 410: запит прострочений або вже використаний. Мережеві збої просто повторюємо
      if ((e as { status?: number }).status === 410) return false
      if (!/зв'язку|вчасно/i.test(friendly(e))) throw e
    }
  }
  return false
}

/** Веб: підтверджує вхід Windows-застосунку (за коротким кодом із посилання) від імені користувача Google */
export async function approveBrowserLogin(userCode: string, idToken: string, url = DEFAULT_URL): Promise<void> {
  await api(url, '/auth/device/approve', { body: { userCode, idToken } })
}

/** Код із посилання входу (#link=КОД), якщо сторінку відкрито з Windows-застосунку */
export function readLinkRequest(): { code: string; url: string } | null {
  if (typeof location === 'undefined' || !location.hash.includes('link=')) return null
  const params = new URLSearchParams(location.hash.slice(1))
  const code = params.get('link')
  if (!code) return null
  return { code, url: params.get('s') ?? DEFAULT_URL }
}

export function clearLinkRequest() {
  history.replaceState(null, '', location.pathname + location.search)
}

// ---------- Картинки ----------

let filesDirty = true

/** З'явився новий файл: його треба надіслати на сервер */
export function markFilesDirty() {
  filesDirty = true
  schedule()
}

/** Надсилає на сервер картинки, яких там ще немає. Помилка мережі не страшна: спробуємо наступного разу */
async function pushFiles(cfg: Config) {
  if (!filesDirty) return
  const files = (await db.getAll<StoredFile>('files')).filter((f) => !f.synced)
  const k = e2e.status === 'on' ? cryptoKey() : null
  for (const f of files) {
    try {
      const bytes = new Uint8Array(await f.blob.arrayBuffer())
      // З шифруванням файл (разом із типом) шифрується на пристрої; сервер бачить лише шифртекст
      const body = k ? { id: f.id, mime: ENC_MIME, data: await encryptFile(k, f.id, f.type, bytes) } : { id: f.id, mime: f.type, data: toB64(bytes) }
      await api(cfg.url, '/files/put', { token: cfg.token, body })
    } catch (e) {
      const status = (e as { status?: number }).status
      // Сервер назавжди відмовив (завеликий чи не картинка): більше не пробуємо
      if (status !== 413 && status !== 415 && status !== 400) return
      // Старіший сервер ще не приймає звук: запис лишається в черзі до його оновлення
      if (status === 415 && f.type.startsWith('audio/')) continue
    }
    await db.putMany('files', [{ ...f, synced: true }])
  }
  filesDirty = false
}

/** Завантажує картинку із сервера (якщо її ще немає на цьому пристрої) */
export async function fetchRemoteFile(id: string): Promise<{ blob: Blob; mime: string } | null> {
  const cfg = readConfig()
  if (!cfg?.url || !cfg.token) return null
  try {
    const res = await api<{ mime: string; data: string }>(cfg.url, '/files/get', { token: cfg.token, body: { id } })
    if (res.mime === ENC_MIME) {
      const k = cryptoKey()
      if (!k) return null
      const f = await decryptFile(k, id, res.data)
      return { blob: new Blob([f.bytes as BlobPart], { type: f.mime }), mime: f.mime }
    }
    return { blob: new Blob([fromB64(res.data) as BlobPart], { type: res.mime }), mime: res.mime }
  } catch {
    return null
  }
}

// ---------- Посилання для читання ----------

export interface ShareInfo {
  token: string
  expires: number | null
  /** Коли зроблено знімок */
  at: number
}

/** Зашифрований профіль: посилання відкрите, тож картинки й записи нотатки надсилаються для нього у відкритому вигляді */
async function uploadShareFiles(cfg: Config, token: string, text: string) {
  const ids = [...new Set([...text.matchAll(/\(mn:([A-Za-z0-9_-]{6,64})\)/g)].map((m) => m[1]))].slice(0, 20)
  for (const id of ids) {
    const blob = (await db.getOne<StoredFile>('files', id))?.blob ?? (await fetchRemoteFile(id))?.blob
    if (!blob) continue
    await api(cfg.url, '/share/file', { token: cfg.token, body: { token, id, mime: blob.type, data: toB64(new Uint8Array(await blob.arrayBuffer())) } })
  }
}

/** Створює (чи оновлює) посилання для читання зі знімком нотатки; ttlDays: null без обмеження */
export async function createShare(noteId: string, title: string, text: string, ttlDays: number | null): Promise<ShareInfo> {
  const cfg = requireCfg()
  const res = await api<{ token: string; expires: number | null; needFiles?: boolean }>(cfg.url, '/share/create', { token: cfg.token, body: { noteId, title, text, ttlDays } })
  if (res.needFiles) await uploadShareFiles(cfg, res.token, text)
  return { token: res.token, expires: res.expires, at: Date.now() }
}

export async function revokeShare(noteId: string): Promise<void> {
  const cfg = requireCfg()
  await api(cfg.url, '/share/revoke', { token: cfg.token, body: { noteId } })
}

/** Повне посилання на знімок: відкривається в браузері без входу */
export function shareLink(token: string): string {
  const cfg = readConfig()
  const base =
    typeof location !== 'undefined' && location.protocol.startsWith('http') && !/tauri\.localhost$/.test(location.hostname) ? location.origin + location.pathname : WEB_URL
  const server = cfg && cfg.url !== DEFAULT_URL ? `&s=${encodeURIComponent(cfg.url)}` : ''
  return `${base}#share=${token}${server}`
}

/** Читання за посиланням: без ключа, лише за кодом */
export async function fetchShare(token: string, url = DEFAULT_URL) {
  return api<{ title: string; text: string; created: number; expires: number | null; images: Record<string, { mime: string; data: string }> }>(url, '/share/get', { body: { token } })
}

/** Код із адреси (#share=КОД), якщо сторінку відкрито як посилання на нотатку */
export function readShareRequest(): { token: string; url: string } | null {
  if (typeof location === 'undefined' || !location.hash.includes('share=')) return null
  const params = new URLSearchParams(location.hash.slice(1))
  const token = params.get('share')
  return token ? { token, url: params.get('s') ?? DEFAULT_URL } : null
}

// ---------- Історія версій ----------

export interface VersionInfo {
  id: number
  saved: number
  title: string
  len: number
  preview: string
}

function requireCfg(): Config {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Історія версій доступна після підключення синхронізації'))
  return cfg
}

export async function listVersions(noteId: string): Promise<VersionInfo[]> {
  const cfg = requireCfg()
  return (await api<{ versions: VersionInfo[] }>(cfg.url, '/versions', { token: cfg.token, body: { id: noteId } })).versions
}

export async function getVersion(noteId: string, id: number): Promise<{ saved: number; title: string; text: string }> {
  const cfg = requireCfg()
  return api(cfg.url, '/versions/get', { token: cfg.token, body: { id, noteId } })
}

/** Зберігає поточний вміст як версію (щоб відновлення можна було скасувати) */
export async function saveVersion(noteId: string, title: string, text: string): Promise<void> {
  const cfg = requireCfg()
  await api(cfg.url, '/versions/save', { token: cfg.token, body: { noteId, title, text } })
}

export interface DeviceInfo {
  id: string
  name: string
  created: number
  last_seen: number
}

export async function listDevices(): Promise<{ devices: DeviceInfo[]; current: string | null }> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Синхронізацію не підключено'))
  return api(cfg.url, '/devices', { token: cfg.token, method: 'GET' })
}

export async function revokeDevice(id: string): Promise<void> {
  const cfg = readConfig()
  if (!cfg) throw new Error(tt('Синхронізацію не підключено'))
  await api(cfg.url, '/devices/revoke', { token: cfg.token, body: { id } })
}

// ---------- Web Push (нагадування з закритим застосунком) ----------
const PUSH_KEY = 'mynote.push'

const b64uToBytes = (s: string): Uint8Array => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** Push доступний у браузері й PWA; у Windows-застосунку нагадування показує сама оболонка */
export function pushSupported(): boolean {
  return typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window) && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** iPhone дає push лише застосунку, доданому на екран «Початок» */
export function pushNeedsInstall(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
  return ios && !standalone
}

export function pushActive(): boolean {
  try {
    return localStorage.getItem(PUSH_KEY) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted'
  } catch {
    return false
  }
}

async function pushSubscription(create: boolean): Promise<PushSubscription | null> {
  const cfg = readConfig()
  if (!cfg?.token) return null
  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing || !create) return existing
  const { key } = await api<{ key: string | null }>(cfg.url, '/push/key', { method: 'GET' })
  if (!key) throw new Error(tt('Сервер не підтримує push: його ще не налаштовано'))
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) as BufferSource })
}

/** Вмикає push на цьому пристрої: дозвіл, підписка, реєстрація на сервері. Повертає причину невдачі або null */
export async function enablePush(): Promise<string | null> {
  const cfg = readConfig()
  if (!pushSupported()) return tt('Цей браузер не підтримує push')
  if (pushNeedsInstall()) return tt('На iPhone спершу додайте застосунок на екран «Початок» (Поділитися → На початковий екран) і відкрийте його звідти.')
  if (!cfg?.token) return tt('Спершу увійдіть у профіль')
  try {
    if ((await Notification.requestPermission()) !== 'granted') return tt('Дозвіл на сповіщення не надано')
    const sub = await pushSubscription(true)
    if (!sub) return tt('Спершу увійдіть у профіль')
    await api(cfg.url, '/push/subscribe', { token: cfg.token, body: sub.toJSON() })
    localStorage.setItem(PUSH_KEY, '1')
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

export async function disablePush(): Promise<void> {
  const cfg = readConfig()
  try {
    localStorage.removeItem(PUSH_KEY)
    const sub = await pushSubscription(false)
    if (sub) {
      if (cfg?.token) await api(cfg.url, '/push/unsubscribe', { token: cfg.token, body: { endpoint: sub.endpoint } }).catch(() => {})
      await sub.unsubscribe()
    }
  } catch {
    /* ігноруємо */
  }
}

let lastEventPush = ''

/** Передає серверу найближчі нагадування про події щоденника (час спрацювання в мс і текст), щоб push прийшов і з закритим застосунком */
export async function syncEventPushes(items: { k: string; at: number; t: string }[]): Promise<void> {
  const cfg = readConfig()
  if (!pushSupported() || !pushActive() || !cfg?.token) return
  // З шифруванням текст події сервер не бачить: у push іде загальний напис
  if (e2e.status === 'on') items = items.map((i) => ({ ...i, t: tt('Нагадування про подію щоденника') }))
  const sig = JSON.stringify(items)
  if (sig === lastEventPush) return
  try {
    await api(cfg.url, '/push/events', { token: cfg.token, body: { items } })
    lastEventPush = sig
  } catch {
    /* повторимо, коли щоденник зміниться або застосунок відкриють знову */
  }
}

/** При запуску: якщо push увімкнено, оновлює підписку на сервері (браузер міг її змінити) */
export async function refreshPush(): Promise<void> {
  const cfg = readConfig()
  if (!pushSupported() || !pushActive() || !cfg?.token) return
  try {
    const sub = await pushSubscription(false)
    if (sub) await api(cfg.url, '/push/subscribe', { token: cfg.token, body: sub.toJSON() })
  } catch {
    /* повторимо при наступному запуску */
  }
}