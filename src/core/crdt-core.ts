// Спільна частина для застосунку й сервера: текст нотатки як CRDT (Yjs).
// Завдяки цьому одночасні правки однієї нотатки на різних пристроях зливаються, а не затирають одна одну.
// У Y.Text лежить той самий Markdown, що й у полі text, тож усе інше (пошук, списки, експорт) працює як і раніше.
import * as Y from 'yjs'

const TEXT = 't'
/**
 * «Автор» початкового тексту залежить від самого тексту: однакові нотатки на різних пристроях дають
 * однакову основу, а різні тексти не плутаються між собою (інакше злиття тихо відкинуло б один із них).
 */
function seedClient(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 2) + 1
}

export function toB64(u8: Uint8Array): string {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromB64(b64: string): Uint8Array {
  const s = atob(b64)
  const u8 = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i)
  return u8
}

/** Документ із початкового тексту; однаковий текст дає однаковий документ на будь-якому пристрої */
export function seedDoc(text: string): Y.Doc {
  const doc = new Y.Doc()
  if (text) {
    doc.clientID = seedClient(text)
    doc.getText(TEXT).insert(0, text)
    doc.clientID = Math.floor(Math.random() * 2 ** 31) + 2
  }
  return doc
}

/** Документ зі збереженого стану; без стану він створюється з тексту */
export function docFrom(state: string | undefined, text: string): Y.Doc {
  if (!state) return seedDoc(text)
  const doc = new Y.Doc()
  try {
    Y.applyUpdate(doc, fromB64(state))
  } catch {
    return seedDoc(text)
  }
  doc.clientID = Math.floor(Math.random() * 2 ** 31) + 2
  return doc
}

export const textOf = (doc: Y.Doc): string => doc.getText(TEXT).toString()

/** Вносить у документ зміну тексту: міняється лише те, що справді відрізняється */
export function applyText(doc: Y.Doc, next: string): boolean {
  const t = doc.getText(TEXT)
  const prev = t.toString()
  if (prev === next) return false
  let start = 0
  const max = Math.min(prev.length, next.length)
  while (start < max && prev.charCodeAt(start) === next.charCodeAt(start)) start++
  let endPrev = prev.length
  let endNext = next.length
  while (endPrev > start && endNext > start && prev.charCodeAt(endPrev - 1) === next.charCodeAt(endNext - 1)) {
    endPrev--
    endNext--
  }
  // Не розрізаємо сурогатну пару (емодзі)
  if (start > 0 && isHigh(prev.charCodeAt(start - 1))) start--
  if (endPrev < prev.length && isLow(prev.charCodeAt(endPrev))) {
    endPrev++
    endNext++
  }
  doc.transact(() => {
    if (endPrev > start) t.delete(start, endPrev - start)
    if (endNext > start) t.insert(start, next.slice(start, endNext))
  })
  return true
}

const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff
const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff

export const stateOf = (doc: Y.Doc): string => toB64(Y.encodeStateAsUpdate(doc))

/** Зливає два збережені стани в один; повертає і текст результату */
export function mergeStates(a: string, b: string): { state: string; text: string } {
  const doc = new Y.Doc()
  Y.applyUpdate(doc, fromB64(a))
  Y.applyUpdate(doc, fromB64(b))
  const out = { state: stateOf(doc), text: textOf(doc) }
  doc.destroy()
  return out
}
