// Позначки в тексті нотатки від модулів (без залежності від редактора, щоб не тягнути його в головний пакет)
import { registry, type Marker } from './modules.svelte'
import { app } from './store.svelte'

/** Позначки для нотатки від усіх модулів (читає реактивні дані, тож годиться для $effect) */
export function markersFor(noteId: string): Marker[] {
  const note = app.notes.find((n) => n.id === noteId)
  if (!note) return []
  const out: Marker[] = []
  for (const h of registry.highlighters) {
    try {
      out.push(...h.markers(note).map((m) => ({ ...m, hid: h.id })))
    } catch (e) {
      console.error(e)
    }
  }
  return out
}
