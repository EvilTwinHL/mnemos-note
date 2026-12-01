// Злиття нотатки на сервері. Чиста функція без бази, тому її легко перевірити тестом.
import { mergeStates } from '../../src/core/crdt-core'
import { mergeDay, sameDay, type DayData } from '../../src/core/daymerge'
import { pickTwin } from '../../src/core/daypage'
import { jointOf, mergeJoint, sameJoint } from '../../src/core/joint'

export interface Entity {
  id: string
  updated?: number
  created?: number
  text?: string
  title?: string
  ystate?: string
  [key: string]: unknown
}

export const stamp = (e: Entity): number => Number(e.updated ?? e.created ?? 0)

/**
 * Що записати в базу, коли прийшла нова версія нотатки.
 * Повертає null, якщо змінювати нічого не треба.
 *
 * Якщо в обох версій є стан CRDT, тексти зливаються (правки з обох боків зберігаються), а решта полів
 * береться з новішої. Якщо хоч в одній немає (старий застосунок), діє «остання зміна перемагає».
 */
export function mergeNote(stored: Entity, incoming: Entity): Entity | null {
  return withJoint(stored, incoming, withDiary(stored, incoming, mergeBase(stored, incoming)))
}

/** Записи спільного простору зливаються по одному, хоч яка версія новіша */
function withJoint(stored: Entity, incoming: Entity, result: Entity | null): Entity | null {
  const mine = jointOf(stored.meta)
  const theirs = jointOf(incoming.meta)
  if (!mine || !theirs) return result
  const joint = mergeJoint(mine, theirs)
  if (!result && sameJoint(joint, mine)) return null
  const winner = result ?? stored
  return { ...winner, meta: { ...(winner.meta as object), joint }, updated: Math.max(stamp(winner), stamp(stored), stamp(incoming)) }
}

const diaryOf = (e: Entity) => (e.meta as { diary?: DayData } | undefined)?.diary

/** Події, звички та прикріплене на сторінці дня зливаються по одному, хоч яка версія новіша */
function withDiary(stored: Entity, incoming: Entity, result: Entity | null): Entity | null {
  const mine = diaryOf(stored)
  const theirs = diaryOf(incoming)
  if (!mine || !theirs) return result
  const newer = stamp(incoming) > stamp(stored)
  const diary = mergeDay(newer ? theirs : mine, newer ? mine : theirs)
  if (!result && sameDay(diary, mine)) return null
  const winner = result ?? stored
  return { ...winner, meta: { ...(winner.meta as object), diary }, updated: Math.max(stamp(winner), stamp(stored), stamp(incoming)) }
}

function mergeBase(stored: Entity, incoming: Entity): Entity | null {
  // Двійник сторінки дня: лишаємо справжню й записуємо її наново, щоб пристрій із двійником отримав її назад
  const twin = pickTwin(stored, incoming)
  if (twin) return { ...twin, updated: Math.max(stamp(stored), stamp(incoming)) + 1 }
  if (stored.ystate && incoming.ystate) {
    let merged: { state: string; text: string }
    try {
      merged = mergeStates(stored.ystate, incoming.ystate)
    } catch {
      return stamp(incoming) > stamp(stored) ? incoming : null
    }
    const newer = stamp(incoming) > stamp(stored)
    const base = newer ? incoming : stored
    if (!newer && merged.state === stored.ystate) return null
    return { ...base, text: merged.text, ystate: merged.state, updated: Math.max(stamp(stored), stamp(incoming)) }
  }
  return stamp(incoming) > stamp(stored) ? incoming : null
}

/** Час із майбутнього (неточний годинник) не пускаємо: інакше така нотатка вічно «найновіша» */
export function clampStamp<T extends Entity>(e: T, now: number): T {
  const FUTURE = 60_000
  if (typeof e.updated === 'number' && e.updated > now + FUTURE) return { ...e, updated: now }
  return e
}
