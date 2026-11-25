// Word (.docx): створення з нотатки та читання у Markdown-текст.
import { makeZip, readZipEntry } from './zip'
import { plainChars } from './markdown'

import { tt } from './i18n'
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

const x = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

interface RunStyle {
  b?: boolean
  i?: boolean
  s?: boolean
  code?: boolean
  size?: number
}

function run(text: string, st: RunStyle = {}): string {
  const pr =
    (st.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '') +
    (st.b ? '<w:b/>' : '') +
    (st.i ? '<w:i/>' : '') +
    (st.s ? '<w:strike/>' : '') +
    (st.size ? `<w:sz w:val="${st.size}"/>` : '')
  return `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(plainChars(text))}</w:t></w:r>`
}

function inlineRuns(raw: string, base: RunStyle = {}): string {
  const s = raw.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
  return s
    .split(/(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\*[^*\s][^*]*\*)/)
    .filter(Boolean)
    .map((p) => {
      if (p.length > 4 && p.startsWith('**') && p.endsWith('**')) return run(p.slice(2, -2), { ...base, b: true })
      if (p.length > 4 && p.startsWith('~~') && p.endsWith('~~')) return run(p.slice(2, -2), { ...base, s: true })
      if (p.length > 2 && p.startsWith('`') && p.endsWith('`')) return run(p.slice(1, -1), { ...base, code: true })
      if (p.length > 2 && p.startsWith('*') && p.endsWith('*')) return run(p.slice(1, -1), { ...base, i: true })
      return run(p, base)
    })
    .join('')
}

function para(inner: string, left = 0, hanging = 0): string {
  const ind = left || hanging ? `<w:pPr><w:ind w:left="${left}"${hanging ? ` w:hanging="${hanging}"` : ''}/></w:pPr>` : ''
  return `<w:p>${ind}${inner}</w:p>`
}

const HEADING_SIZES = [40, 32, 28, 26, 24, 24]

function bodyXml(title: string, text: string): string {
  const out: string[] = []
  if (title.trim()) out.push(para(run(title.trim(), { b: true, size: 40 })))
  let inCode = false
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(line)) {
      inCode = !inCode
      continue
    }
    if (inCode) {
      out.push(para(run(line, { code: true })))
      continue
    }
    if (!line.trim()) {
      out.push('<w:p/>')
      continue
    }
    let m: RegExpExecArray | null
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      out.push(para(inlineRuns(m[2], { b: true, size: HEADING_SIZES[m[1].length - 1] })))
    } else if ((m = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line))) {
      out.push(para(run(m[1] === ' ' ? '☐\t' : '☑\t') + inlineRuns(m[2]), 720, 360))
    } else if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) {
      out.push(para(run('•\t') + inlineRuns(m[1]), 720, 360))
    } else if ((m = /^\s*(\d+)\.\s+(.*)$/.exec(line))) {
      out.push(para(run(`${m[1]}.\t`) + inlineRuns(m[2]), 720, 360))
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      out.push(para(inlineRuns(m[1], { i: true }), 720))
    } else {
      out.push(para(inlineRuns(line)))
    }
  }
  return out.join('')
}

export function noteToDocx(title: string, text: string, date: Date): Blob {
  const enc = new TextEncoder()
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const contentTypes =
    head +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>'
  const rels =
    head +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>'
  const doc =
    head +
    `<w:document xmlns:w="${W}"><w:body>${bodyXml(title, text)}` +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>' +
    '</w:body></w:document>'
  const blob = makeZip([
    { name: '[Content_Types].xml', data: enc.encode(contentTypes), date },
    { name: '_rels/.rels', data: enc.encode(rels), date },
    { name: 'word/document.xml', data: enc.encode(doc), date },
  ])
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

// ---------- Читання .docx ----------

interface Piece {
  text: string
  b: boolean
  i: boolean
}

function flag(rPr: Element | null, tag: string): boolean {
  const el = rPr ? rPr.getElementsByTagNameNS(W, tag)[0] : undefined
  if (!el) return false
  const v = el.getAttributeNS(W, 'val')
  return v !== '0' && v !== 'false'
}

function paragraphText(p: Element): string {
  const pieces: Piece[] = []
  for (const r of Array.from(p.getElementsByTagNameNS(W, 'r'))) {
    let text = ''
    for (const node of Array.from(r.children)) {
      if (node.localName === 't') text += node.textContent ?? ''
      else if (node.localName === 'tab') text += '\t'
      else if (node.localName === 'br' || node.localName === 'cr') text += '\n'
    }
    if (!text) continue
    const rPr = r.getElementsByTagNameNS(W, 'rPr')[0] ?? null
    const b = flag(rPr, 'b')
    const i = flag(rPr, 'i')
    const last = pieces[pieces.length - 1]
    if (last && last.b === b && last.i === i) last.text += text
    else pieces.push({ text, b, i })
  }
  return pieces
    .map(({ text, b, i }) => {
      const core = text.trim()
      if (!core || (!b && !i)) return text
      const mark = (b ? '**' : '') + (i ? '*' : '')
      const rev = (i ? '*' : '') + (b ? '**' : '')
      return text.replace(core, `${mark}${core}${rev}`)
    })
    .join('')
}

export async function docxToMarkdown(file: File): Promise<string> {
  const entry = await readZipEntry(await file.arrayBuffer(), 'word/document.xml')
  if (!entry) throw new Error(tt('«{name}» не схожий на документ Word (.docx)', { name: file.name }))
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(entry), 'application/xml')
  const blocks: { text: string; list: boolean }[] = []
  for (const p of Array.from(xml.getElementsByTagNameNS(W, 'p'))) {
    let text = paragraphText(p).replace(/\s+$/, '')
    if (!text.trim()) continue
    const style = p.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttributeNS(W, 'val') ?? ''
    const h = /^(?:Heading|Заголовок)\s*(\d)$/i.exec(style)
    const list = p.getElementsByTagNameNS(W, 'numPr').length > 0
    if (h) text = `${'#'.repeat(Math.min(6, Number(h[1])))} ${text.replace(/\*+/g, '')}`
    else if (/^Title$/i.test(style)) text = `# ${text.replace(/\*+/g, '')}`
    else if (list) text = `- ${text}`
    blocks.push({ text, list })
  }
  return blocks
    .map((b, i) => (i === 0 ? b.text : (b.list && blocks[i - 1].list ? '\n' : '\n\n') + b.text))
    .join('')
}
