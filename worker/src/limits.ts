// Ліміти на профіль за видами даних: нотатки, картинки, прикріплені файли, аудіо та кількість нотаток.
// Значення за замовчуванням задає налаштування сервера, а адміністратор може змінити їх у застосунку.
// 0 означає «без обмеження».

export const LIMIT_KEYS = ['notes', 'images', 'files', 'audio', 'count'] as const
export type LimitKey = (typeof LIMIT_KEYS)[number]
/** notes, images, files, audio: у мегабайтах; count: кількість нотаток */
export type Limits = Record<LimitKey, number>
export type Kind = 'notes' | 'images' | 'files' | 'audio'

export interface LimitEnv {
  QUOTA_MB?: string
  QUOTA_NOTES?: string
  LIMIT_NOTES_MB?: string
  LIMIT_IMAGES_MB?: string
  LIMIT_FILES_MB?: string
  LIMIT_AUDIO_MB?: string
}

const MB = 1_000_000
const amount = (v: unknown): number => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1_000_000) : 0
}

export function defaultLimits(env: LimitEnv): Limits {
  return { notes: amount(env.LIMIT_NOTES_MB), images: amount(env.LIMIT_IMAGES_MB), files: amount(env.LIMIT_FILES_MB), audio: amount(env.LIMIT_AUDIO_MB), count: amount(env.QUOTA_NOTES) }
}

/** Зміни адміністратора поверх значень сервера */
export function withOverrides(base: Limits, stored: string | null): Limits {
  if (!stored) return base
  try {
    const own = JSON.parse(stored) as Partial<Limits>
    const out = { ...base }
    for (const k of LIMIT_KEYS) if (typeof own[k] === 'number') out[k] = amount(own[k])
    return out
  } catch {
    return base
  }
}

export interface Used {
  /** Кількість нотаток */
  count: number
  /** Байти */
  notes: number
  images: number
  files: number
  audio: number
  /** Зашифровані файли: сервер не знає, картинка це, запис чи файл */
  encrypted: number
}

export const totalBytes = (u: Used) => u.notes + u.images + u.files + u.audio + u.encrypted

/** Чи вичерпано місце для цього виду. totalMb: загальний ліміт профілю (QUOTA_MB), якщо заданий */
export function full(kind: Kind | 'encrypted', used: Used, limits: Limits, totalMb = 0): boolean {
  if (totalMb > 0 && totalBytes(used) >= totalMb * MB) return true
  if (kind === 'notes') return (limits.count > 0 && used.count >= limits.count) || (limits.notes > 0 && used.notes >= limits.notes * MB)
  if (kind === 'encrypted') {
    // Обмежуємо разом, і лише коли обмежені всі три види
    if (!limits.images || !limits.files || !limits.audio) return false
    return used.images + used.files + used.audio + used.encrypted >= (limits.images + limits.files + limits.audio) * MB
  }
  return limits[kind] > 0 && used[kind] >= limits[kind] * MB
}

export function kindOfMime(mime: string): Kind | 'encrypted' {
  if (mime.startsWith('image/')) return 'images'
  if (mime.startsWith('audio/')) return 'audio'
  return mime === 'application/octet-stream' ? 'files' : 'encrypted'
}
