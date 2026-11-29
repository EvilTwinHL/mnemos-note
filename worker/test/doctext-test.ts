// Пошук усередині прикріплених файлів: читання PDF, Word і тексту, збіг запиту та уривок.
// Запуск: npx tsx worker/test/doctext-test.ts
import { attachmentRefs, fileText } from '../../src/core/doctext'
import { highlightSnippet, matchesQuery, parseQuery, type FileText } from '../../src/core/search'
import type { Note } from '../../src/core/types'
import { makeZip } from '../../src/core/zip'

let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}

const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer
const docx = async (xml: string) => makeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(xml), date: new Date() }]).arrayBuffer()

// Найменший PDF з одним рядком тексту
function pdf(line: string): ArrayBuffer {
  const stream = `BT /F1 12 Tf 20 100 Td (${line}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>
stream
${stream}
endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = `%PDF-1.4
`
  const at = objects.map((o, i) => {
    const offset = out.length
    out += `${i + 1} 0 obj
${o}
endobj
`
    return offset
  })
  const xref = out.length
  out += `xref
0 ${objects.length + 1}
0000000000 65535 f 
${at.map((n) => `${String(n).padStart(10, '0')} 00000 n 
`).join('')}`
  out += `trailer
<< /Size ${objects.length + 1} /Root 1 0 R >>
startxref
${xref}
%%EOF`
  return bytes(out)
}
const lib = () => import('pdfjs-dist/legacy/build/pdf.mjs')
const fromPdf = await fileText('a.pdf', pdf('Rental agreement 2026'), lib)
check('PDF: текст сторінки', fromPdf === 'Rental agreement 2026', fromPdf)
check('зіпсований PDF не ламає пошук', (await fileText('x.pdf', bytes('не PDF'), lib)) === '')
const offline = await fileText('x.pdf', pdf('a'), () => Promise.reject(new Error('offline'))).then(() => false, () => true)
check('не завантажився pdf.js: помилка, а не «порожній файл»', offline)

const refs = attachmentRefs('![📎 Звіт.DOCX](mn:a1) ![📎 фото.zip](mn:b2) ![📎 список.csv](mn:c3) ![кіт](mn:d4)')
check('беремо лише файли, які вміємо читати', refs.map((r) => r.id).join() === 'a1,c3', refs)

const word = await fileText(
  'a.docx',
  await docx('<w:document><w:body><w:p><w:pPr><w:tabs/></w:pPr><w:r><w:t>Дого</w:t></w:r><w:r><w:t xml:space="preserve">вір оренди </w:t></w:r></w:p><w:p><w:r><w:t>R&amp;D &#1031;жак</w:t><w:tab/><w:t>2026</w:t></w:r></w:p></w:body></w:document>'),
)
check('Word: слово з кількох шматків, абзаци, знаки', word === 'Договір оренди R&D Їжак 2026', word)
check('зіпсований файл не ламає пошук', (await fileText('x.docx', bytes('не архів'))) === '')
check('невідомий тип не читаємо', (await fileText('x.exe', bytes('abc'))) === '')
check('текст UTF-8', (await fileText('x.txt', bytes('перший\nдругий'))) === 'перший другий')
check('текст Windows-1251', (await fileText('x.txt', new Uint8Array([0xea, 0xb3, 0xf2]).buffer)) === 'кіт')

const note = { id: 'n', title: 'Квартира', text: '![📎 Звіт.docx](mn:a1)', tags: [], source: '', collectionId: 'c', created: 0, updated: 0, pinned: false, archived: false, deletedAt: null } as unknown as Note
const files = (): FileText[] => [{ name: 'Звіт.docx', text: word, low: word.toLowerCase() }]
const match = (q: string) => matchesQuery(note, parseQuery(q), () => [], files)
check('знаходить слово з файлу', match('оренди'))
check('слова з нотатки й файлу разом', match('квартира оренди'))
check('немає ніде: не знаходить', !match('оренди банан'))
const snip = highlightSnippet(note, ['оренди'], files)
check('уривок із назвою файлу', snip.startsWith('📎 Звіт.docx: ') && snip.includes('<mark>оренди</mark>'), snip)
check('якщо слово є в нотатці, уривок із неї', !highlightSnippet(note, ['квартира'], files).startsWith('📎 Звіт.docx:'))

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
