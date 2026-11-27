// Імпорт з інших застосунків:
//  • Google Keep: файли Takeout (.json у папці Keep, можна цілим .zip) з картинками й мітками;
//  • Evernote: експорт .enex (нотатки, теги, чекліст, картинки);
//  • Obsidian: папка з .md (вкладені папки стають теками, ![[картинка]] і [[посилання|псевдонім]] переносяться);
//  • Notion: експорт «Markdown & CSV» (.zip): імена без службових кодів, картинки з архіву;
//  • Apple Notes та будь-що інше: експорт у .html, .md чи .txt.
import { attachName, isAttachAlt } from './attach'
import { docxToMarkdown } from './docx'
import { saveAttachment, saveImage } from './files'
import * as db from './storage'
import type { StoredFile } from './storage'
import { markFilesDirty } from './sync.svelte'
import { BACKUP_JSON } from './transfer'
import { htmlToMarkdown } from './html2md'
import { md5 } from './md5'
import { bulkPut, createCollection, newId } from './store.svelte'
import { app } from './store.svelte'
import { INBOX_ID, type Collection, type Note } from './types'
import { listZip } from './zip'

import { tt } from './i18n'
export interface ImportResult {
  notes: number
  images: number
  skipped: number
}

interface Entry {
  /** Шлях усередині архіву чи папки, з «/» */
  path: string
  read: () => Promise<Blob>
  modified: number
}

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|heic|avif)$/i
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', heic: 'image/heic' }

const escapeRe = (s: string) => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')
const base = (p: string) => p.split('/').pop() ?? p
const dir = (p: string) => p.split('/').slice(0, -1)
const ext = (p: string) => (/\.([^./]+)$/.exec(p)?.[1] ?? '').toLowerCase()

// ---------- Збір файлів ----------

async function expand(files: File[]): Promise<Entry[]> {
  const out: Entry[] = []
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      for (const z of listZip(await f.arrayBuffer())) {
        if (/(^|\/)(__MACOSX|\.DS_Store)/.test(z.name)) continue
        out.push({ path: z.name, modified: f.lastModified, read: async () => new Blob([(await z.read()) as BlobPart], { type: MIME[ext(z.name)] ?? '' }) })
      }
    } else {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath
      out.push({ path: rel || f.name, modified: f.lastModified, read: async () => f })
    }
  }
  return out
}

// ---------- Картинки ----------

class Images {
  count = 0
  private cache = new Map<string, string | null>()
  private byPath = new Map<string, Entry>()
  private byName = new Map<string, Entry>()

  private all = new Map<string, Entry>()

  constructor(entries: Entry[]) {
    for (const e of entries) {
      this.all.set(e.path.toLowerCase(), e)
      if (!IMAGE.test(e.path)) continue
      this.byPath.set(e.path.toLowerCase(), e)
      this.byName.set(base(e.path).toLowerCase(), e)
    }
  }

  /** Знаходить картинку за шляхом (відносно нотатки) чи просто за іменем */
  find(ref: string, from: string): Entry | undefined {
    let r = ref
    try {
      r = decodeURIComponent(ref)
    } catch {
      /* лишаємо як є */
    }
    r = r.replace(/^\.\//, '').split('#')[0]
    const parts = [...dir(from), ...r.split('/')]
    const norm: string[] = []
    for (const p of parts) {
      if (p === '..') norm.pop()
      else if (p && p !== '.') norm.push(p)
    }
    return this.byPath.get(norm.join('/').toLowerCase()) ?? this.byPath.get(r.toLowerCase()) ?? this.byName.get(base(r).toLowerCase())
  }

  /** Файл, прикріплений до нотатки, за шляхом відносно неї */
  findFile(ref: string, from: string): Entry | undefined {
    const parts: string[] = []
    for (const p of [...dir(from), ...ref.replace(/^\.\//, '').split('/')]) {
      if (p === '..') parts.pop()
      else if (p && p !== '.') parts.push(p)
    }
    return this.all.get(parts.join('/').toLowerCase())
  }

  async storeFile(entry: Entry): Promise<string | null> {
    if (this.cache.has(entry.path)) return this.cache.get(entry.path) ?? null
    let id: string | null = null
    try {
      id = `mn:${await saveAttachment(await entry.read())}`
    } catch {
      id = null
    }
    this.cache.set(entry.path, id)
    return id
  }

  async store(entry: Entry): Promise<string | null> {
    if (this.cache.has(entry.path)) return this.cache.get(entry.path) ?? null
    let id: string | null = null
    try {
      const blob = await entry.read()
      const typed = blob.type ? blob : new Blob([blob], { type: MIME[ext(entry.path)] ?? 'image/png' })
      id = `mn:${await saveImage(typed, base(entry.path))}`
      this.count++
    } catch {
      id = null
    }
    this.cache.set(entry.path, id)
    return id
  }
}

// ---------- Markdown (Obsidian, Notion, прості .md) ----------

function parseFront(raw: string): { meta: Record<string, string | string[]>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!m) return { meta: {}, body: raw }
  const meta: Record<string, string | string[]> = {}
  let listKey = ''
  for (const line of m[1].split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line)
    if (item && listKey) {
      ;(meta[listKey] as string[]).push(item[1].trim().replace(/^["']|["']$/g, ''))
      continue
    }
    const kv = /^([\w-]+):\s*(.*)$/.exec(line)
    if (!kv) continue
    listKey = ''
    if (kv[2] === '') {
      listKey = kv[1].toLowerCase()
      meta[listKey] = []
    } else meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^["']|["']$/g, '')
  }
  return { meta, body: raw.slice(m[0].length) }
}

const toTags = (v: string | string[] | undefined): string[] =>
  (Array.isArray(v) ? v : (v ?? '').replace(/^\[|\]$/g, '').split(','))
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean)

const toTime = (v: unknown, fallback: number): number => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN
  return Number.isNaN(t) ? fallback : t
}

/** Перетворює посилання й картинки Obsidian/Notion на формат Mnemos Note */
async function convertMarkdown(body: string, path: string, images: Images): Promise<string> {
  let text = body.replace(/\r\n?/g, '\n')
  // ![[картинка.png|300]] → ![](mn:…)
  const embeds = [...text.matchAll(/!\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)]
  for (const m of embeds) {
    const entry = images.find(m[1].trim(), path)
    const id = entry ? await images.store(entry) : null
    text = text.replace(m[0], id ? `![](${id})` : '')
  }
  // ![опис](шлях)
  const md = [...text.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)]
  for (const m of md) {
    if (/^(https?:|data:|mn:)/i.test(m[2])) continue
    if (isAttachAlt(m[1])) {
      const file = images.findFile(m[2], path)
      const id = file ? await images.storeFile(file) : null
      // Файлу в архіві немає чи він завеликий: лишаємо хоча б його назву
      text = text.replace(m[0], () => (id ? `![${m[1]}](${id})` : attachName(m[1])))
      continue
    }
    const entry = images.find(m[2], path)
    const id = entry ? await images.store(entry) : null
    text = text.replace(m[0], id ? `![${m[1]}](${id})` : '')
  }
  // [[Назва|псевдонім]] та [[Назва#розділ]] → [[Назва]]
  text = text.replace(/\[\[([^\]|#\n]+)[|#][^\]\n]*\]\]/g, '[[$1]]')
  return text.trim()
}

/** Папки → теки (створюються за потреби); Notion додає до імен 32-значний код, його прибираємо */
function collectionFor(parts: string[], target: string, cache: Map<string, string>): string {
  let parent = target && target !== INBOX_ID ? target : null
  let key = ''
  for (const raw of parts) {
    const name = raw.replace(/\s+[0-9a-f]{32}$/i, '').trim()
    if (!name) continue
    key += `/${name}`
    let id = cache.get(key + '|' + parent)
    if (!id) {
      const existing = app.collections.find((c: Collection) => c.parentId === parent && c.name === name)
      id = existing?.id ?? createCollection(name, parent)?.id ?? INBOX_ID
      cache.set(key + '|' + parent, id)
    }
    parent = id
  }
  return parent ?? target ?? INBOX_ID
}

// ---------- Google Keep ----------

interface KeepNote {
  title?: string
  textContent?: string
  listContent?: { text: string; isChecked: boolean }[]
  labels?: { name: string }[]
  attachments?: { filePath: string; mimetype: string }[]
  isPinned?: boolean
  isArchived?: boolean
  isTrashed?: boolean
  createdTimestampUsec?: number
  userEditedTimestampUsec?: number
}

const isKeep = (j: unknown): j is KeepNote =>
  !!j && typeof j === 'object' && ('userEditedTimestampUsec' in j || ('textContent' in j && 'color' in j) || ('listContent' in j && 'color' in j))

// ---------- Evernote ----------

async function parseEnex(xml: string, file: string, images: Images, target: string, now: number): Promise<Note[]> {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const notebook = file.replace(/\.enex$/i, '')
  const col = collectionFor([notebook], target, new Map())
  const out: Note[] = []
  const date = (s: string | null | undefined, fb: number) => {
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec((s ?? '').trim())
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : fb
  }
  for (const n of Array.from(doc.getElementsByTagName('note'))) {
    const text = (tag: string) => n.getElementsByTagName(tag)[0]?.textContent ?? ''
    // Ресурси: картинки за хешем MD5 їхнього вмісту
    const byHash = new Map<string, Entry>()
    for (const r of Array.from(n.getElementsByTagName('resource'))) {
      const mime = r.getElementsByTagName('mime')[0]?.textContent?.trim() ?? ''
      const data = r.getElementsByTagName('data')[0]?.textContent?.replace(/\s+/g, '') ?? ''
      if (!mime.startsWith('image/') || !data) continue
      const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const name = r.getElementsByTagName('file-name')[0]?.textContent?.trim() || `image.${mime.split('/')[1]}`
      byHash.set(md5(bin), { path: `${newId()}/${name}`, modified: now, read: async () => new Blob([bin as BlobPart], { type: mime }) })
    }
    const content = new DOMParser().parseFromString(text('content'), 'text/html')
    for (const el of Array.from(content.querySelectorAll('en-media'))) {
      const entry = byHash.get((el.getAttribute('hash') ?? '').toLowerCase())
      const id = entry ? await images.store(entry) : null
      el.replaceWith(content.createTextNode(id ? `![](${id})` : ''))
    }
    let body = htmlToMarkdown(content.body || content, {})
    body = body.replace(/\\(\[|\])/g, '$1')
    out.push({
      id: newId(),
      title: text('title').trim(),
      text: body,
      created: date(text('created'), now),
      updated: date(text('updated'), now),
      source: n.getElementsByTagName('source-url')[0]?.textContent?.trim() ?? '',
      tags: Array.from(n.getElementsByTagName('tag')).map((t) => (t.textContent ?? '').trim()).filter(Boolean),
      collectionId: col,
      lang: '',
      pinned: false,
      archived: false,
      deletedAt: null,
      meta: {},
    })
  }
  return out
}

// ---------- Копія Mnemos Note з медіа ----------

/** Повертає файли з копії на місце з тими самими ідентифікаторами, а нотатки й теки зберігає */
async function restoreFullBackup(entries: Entry[], manifest: Entry): Promise<ImportResult> {
  const data = JSON.parse(await (await manifest.read()).text()) as { notes?: Note[]; collections?: Collection[]; media?: { id: string; type: string; file?: string }[] }
  if (!Array.isArray(data.notes) || !Array.isArray(data.collections)) throw new Error(tt('Це не резервна копія Mnemos Note'))
  const byPath = new Map(entries.map((e) => [e.path, e]))
  let images = 0
  let skipped = 0
  for (const m of data.media ?? []) {
    const entry = /^[A-Za-z0-9_-]{6,64}$/.test(m?.id) ? byPath.get(m.file ?? `media/${m.id}`) : undefined
    if (!entry) {
      skipped++
      continue
    }
    if (await db.getOne<StoredFile>('files', m.id)) continue
    const blob = new Blob([await (await entry.read()).arrayBuffer()], { type: String(m.type) })
    await db.putMany('files', [{ id: m.id, name: '', type: blob.type, size: blob.size, noteId: null, created: Date.now(), blob } satisfies StoredFile])
    images++
  }
  const notes = data.notes.filter((n) => n?.id).map((n) => ({ ...n, meta: n.meta ?? {} }))
  await bulkPut(notes, data.collections.filter((c) => c?.id && c?.name))
  markFilesDirty()
  return { notes: notes.length, images, skipped }
}

// ---------- Головна функція ----------

export async function importAny(files: File[], target: string): Promise<ImportResult> {
  const now = Date.now()
  const entries = await expand(files)
  const full = entries.find((e) => e.path === BACKUP_JSON)
  if (full) return restoreFullBackup(entries, full)
  const images = new Images(entries)
  const notes: Note[] = []
  const restored: Collection[] = []
  const colCache = new Map<string, string>()
  let skipped = 0
  const note = (n: Partial<Note> & { title: string; text: string; collectionId: string }): Note => ({
    id: newId(),
    created: now,
    updated: now,
    source: '',
    tags: [],
    lang: '',
    pinned: false,
    archived: false,
    deletedAt: null,
    meta: {},
    ...n,
  })

  // Нотатки Keep лежать у папці «Keep»: вони потрапляють в окрему теку
  const keepCol = () => collectionFor(['Google Keep'], target, colCache)

  // Прикріплені файли з архіву Mnemos Note не є окремими нотатками, навіть якщо це .txt, .html чи .json
  const attached = new Set<Entry>()
  for (const e of entries) {
    if (!/\.(md|markdown)$/i.test(e.path)) continue
    for (const m of (await (await e.read()).text()).matchAll(/!\[(📎[^\]]*)\]\(([^)\s]+)\)/g)) {
      const file = images.findFile(m[2], e.path)
      if (file) attached.add(file)
    }
  }

  for (const e of entries) {
    if (attached.has(e)) continue
    const name = base(e.path)
    const lower = name.toLowerCase()
    try {
      if (lower.endsWith('.json')) {
        const raw = await (await e.read()).text()
        const j = JSON.parse(raw)
        if (isKeep(j)) {
          const lines: string[] = []
          if (j.textContent) lines.push(j.textContent.trim())
          for (const it of j.listContent ?? []) lines.push(`- [${it.isChecked ? 'x' : ' '}] ${it.text}`)
          for (const a of j.attachments ?? []) {
            const entry = images.find(a.filePath, e.path)
            const id = entry ? await images.store(entry) : null
            if (id) lines.push(`![](${id})`)
          }
          const created = j.createdTimestampUsec ? Math.round(j.createdTimestampUsec / 1000) : e.modified
          const updated = j.userEditedTimestampUsec ? Math.round(j.userEditedTimestampUsec / 1000) : created
          notes.push(
            note({
              title: (j.title ?? '').trim(),
              text: lines.join('\n\n').replace(/\n\n(- \[)/g, '\n$1'),
              collectionId: keepCol(),
              tags: (j.labels ?? []).map((l) => l.name),
              pinned: !!j.isPinned,
              archived: !!j.isArchived,
              deletedAt: j.isTrashed ? updated : null,
              created,
              updated,
            }),
          )
        } else if (Array.isArray(j?.notes) && Array.isArray(j?.collections)) {
          // Резервна копія Mnemos Note
          for (const c of j.collections) if (c?.id && c?.name && !app.collections.some((x: Collection) => x.id === c.id)) restored.push(c)
          for (const n of j.notes) if (n?.id) notes.push({ ...n, meta: n.meta ?? {} })
        } else skipped++
      } else if (lower.endsWith('.enex')) {
        notes.push(...(await parseEnex(await (await e.read()).text(), name, images, target, now)))
      } else if (/\.(html?|xhtml)$/.test(lower)) {
        const doc = new DOMParser().parseFromString(await (await e.read()).text(), 'text/html')
        const title = (doc.querySelector('title')?.textContent ?? '').trim() || name.replace(/\.[^.]+$/, '')
        for (const img of Array.from(doc.querySelectorAll('img'))) {
          const src = img.getAttribute('src') ?? ''
          if (/^(https?:|data:)/i.test(src)) continue
          const entry = images.find(src, e.path)
          const id = entry ? await images.store(entry) : null
          img.setAttribute('src', id ?? '')
        }
        let body = htmlToMarkdown(doc.body, { image: (el) => el.getAttribute('src') || null })
        // Заголовок документа вже став назвою нотатки
        body = body.replace(new RegExp(`^#{1,2}\\s+${escapeRe(title)}\\s*\\n+`), '')
        notes.push(note({ title, text: body, collectionId: collectionFor(dir(e.path), target, colCache), created: e.modified, updated: e.modified }))
      } else if (lower.endsWith('.docx')) {
        const text = await docxToMarkdown(new File([await e.read()], name))
        notes.push(note({ title: name.replace(/\.[^.]+$/, ''), text, collectionId: collectionFor(dir(e.path), target, colCache), created: e.modified, updated: e.modified }))
      } else if (lower.endsWith('.doc')) {
        throw new Error(tt('«{name}» — старий формат Word. Збережіть його в Word як .docx і імпортуйте знову.', { name }))
      } else if (/\.(md|markdown|txt)$/.test(lower)) {
        const { meta, body } = parseFront(await (await e.read()).text())
        const text = await convertMarkdown(body, e.path, images)
        const title = String(meta.title ?? '') || name.replace(/\.[^.]+$/, '').replace(/\s+[0-9a-f]{32}$/i, '')
        // Шапка older: Робота/Проєкти (так пише команда Apple Notes) відновлює структуру тек; розділювачі: / або ›
        const folder = String(meta.folder ?? meta.collection ?? '')
          .split(/\s*[/›>]\s*/)
          .map((s) => s.trim())
          .filter(Boolean)
        // Notion повторює назву першим рядком, а в нас вона вже в заголовку
        const clean = text.replace(new RegExp(`^#\\s+${escapeRe(title)}\\s*\\n+`), '')
        notes.push(
          note({
            title,
            text: clean,
            tags: toTags(meta.tags),
            source: String(meta.source ?? ''),
            created: toTime(meta.created ?? meta.date, e.modified),
            updated: toTime(meta.updated ?? meta.modified, e.modified),
            collectionId: collectionFor([...dir(e.path), ...folder], target, colCache),
          }),
        )
      } else if (!IMAGE.test(lower) && !lower.endsWith('.csv')) skipped++
    } catch {
      skipped++
    }
  }
  if (!notes.length) throw new Error(tt('Не знайдено нотаток для імпорту (підтримуються Keep .json, Evernote .enex, Markdown-папки й .zip, .html, .md, .txt)'))
  await bulkPut(notes, restored)
  return { notes: notes.length, images: images.count, skipped }
}
