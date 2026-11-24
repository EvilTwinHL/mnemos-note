// CRDT-шар нотаток на пристрої: для кожної відкритої нотатки живе документ Yjs,
// а в самій нотатці зберігається його стан (поле ystate) для синхронізації.
import * as Y from 'yjs'
import { applyText, docFrom, fromB64, stateOf, textOf } from './crdt-core'
import type { Note } from './types'

const docs = new Map<string, Y.Doc>()

/** Документ нотатки. Якщо текст у нотатці змінили поза ним, ця зміна вноситься як звичайна правка */
export function docOf(note: Note): Y.Doc {
  let doc = docs.get(note.id)
  if (!doc) {
    doc = docFrom(note.ystate, note.text)
    docs.set(note.id, doc)
  }
  applyText(doc, note.text)
  return doc
}

/** Записує актуальний стан документа в нотатку (перед збереженням і надсиланням) */
export function seal(note: Note): void {
  note.ystate = stateOf(docOf(note))
}

/**
 * Додає до нотатки зміни з сервера. Повертає об'єднаний текст;
 * власні несинхронізовані правки лишаються в ньому.
 */
export function absorb(note: Note, remoteState: string): string {
  const doc = docOf(note)
  try {
    Y.applyUpdate(doc, fromB64(remoteState))
  } catch {
    return note.text
  }
  const text = textOf(doc)
  note.text = text
  note.ystate = stateOf(doc)
  return text
}

/** Нотатку замінили цілком (старий клієнт без CRDT, видалення): стара історія правок більше не потрібна */
export function forget(id: string): void {
  docs.get(id)?.destroy()
  docs.delete(id)
}
