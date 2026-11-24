// Реєстр профілів на цьому пристрої. Кожен профіль (акаунт Google) має власну локальну базу нотаток:
// дані профілю лишаються на пристрої й підтягуються, коли ви входите в цей профіль. Без входу діє гостьова база.
// Перемикання між профілями перезавантажує застосунок, щоб він відкрив потрібну базу.
//
// Перший профіль, який входить на пристрої, забирає наявну базу «mynote» (щоб не втратити нотатки, створені до входу).
// Наступні профілі отримують власні бази, а гостьова база після цього окрема й порожня.

const KEY = 'mynote.profiles'

export interface ProfileInfo {
  id: string
  email: string
  gname: string
  gphoto: string
  admin: boolean
}

interface Registry {
  active: string | null
  /** Перший профіль уже забрав стару базу «mynote» */
  adopted: boolean
  dbs: Record<string, string>
  info: Record<string, ProfileInfo>
}

function read(): Registry {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Registry | null
    if (v && typeof v === 'object') return { active: v.active ?? null, adopted: !!v.adopted, dbs: v.dbs ?? {}, info: v.info ?? {} }
  } catch {
    /* сховище може бути недоступним */
  }
  return { active: null, adopted: false, dbs: {}, info: {} }
}

function write(r: Registry) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r))
  } catch {
    /* ігноруємо */
  }
}

export const activeProfileId = (): string | null => read().active

/** Назва локальної бази активного профілю (або гостьової) */
export function activeDbName(): string {
  const r = read()
  if (r.active && r.dbs[r.active]) return r.dbs[r.active]
  return r.adopted ? 'mynote-guest' : 'mynote'
}

/** Ключ збереженого підключення до сервера: окремий для кожного профілю, старий для гостя */
export const syncKeyFor = (id: string | null): string => (id ? `mynote.sync.${id}` : 'mynote.sync')
export const prefsKeyFor = (id: string | null): string => `mynote.prefs.${id ?? 'guest'}`

export const profileInfo = (id: string | null): ProfileInfo | undefined => (id ? read().info[id] : undefined)

/** Робить профіль активним (id = null: гість). Нового профіля прив'язує до бази. Не перезавантажує сторінку */
export function activate(id: string | null, info?: ProfileInfo): void {
  const r = read()
  if (id) {
    if (!r.dbs[id]) {
      if (!r.adopted) {
        r.dbs[id] = 'mynote'
        r.adopted = true
      } else r.dbs[id] = `mynote-p-${id.replace(/[^A-Za-z0-9_-]/g, '')}`
    }
    if (info) r.info[id] = info
  }
  r.active = id
  write(r)
}

/** Оновлює збережені відомості про профіль (пошта, ознака адміністратора) */
export function updateInfo(id: string, info: ProfileInfo): void {
  const r = read()
  if (r.info[id]) {
    r.info[id] = info
    write(r)
  }
}