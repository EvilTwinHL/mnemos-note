// Тексти прикріплених файлів у пам'яті. Читаються лише тоді, коли пошук до них дійшов; файл, якого ще немає
// на пристрої, один раз забирається із сервера. Коли щось прочиталося, version росте й список оновлюється.
import { attachmentRefs, fileText } from './doctext'
import { imageBlob } from './files'
import { isCipher } from './lock-crypto'
import type { Note } from './types'

export interface AttachedText {
  name: string
  text: string
  low: string
}

const state = $state({ version: 0 })
const texts = new Map<string, { text: string; low: string }>()
const queue = new Map<string, string>()
/** Коли не вдалося забрати файл (немає мережі): пробуємо знову не раніше ніж за хвилину */
const failed = new Map<string, number>()
let running = false

/** pdf.js важкий (близько 2 МБ), тому підвантажується лише коли пошук дійшов до PDF */
async function loadPdf() {
  const [lib, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  lib.GlobalWorkerOptions.workerSrc = worker.default
  return lib
}

async function run() {
  running = true
  let read = 0
  for (const [id, name] of queue) {
    try {
      const found = await imageBlob(id)
      if (found) {
        const text = await fileText(name, await found.blob.arrayBuffer(), loadPdf)
        texts.set(id, { text, low: text.toLowerCase() })
        read++
      } else failed.set(id, Date.now())
    } catch {
      failed.set(id, Date.now())
    }
    queue.delete(id)
  }
  running = false
  if (read) state.version++
}

/** Тексти файлів нотатки, які вже прочитані; решту ставить у чергу */
export function attachedTexts(n: Note): AttachedText[] {
  void state.version
  if (isCipher(n.text) || !n.text.includes('![📎')) return []
  const out: AttachedText[] = []
  for (const { id, name } of attachmentRefs(n.text)) {
    const have = texts.get(id)
    if (have) out.push({ name, ...have })
    else if (!queue.has(id) && Date.now() - (failed.get(id) ?? 0) > 60_000) {
      queue.set(id, name)
      // Не з самого обчислення списку: там стан міняти не можна
      if (!running) {
        running = true
        setTimeout(run, 0)
      }
    }
  }
  return out
}
