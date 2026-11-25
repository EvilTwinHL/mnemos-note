// Огляд тижня: що зроблено, що лишилось і які нотатки з'явились. Лише читає наявні дані.
import { app } from '../../core/store.svelte'
import type { Note } from '../../core/types'
import { diaryEntries, isoDay } from './daily'
import { dayMeta, eventsInRange } from './events'

export interface ReviewItem {
  text: string
  iso: string
  /** Сторінка, яку відкрити по натисканню */
  noteId: string
}

export interface WeekReview {
  done: ReviewItem[]
  open: ReviewItem[]
  notes: Note[]
}

const CHECK = /^\s*[-*+]\s\[( |x|X)\]\s+(\S.*)$/

/** Тиждень із понеділка from: справи з подій і пункти чеклістів зі сторінок днів, нові нотатки поза щоденником */
export function weekReview(from: Date): WeekReview {
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6)
  const first = isoDay(from)
  const last = isoDay(to)
  const done: ReviewItem[] = []
  const open: ReviewItem[] = []
  for (const [iso, list] of eventsInRange(from, to)) {
    for (const o of list) {
      if (o.ev.kind !== 'task') continue
      ;(o.ev.done ? done : open).push({ text: o.ev.title, iso, noteId: o.noteId })
    }
  }
  const pages = new Set<string>()
  for (const [iso, n] of diaryEntries()) {
    pages.add(n.id)
    if (iso < first || iso > last) continue
    for (const line of n.text.split('\n')) {
      const m = CHECK.exec(line)
      if (m) (m[1] === ' ' ? open : done).push({ text: m[2].trim(), iso, noteId: n.id })
    }
  }
  const start = from.getTime()
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1).getTime()
  const notes = app.notes
    .filter((n) => n.deletedAt === null && !pages.has(n.id) && !dayMeta(n).events.length && !n.meta?.diary && n.created >= start && n.created < end)
    .sort((a, b) => b.created - a.created)
  const byDay = (a: ReviewItem, b: ReviewItem) => a.iso.localeCompare(b.iso)
  return { done: done.sort(byDay), open: open.sort(byDay), notes }
}
