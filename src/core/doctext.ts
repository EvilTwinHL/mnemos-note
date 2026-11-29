// Текст прикріплених файлів для пошуку: PDF, Word (.docx) і прості текстові файли. Усе читається на пристрої,
// нічого нікуди не надсилається. Без стану застосунку, щоб перевіряти тестом.
import { attachExt } from './attach'
import { readZipEntry } from './zip'

/** Стільки знаків одного файлу беремо в пошук */
const MAX_TEXT = 300_000
/** Більше з архіву не розпаковуємо: крихітний .docx може розгорнутись у гігабайти */
const MAX_XML = 20_000_000

/** Більше сторінок PDF не читаємо */
const MAX_PAGES = 300

const PLAIN = ['txt', 'md', 'csv', 'json']
export const canReadText = (name: string) => ['pdf', 'docx', ...PLAIN].includes(attachExt(name))

/** Те з pdf.js, що нам потрібно: у застосунку й у тесті його завантажують по-різному */
export type PdfLib = Pick<typeof import('pdfjs-dist'), 'getDocument'>

async function pdfText(lib: PdfLib, buf: ArrayBuffer): Promise<string> {
  // Копія: pdf.js забирає буфер собі. Шрифти не малюємо, потрібен лише текст
  const task = lib.getDocument({ data: new Uint8Array(buf.slice(0)), disableFontFace: true, verbosity: 0 })
  try {
    const doc = await task.promise
    let text = ''
    for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES) && text.length < MAX_TEXT; i++) {
      const page = await doc.getPage(i)
      for (const item of (await page.getTextContent()).items) if ('str' in item) text += item.hasEOL ? `${item.str} ` : item.str
      text += ' '
    }
    return text
  } finally {
    await task.destroy()
  }
}

/** Прикріплені файли з тексту нотатки, вміст яких можна прочитати */
export function attachmentRefs(text: string): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = []
  for (const m of text.matchAll(/!\[📎 ([^\]\n]*)\]\(mn:([\w-]+)\)/g)) if (canReadText(m[1].trim())) out.push({ id: m[2], name: m[1].trim() })
  return out
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
    return code <= 0x10ffff ? String.fromCodePoint(code) : all
  })

/** Абзаци Word у звичайний текст: шматки одного слова (різне оформлення) склеюються */
function wordXmlText(xml: string): string {
  let out = ''
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr)\b[^>]*\/>|<\/w:p>/g)) {
    out += m[1] !== undefined ? m[1] : ' '
    if (out.length > MAX_TEXT) break
  }
  return decodeXml(out)
}

function plainText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Старі українські файли часто в Windows-1251
    return new TextDecoder('windows-1251').decode(bytes)
  }
}

/**
 * Текст файлу в один рядок; порожньо, якщо файл прочитати не вдалося (зіпсований, під паролем, скан без тексту).
 * Помилка завантаження самого pdf.js (немає мережі) виходить назовні, щоб спробувати пізніше
 */
export async function fileText(name: string, buf: ArrayBuffer, loadPdf?: () => Promise<PdfLib>): Promise<string> {
  const pdf = attachExt(name) === 'pdf' ? await loadPdf?.() : undefined
  let text = ''
  try {
    if (pdf) text = await pdfText(pdf, buf)
    else if (attachExt(name) === 'docx') {
      for (const part of ['word/document.xml', 'word/footnotes.xml', 'word/header1.xml', 'word/footer1.xml']) {
        const xml = await readZipEntry(buf, part, MAX_XML)
        if (xml) text += `${wordXmlText(new TextDecoder().decode(xml))} `
      }
    } else if (PLAIN.includes(attachExt(name))) text = plainText(new Uint8Array(buf))
  } catch {
    return ''
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
}
