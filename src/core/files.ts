// Картинки в нотатках. У тексті вони лежать як ![опис](mn:ІДЕНТИФІКАТОР), а сам файл: на пристрої (IndexedDB)
// і на сервері синхронізації. Перед збереженням картинка стискається, щоб не забивати місце й швидко синхронізуватись.
import { ed } from './editing.svelte'
import { app, notify, newId, updateNote } from './store.svelte'
import * as db from './storage'
import type { StoredFile } from './storage'
import { fetchRemoteFile, markFilesDirty } from './sync.svelte'

import { tt } from './i18n'
const MAX_SIDE = 1600
const MAX_BYTES = 1_000_000

const urls = new Map<string, string>()

const isRaster = (type: string) => /^image\/(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(type)

/** Зменшує картинку й перекодовує у WebP (або JPEG), поки вона не стане меншою за ~1 МБ */
async function compress(blob: Blob): Promise<Blob> {
  // GIF з анімацією не чіпаємо, якщо він малий
  if (blob.type === 'image/gif' && blob.size <= MAX_BYTES) return blob
  const bmp = await createImageBitmap(blob)
  let side = MAX_SIDE
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) break
    ctx.drawImage(bmp, 0, 0, w, h)
    const quality = attempt < 2 ? 0.84 : 0.7
    const out =
      (await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', quality))) ??
      (await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality)))
    if (out && out.size <= MAX_BYTES) {
      bmp.close()
      return out
    }
    side = Math.round(side * 0.75)
  }
  bmp.close()
  throw new Error(tt('Картинка завелика навіть після стиснення'))
}

/** Зберігає картинку й повертає її ідентифікатор */
export async function saveImage(file: Blob, name = ''): Promise<string> {
  if (!isRaster(file.type)) throw new Error(tt('Підтримуються картинки PNG, JPEG, WebP, GIF'))
  const blob = await compress(file)
  const id = newId()
  const rec: StoredFile = { id, name, type: blob.type, size: blob.size, noteId: null, created: Date.now(), blob }
  await db.putMany('files', [rec])
  urls.set(id, URL.createObjectURL(blob))
  markFilesDirty()
  return id
}

const types = new Map<string, string>()

/** Зберігає аудіозапис і вставляє його в нотатку, для якої записували */
export async function insertAudio(noteId: string, blob: Blob, alt: string) {
  const note = app.notes.find((n) => n.id === noteId)
  if (!note) throw new Error(tt('Нотатку не знайдено'))
  const id = newId()
  const rec: StoredFile = { id, name: '', type: blob.type, size: blob.size, noteId, created: Date.now(), blob }
  await db.putMany('files', [rec])
  urls.set(id, URL.createObjectURL(blob))
  types.set(id, blob.type)
  markFilesDirty()
  const e = ed.editor
  if (e && app.selectedId === noteId && e.isEditable) e.chain().focus().setImage({ src: `mn:${id}`, alt }).run()
  // Нотатку встигли закрити: дописуємо в кінець тексту
  else updateNote(noteId, { text: `${note.text.replace(/\s+$/, '')}\n\n![${alt}](mn:${id})\n` })
}

/** Адреса й тип файлу з нотатки: за типом видно, картинка це чи звук */
export async function fileSource(src: string): Promise<{ url: string; type: string } | null> {
  const url = await imageUrl(src)
  return url ? { url, type: types.get(src.slice(3)) ?? '' } : null
}

/** Адреса картинки для показу: із цього пристрою, а якщо її тут немає, то з сервера */
export async function imageUrl(src: string): Promise<string | null> {
  if (!src.startsWith('mn:')) return src
  const id = src.slice(3)
  const cached = urls.get(id)
  if (cached) return cached
  const local = await db.getOne<StoredFile>('files', id)
  let blob: Blob | undefined = local?.blob
  if (local) types.set(id, local.type)
  if (!blob) {
    const remote = await fetchRemoteFile(id)
    if (!remote) return null
    blob = remote.blob
    types.set(id, remote.mime)
    // Зберігаємо локально: наступного разу вона відкриється й без мережі
    await db.putMany('files', [{ id, name: '', type: remote.mime, size: blob.size, noteId: null, created: Date.now(), blob, synced: true } satisfies StoredFile])
  }
  const url = URL.createObjectURL(blob)
  urls.set(id, url)
  return url
}

/** Файл картинки для експорту: з цього пристрою або із сервера */
export async function imageBlob(id: string): Promise<{ blob: Blob; ext: string } | null> {
  let blob: Blob | undefined = (await db.getOne<StoredFile>('files', id))?.blob
  if (!blob) blob = (await fetchRemoteFile(id))?.blob
  if (!blob) return null
  const ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }[blob.type] ?? 'img'
  return { blob, ext }
}

/** Вставляє картинки в позицію курсора */
export async function insertImages(files: Iterable<File>) {
  const e = ed.editor
  if (!e) return
  let n = 0
  for (const f of files) {
    if (!isRaster(f.type)) continue
    try {
      const id = await saveImage(f, f.name)
      e.chain().focus().setImage({ src: `mn:${id}`, alt: f.name.replace(/\.[^.]+$/, '') }).run()
      n++
    } catch (err) {
      notify(err instanceof Error ? err.message : tt('Не вдалося додати картинку'))
    }
  }
  if (n > 1) notify(tt('Додано картинок: {n}', { n }))
}

/** Відкриває вибір файлів (на телефоні там же камера й фотобібліотека) */
export function pickImages() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.multiple = true
  input.onchange = () => {
    if (input.files?.length) void insertImages(Array.from(input.files))
  }
  input.click()
}
