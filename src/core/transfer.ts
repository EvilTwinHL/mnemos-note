// Експорт та імпорт: окрема нотатка (.txt, .md, .docx), ZIP усіх нотаток і JSON-копія.
import { attachExt, attachName, isAttachAlt, isNotPicture } from './attach'
import { docxToMarkdown, noteToDocx, type DocxPicture } from './docx'
import { imageBlob } from './files'
import { mediaName } from './media-names'
import * as db from './storage'
import type { StoredFile } from './storage'
import { isLockedNote, plainOf } from './lock.svelte'
import { stripMarkdown } from './markdown'
import { saveFile } from './save'

export { stripMarkdown }
import { app, bulkPut, collectionPath, descendantIds, newId, rawTitle } from './store.svelte'
import { INBOX_ID, type Collection, type Note } from './types'
import { makeZip, type ZipFile } from './zip'

import { tt } from './i18n'
export type ExportFormat = 'md' | 'txt' | 'docx'
/** Ім'я файлу з нотатками всередині копії з медіа */
export const BACKUP_JSON = 'mnemos-backup.json'

// ---------- Допоміжне ----------

function safeName(s: string): string {
  const clean = s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
  return clean || tt('Без назви')
}

function stamp(): string {
  return new Date().toISOString().slice(0, 10)
}


const IMG_REF = /!\[([^\]]*)\]\(mn:([A-Za-z0-9_-]+)\)/g

/** Ідентифікатори картинок, які використовує текст */
const imageIds = (text: string): string[] => [...new Set([...text.matchAll(IMG_REF)].map((m) => m[2]))]

/** Картинки нотатки для Word: PNG і JPEG як є, інші (WebP, GIF) перетворюємо на JPEG, бо старі Word їх не читають */
async function docxPictures(text: string): Promise<Map<string, DocxPicture>> {
  const out = new Map<string, DocxPicture>()
  for (const id of imageIds(text)) {
    const img = await imageBlob(id)
    if (!img) continue
    try {
      const bitmap = await createImageBitmap(img.blob)
      let { blob } = img
      if (blob.type !== 'image/png' && blob.type !== 'image/jpeg') {
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const g = canvas.getContext('2d')!
        g.fillStyle = '#fff'
        g.fillRect(0, 0, canvas.width, canvas.height)
        g.drawImage(bitmap, 0, 0)
        blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/jpeg', 0.92))
      }
      out.set(id, { data: new Uint8Array(await blob.arrayBuffer()), ext: blob.type === 'image/png' ? 'png' : 'jpeg', width: bitmap.width, height: bitmap.height })
    } catch {
      /* пошкоджений файл: документ буде без цієї картинки */
    }
  }
  return out
}

/** Збирає картинки нотатки в files (assets/…) і переписує посилання в тексті; folderDepth: на скільки папок нотатка глибше кореня */
async function withAssets(text: string, files: ZipFile[], seen: Set<string>, folderDepth: number): Promise<string> {
  let out = text
  // Прикріплені файли зберігають своє розширення
  const exts = new Map([...text.matchAll(IMG_REF)].filter((m) => isAttachAlt(m[1])).map((m) => [m[2], attachExt(attachName(m[1]))]))
  for (const id of imageIds(text)) {
    const img = await imageBlob(id)
    if (!img) {
      out = out.split('(mn:' + id + ')').join('(missing)')
      continue
    }
    const path = `assets/${id}.${exts.get(id) ?? img.ext}`
    if (!seen.has(path)) {
      seen.add(path)
      files.push({ name: path, data: new Uint8Array(await img.blob.arrayBuffer()), date: new Date() })
    }
    out = out.split('(mn:' + id + ')').join('(' + '../'.repeat(folderDepth) + path + ')')
  }
  return out
}

function noteToMarkdown(n: Note): string {
  const meta: string[] = []
  if (n.title.trim()) meta.push(`title: ${n.title.trim().replace(/\n/g, ' ')}`)
  if (n.tags.length) meta.push(`tags: [${n.tags.join(', ')}]`)
  if (n.source) meta.push(`source: ${n.source.replace(/\n/g, ' ')}`)
  if (n.lang) meta.push(`lang: ${n.lang}`)
  meta.push(`created: ${new Date(n.created).toISOString()}`)
  meta.push(`updated: ${new Date(n.updated).toISOString()}`)
  return `---\n${meta.join('\n')}\n---\n\n${n.text}\n`
}

function noteToTxt(n: Note): string {
  const body = stripMarkdown(n.text)
  const title = n.title.trim()
  return (title ? `${title}\n\n${body}` : body) + '\n'
}

async function noteBytes(src: Note, fmt: ExportFormat): Promise<Uint8Array> {
  // Зашифровану нотатку можна зберегти лише відкритою (після розблокування)
  let n = src
  if (isLockedNote(src)) {
    const plain = plainOf(src.id)
    if (plain === undefined) throw new Error(tt('Нотатка заблокована паролем: спершу розблокуйте її'))
    n = { ...src, text: plain }
  }
  if (fmt === 'docx') {
    // Картинки вставляються в документ; аудіозаписам і файлам у ньому нема місця
    const text = n.text.replace(IMG_REF, (ref, alt: string) => (isNotPicture(alt) ? '' : ref))
    return new Uint8Array(await noteToDocx(n.title, text, new Date(n.updated), await docxPictures(text)).arrayBuffer())
  }
  return new TextEncoder().encode(fmt === 'md' ? noteToMarkdown(n) : noteToTxt(n))
}

const MIME: Record<ExportFormat, string> = {
  md: 'text/markdown;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

// ---------- Експорт ----------

export async function exportNote(id: string, fmt: ExportFormat) {
  const n = app.notes.find((x) => x.id === id)
  if (!n) return
  if (fmt === 'md' && imageIds(n.text).length) {
    // З картинками Markdown-файл разом з папкою assets зручніше зберегти архівом
    const files: ZipFile[] = []
    const text = await withAssets(n.text, files, new Set(), 0)
    files.unshift({ name: tt('Нотатка/{safeName}.md', { safeName: safeName(rawTitle(n)) }), data: new TextEncoder().encode(noteToMarkdown({ ...n, text })), date: new Date(n.updated) })
    for (const f of files) if (f.name.startsWith('assets/')) f.name = tt('Нотатка/') + f.name
    await saveFile(makeZip(files), `${safeName(rawTitle(n))}.zip`)
    return
  }
  const bytes = await noteBytes(n, fmt)
  await saveFile(new Blob([bytes as BlobPart], { type: MIME[fmt] }), `${safeName(rawTitle(n))}.${fmt}`)
}

/** Зберігає довільний шматок тексту (наприклад, виділене) окремим файлом */
export async function exportText(text: string, fmt: ExportFormat, title = '') {
  if (!text.trim()) throw new Error(tt('Немає тексту для збереження'))
  const now = Date.now()
  const tmp: Note = {
    id: '',
    title,
    text,
    created: now,
    updated: now,
    source: '',
    tags: [],
    collectionId: INBOX_ID,
    lang: '',
    pinned: false,
    archived: false,
    deletedAt: null,
    meta: {},
  }
  // Для Markdown зберігаємо чистий текст без службової шапки
  const bytes = fmt === 'md' ? new TextEncoder().encode(text + '\n') : await noteBytes(tmp, fmt)
  await saveFile(new Blob([bytes as BlobPart], { type: MIME[fmt] }), `${safeName(rawTitle(tmp))}.${fmt}`)
}

/** ZIP з нотатками; з collectionId — лише ця тека разом із вкладеними */
export async function exportZip(fmt: ExportFormat, collectionId?: string) {
  const used = new Set<string>()
  const files: ZipFile[] = []
  const seen = new Set<string>()
  const only = collectionId ? new Set(descendantIds(collectionId)) : null
  for (const n0 of app.notes) {
    if (n0.deletedAt !== null) continue
    if (only && !only.has(n0.collectionId)) continue
    // Заблоковані нотатки, які не розблоковано, пропускаємо: без пароля їхнього тексту немає
    if (isLockedNote(n0) && plainOf(n0.id) === undefined) continue
    const n = isLockedNote(n0) ? { ...n0, text: plainOf(n0.id) ?? '' } : n0
    const folder = collectionPath(n.collectionId).map((c) => safeName(c.name)).join('/') || tt('Без теки')
    const base = safeName(rawTitle(n))
    let path = `${folder}/${base}.${fmt}`
    for (let i = 2; used.has(path.toLowerCase()); i++) path = `${folder}/${base} (${i}).${fmt}`
    used.add(path.toLowerCase())
    const note = fmt === 'md' ? { ...n, text: await withAssets(n.text, files, seen, folder.split('/').length) } : n
    files.push({ name: path, data: await noteBytes(note, fmt), date: new Date(n.updated) })
  }
  if (!files.length) throw new Error(tt('Немає нотаток для експорту'))
  await saveFile(makeZip(files), `mynote-${fmt}-${stamp()}.zip`)
}

const backupData = () => ({
  app: 'mynote',
  version: 1,
  exported: new Date().toISOString(),
  // Звичайна копія даних (без «живих» проксі Svelte)
  collections: JSON.parse(JSON.stringify(app.collections)),
  notes: JSON.parse(JSON.stringify(app.notes)),
})

export async function exportJson() {
  await saveFile(new Blob([JSON.stringify(backupData(), null, 2)], { type: 'application/json' }), `mynote-backup-${stamp()}.json`)
}

/**
 * Копія з медіа: той самий JSON і всі картинки, записи та прикріплені файли в одному ZIP.
 * Повертає, скількох файлів не вдалося отримати (немає ні на пристрої, ні на сервері).
 */
export async function exportFullBackup(): Promise<number> {
  // Усе, що є на пристрої (зокрема з нотаток під паролем), і те, на що посилаються тексти
  const ids = new Set((await db.getAll<StoredFile>('files')).map((f) => f.id))
  // Підписи з текстів дають файлам зрозумілі назви
  const alts = new Map<string, string>()
  for (const n of app.notes) {
    for (const m of n.text.matchAll(/\(mn:([A-Za-z0-9_-]+)\)/g)) ids.add(m[1])
    for (const m of n.text.matchAll(IMG_REF)) if (m[1]) alts.set(m[2], m[1])
  }
  const taken = new Set<string>()
  const files: ZipFile[] = []
  const list: { id: string; type: string; file: string }[] = []
  let missing = 0
  for (const id of ids) {
    const found = await imageBlob(id)
    if (!found) {
      missing++
      continue
    }
    const data = new Uint8Array(await found.blob.arrayBuffer())
    const file = `media/${mediaName(id, found.blob.type, data, alts.get(id) ?? '', taken)}`
    list.push({ id, type: found.blob.type, file })
    files.push({ name: file, data, date: new Date() })
  }
  const text = JSON.stringify({ ...backupData(), media: list })
  files.unshift({ name: BACKUP_JSON, data: new TextEncoder().encode(text), date: new Date() })
  await saveFile(makeZip(files), `mynote-backup-${stamp()}.zip`)
  return missing
}

// ---------- Імпорт ----------

function parseFrontMatter(raw: string): { meta: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!m) return { meta: {}, body: raw }
  const meta: Record<string, string> = {}
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { meta, body: raw.slice(m[0].length).replace(/^\r?\n/, '') }
}

function parseTags(v: string | undefined): string[] {
  if (!v) return []
  return v
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean)
}

function parseDate(v: string | undefined, fallback: number): number {
  const t = v ? Date.parse(v) : NaN
  return Number.isNaN(t) ? fallback : t
}

/** Повертає кількість імпортованих нотаток */
export async function importFiles(files: File[], targetCollection: string): Promise<number> {
  const notes: Note[] = []
  const restoredCols: Collection[] = []
  let restored = 0
  for (const file of files) {
    const name = file.name
    if (/\.doc$/i.test(name)) {
      throw new Error(tt('«{name}» — старий формат Word. Збережіть його в Word як .docx і імпортуйте знову.', { name }))
    }
    if (/\.json$/i.test(name)) {
      const data = JSON.parse(await file.text())
      if (!Array.isArray(data.notes) || !Array.isArray(data.collections)) {
        throw new Error(tt('Це не резервна копія Mnemos Note'))
      }
      for (const c of data.collections) if (c?.id && c?.name) restoredCols.push(c as Collection)
      for (const n of data.notes) if (n?.id) notes.push(n as Note)
      restored += data.notes.length
      continue
    }
    const isDocx = /\.docx$/i.test(name)
    if (!isDocx && !/\.(md|markdown|txt)$/i.test(name)) continue
    const now = Date.now()
    const modified = file.lastModified || now
    let meta: Record<string, string> = {}
    let body: string
    if (isDocx) body = await docxToMarkdown(file)
    else ({ meta, body } = parseFrontMatter(await file.text()))
    notes.push({
      id: newId(),
      title: meta.title ?? name.replace(/\.[^.]+$/, ''),
      text: body.replace(/\s+$/, ''),
      created: parseDate(meta.created, modified),
      updated: parseDate(meta.updated, modified),
      source: meta.source ?? '',
      tags: parseTags(meta.tags),
      collectionId: targetCollection || INBOX_ID,
      lang: meta.lang ?? '',
      pinned: false,
      archived: false,
      deletedAt: null,
      meta: {},
    })
  }
  if (!notes.length) throw new Error(tt('Не знайдено файлів .txt, .md, .docx чи .json'))
  await bulkPut(notes, restoredCols)
  return restored || notes.length
}
