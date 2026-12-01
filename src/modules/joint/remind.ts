// Нагадування про події «Спільних» на пристроях власника. Показані пам'ятаються на пристрої,
// щоб не переписувати запис (його саме тоді може міняти друга людина).
import { showReminder } from '../../core/reminders'
import { app } from '../../core/store.svelte'
import { addDays, isoOf, occurrences, remindAt, type Occurrence } from './events'
import { ownDays } from './owner'

const KEY = 'mynote.joint.fired'
function fired(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

const keyOf = (o: Occurrence) => 'joint|' + o.ev.id + '|' + o.iso
const text = (o: Occurrence) => (o.ev.emoji ? o.ev.emoji + ' ' : '') + o.ev.text

function upcoming(from: Date, to: Date) {
  return [...occurrences(ownDays(), isoOf(from), isoOf(to)).values()].flat().filter((o) => !o.ev.done && remindAt(o) !== null)
}

export function jointPushItems(): { k: string; at: number; t: string }[] {
  if (!app.ready) return []
  const now = Date.now()
  return upcoming(new Date(), addDays(new Date(), 15))
    .map((o) => ({ k: keyOf(o), at: remindAt(o)!, t: text(o) + (o.ev.time ? ' · ' + o.ev.time : '') }))
    .filter((i) => i.at > now)
}

export function checkJointReminders() {
  if (!app.ready) return
  const now = Date.now()
  const done = fired()
  const due = upcoming(addDays(new Date(), -1), addDays(new Date(), 2)).filter((o) => {
    const at = remindAt(o)!
    return at <= now && now - at <= 12 * 3_600_000 && !done.includes(keyOf(o))
  })
  if (!due.length) return
  try {
    localStorage.setItem(KEY, JSON.stringify([...done, ...due.map(keyOf)].slice(-200)))
  } catch {
    /* сховище може бути недоступним */
  }
  for (const o of due) showReminder(text(o), o.ev.time ?? o.iso, () => (app.tool = 'joint'))
}
