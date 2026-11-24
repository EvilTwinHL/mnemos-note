// Блокування нотаток паролем. Текст зберігається зашифрованим (див. lock-crypto.ts), тож без пароля його не прочитати
// ні на цьому пристрої, ні на сервері. Розблокована нотатка тримається відкритою лише в пам'яті, поки вікно живе.
// Назва, теги й тека лишаються видимими; картинки не шифруються.
import { decryptWith, deriveKey, encryptWith, isCipher, newSalt, saltOf } from './lock-crypto'
import { app, notify, updateNote } from './store.svelte'
import type { Note } from './types'

import { tt } from './i18n'
interface Session {
  key: CryptoKey
  salt: Uint8Array
  /** Відкритий текст, з яким працює редактор */
  plain: string
  /** Останній шифртекст, який ми записали в нотатку (за ним видно, що нотатку змінили з іншого пристрою) */
  cipher: string
  timer?: ReturnType<typeof setTimeout>
}

const sessions = $state<Record<string, Session>>({})

export const isLockedNote = (n: Note): boolean => isCipher(n.text)
export const isUnlocked = (id: string): boolean => !!sessions[id]
/** Відкритий текст розблокованої нотатки (інакше undefined) */
export const plainOf = (id: string): string | undefined => sessions[id]?.plain
/** Нотатка зашифрована й ще не розблокована */
export const needsPassword = (n: Note): boolean => isLockedNote(n) && !sessions[n.id]

async function writeCipher(id: string) {
  const s = sessions[id]
  if (!s) return
  clearTimeout(s.timer)
  const cipher = await encryptWith(s.key, s.salt, s.plain)
  s.cipher = cipher
  updateNote(id, { text: cipher })
}

/** Редактор змінив текст: розблокована нотатка шифрується (з невеликою затримкою), звичайна зберігається як є */
export function saveBody(id: string, md: string) {
  const s = sessions[id]
  if (!s) return updateNote(id, { text: md })
  s.plain = md
  clearTimeout(s.timer)
  s.timer = setTimeout(() => void writeCipher(id), 200)
}

/** Записує всі відкладені зміни розблокованих нотаток (перед згортанням і закриттям вікна) */
export async function flushLocks() {
  await Promise.all(Object.keys(sessions).filter((id) => sessions[id].timer).map((id) => writeCipher(id)))
}

/** Захищає нотатку паролем: поточний текст шифрується, відкритий залишається лише в пам'яті */
export async function lockNote(id: string, password: string) {
  const n = app.notes.find((x) => x.id === id)
  if (!n || isCipher(n.text)) return
  const salt = newSalt()
  const key = await deriveKey(password, salt)
  const plain = sessions[id]?.plain ?? n.text
  const cipher = await encryptWith(key, salt, plain)
  sessions[id] = { key, salt, plain, cipher }
  updateNote(id, { text: cipher })
  // Після блокування з пам'яті не прибираємо одразу: людина щойно ввела пароль і, ймовірно, ще працює з текстом
  notify(tt('Нотатку захищено паролем. Пароль не відновлюється'))
}

/** Розблокує пароль; повертає false, якщо він неправильний */
export async function unlockNote(id: string, password: string): Promise<boolean> {
  const n = app.notes.find((x) => x.id === id)
  if (!n || !isCipher(n.text)) return true
  const salt = saltOf(n.text)
  if (!salt) return false
  try {
    const key = await deriveKey(password, salt)
    const plain = await decryptWith(key, n.text)
    sessions[id] = { key, salt, plain, cipher: n.text }
    return true
  } catch {
    return false
  }
}

/** Закриває розблоковану нотатку: тепер знову потрібен пароль */
export async function relockNote(id: string) {
  await flushLocks()
  delete sessions[id]
}

/** Знімає захист: у нотатці знову відкритий текст (потрібна розблокована нотатка) */
export async function removeLock(id: string) {
  const s = sessions[id]
  if (!s) return
  clearTimeout(s.timer)
  updateNote(id, { text: s.plain })
  delete sessions[id]
  notify(tt('Пароль знято'))
}

/** Нотатку змінили з іншого пристрою: розшифровуємо нову версію, поки вона розблокована тут */
export async function refreshFromRemote(n: Note) {
  const s = sessions[n.id]
  if (!s || s.timer || n.text === s.cipher || !isCipher(n.text)) return
  try {
    s.plain = await decryptWith(s.key, n.text)
    s.cipher = n.text
  } catch {
    // Пароль на іншому пристрої змінили: тут знову треба ввести новий
    delete sessions[n.id]
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flushLocks())
  window.addEventListener('pagehide', () => void flushLocks())
}
