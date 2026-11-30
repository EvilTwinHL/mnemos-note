// Дані для оглядових інструментів: граф зв'язків і щоденник (дні з нотатками й нагадуваннями). Усе рахується з уже наявних нотаток.
import { remindOf } from './reminders'
import { wikiTargets } from './search'
import { app, descendantIds } from './store.svelte'
import { TEMPLATES_ID, type Note } from './types'
import { isJointId } from './joint'

import { tt } from './i18n'
const live = (): Note[] => {
  const tpl = new Set(app.collections.some((c) => c.id === TEMPLATES_ID) ? descendantIds(TEMPLATES_ID) : [])
  return app.notes.filter((n) => n.deletedAt === null && !isJointId(n.id) && !tpl.has(n.collectionId))
}

// ---------- Граф зв'язків ----------

export interface GNode {
  id: string
  title: string
  x: number
  y: number
  links: number
}
export interface GEdge {
  from: string
  to: string
}

/** Нотатки й посилання [[Назва]] між ними; розкладка простою силовою моделлю */
export function linkGraph(includeIsolated: boolean, size = 640): { nodes: GNode[]; edges: GEdge[] } {
  const notes = live()
  const byTitle = new Map<string, Note>()
  for (const n of notes) {
    const t = n.title.trim().toLowerCase()
    if (t && !byTitle.has(t)) byTitle.set(t, n)
  }
  const edges: GEdge[] = []
  const seen = new Set<string>()
  for (const n of notes) {
    for (const t of wikiTargets(n.text)) {
      const target = byTitle.get(t)
      if (!target || target.id === n.id) continue
      const key = `${n.id}>${target.id}`
      if (!seen.has(key)) {
        seen.add(key)
        edges.push({ from: n.id, to: target.id })
      }
    }
  }
  const degree = new Map<string, number>()
  for (const e of edges) {
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1)
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1)
  }
  let chosen = notes.filter((n) => includeIsolated || degree.has(n.id))
  // Для читабельності: найзв'язніші нотатки
  chosen = chosen.sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)).slice(0, 120)
  const ids = new Set(chosen.map((n) => n.id))
  const nodes: GNode[] = chosen.map((n, i) => {
    const a = (i / Math.max(1, chosen.length)) * Math.PI * 2
    return { id: n.id, title: n.title.trim() || tt('Без назви'), x: size / 2 + Math.cos(a) * size * 0.3, y: size / 2 + Math.sin(a) * size * 0.3, links: degree.get(n.id) ?? 0 }
  })
  const es = edges.filter((e) => ids.has(e.from) && ids.has(e.to))
  const index = new Map(nodes.map((n) => [n.id, n]))
  // Відштовхування всіх від усіх, притягування зв'язаних, легка тяга до центру
  for (let step = 0; step < 220; step++) {
    const f = new Map(nodes.map((n) => [n.id, { x: 0, y: 0 }]))
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        let dx = a.x - b.x
        let dy = a.y - b.y
        const d2 = Math.max(dx * dx + dy * dy, 25)
        const force = 5200 / d2
        const d = Math.sqrt(d2)
        dx /= d
        dy /= d
        f.get(a.id)!.x += dx * force
        f.get(a.id)!.y += dy * force
        f.get(b.id)!.x -= dx * force
        f.get(b.id)!.y -= dy * force
      }
    }
    for (const e of es) {
      const a = index.get(e.from)!
      const b = index.get(e.to)!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.max(Math.sqrt(dx * dx + dy * dy), 1)
      const force = (d - 90) * 0.04
      f.get(a.id)!.x += (dx / d) * force
      f.get(a.id)!.y += (dy / d) * force
      f.get(b.id)!.x -= (dx / d) * force
      f.get(b.id)!.y -= (dy / d) * force
    }
    const cool = 1 - step / 260
    for (const n of nodes) {
      const v = f.get(n.id)!
      v.x += (size / 2 - n.x) * 0.012
      v.y += (size / 2 - n.y) * 0.012
      n.x = Math.min(size - 20, Math.max(20, n.x + Math.max(-12, Math.min(12, v.x)) * cool))
      n.y = Math.min(size - 20, Math.max(20, n.y + Math.max(-12, Math.min(12, v.y)) * cool))
    }
  }
  return { nodes, edges: es }
}

// ---------- Календар ----------

export interface DayInfo {
  /** Нотатки, створені цього дня */
  created: Note[]
  /** Змінені цього дня (крім створених) */
  updated: Note[]
  /** Нагадування на цей день */
  reminders: Note[]
}

const key = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export const dayKey = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

/** Що відбувалось у нотатках по днях */
export function notesByDay(): Map<string, DayInfo> {
  const map = new Map<string, DayInfo>()
  const day = (k: string) => {
    let v = map.get(k)
    if (!v) map.set(k, (v = { created: [], updated: [], reminders: [] }))
    return v
  }
  for (const n of live()) {
    const c = key(n.created)
    day(c).created.push(n)
    const u = key(n.updated)
    if (u !== c) day(u).updated.push(n)
    const r = remindOf(n)
    if (r) day(key(r.at)).reminders.push(n)
  }
  return map
}
