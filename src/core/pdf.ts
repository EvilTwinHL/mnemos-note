// Справжній PDF-файл для телефонів, де вікна друку немає (застосунок з екрана «Початок» на iPhone).
// Бібліотека pdfmake зі шрифтом Roboto (є кирилиця) завантажується лише тоді, коли зберігають PDF.

import { drawEmoji, EmojiSet } from './pdf-emoji'

type Node = Record<string, unknown> | string

/** Ширина тексту на аркуші A4 з нашими полями, у пунктах */
const WIDTH = 515

// Емодзі поточного документа
let emoji = new EmojiSet()
const runs = (s: string, style: Record<string, unknown> = {}): Node[] => emoji.runs(s).map((r) => ({ ...style, ...r, ...(r.color ? { decorationColor: style.color ?? '#000000' } : {}) }))

/** Квадратик чекліста, порожній чи з галочкою */
const box = (checked: boolean) =>
  `<svg width="10" height="10" viewBox="0 0 10 10"><rect x="0.5" y="0.5" width="9" height="9" rx="2" fill="none" stroke="#555555"/>${checked ? '<path d="M2.5 5.2l1.8 1.8L7.6 3.3" fill="none" stroke="#17181c" stroke-width="1.3"/>' : ''}</svg>`

/** Рядковий вміст: жирний, курсив, закреслений, код, посилання, переноси */
function inline(el: globalThis.Node, style: Record<string, unknown> = {}): Node[] {
  const out: Node[] = []
  for (const child of el.childNodes) {
    if (child.nodeType === 3) {
      const text = (child.textContent ?? '').replace(/\n/g, '')
      if (text) out.push(...runs(text, style))
      continue
    }
    if (!(child instanceof HTMLElement)) continue
    const tag = child.tagName
    if (tag === 'BR') out.push({ text: '\n', ...style })
    else if (tag === 'INPUT') continue
    // Підсписок малюється окремо, під текстом пункту
    else if (tag === 'UL' || tag === 'OL') continue
    else if (tag === 'IMG') continue
    else if (tag === 'AUDIO') out.push({ text: '[audio]', ...style })
    else {
      const next = { ...style }
      if (tag === 'STRONG' || tag === 'B' || tag === 'TH') next.bold = true
      if (tag === 'EM' || tag === 'I') next.italics = true
      if (tag === 'DEL' || tag === 'S') next.decoration = 'lineThrough'
      if (tag === 'CODE') next.background = '#eeeeee'
      const href = child.getAttribute('href')
      if (tag === 'A' && href && href !== '#') Object.assign(next, { link: href, color: '#1a56c4' })
      out.push(...inline(child, next))
    }
  }
  return out
}

/** pdfmake приймає лише PNG і JPEG, а картинки нотаток здебільшого WebP */
async function image(img: HTMLImageElement): Promise<Node | null> {
  try {
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const g = canvas.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(img, 0, 0)
    return { image: canvas.toDataURL('image/jpeg', 0.9), fit: [Math.min(WIDTH, img.naturalWidth * 0.75), 700], margin: [0, 4, 0, 8] }
  } catch {
    return null
  }
}

const text = (el: Element, extra: Record<string, unknown> = {}): Node => ({ text: inline(el), ...extra })

/** Список із підсписками; чекліст без маркерів, бо квадратики малюються самі */
function list(el: Element, margin: number[]): Node {
  const tasks = el.querySelector(':scope > li.task')
  const items = [...el.children].map((li): Node => {
    const sub = li.querySelector(':scope > ul, :scope > ol')
    const check = li.querySelector<HTMLInputElement>(':scope > input[type="checkbox"]')
    let item: Node
    if (!check) item = text(li)
    else {
      const done = check.checked ? { color: '#555555', decoration: 'lineThrough' } : {}
      // Пробіл між квадратиком і текстом з HTML зайвий: відступ задають колонки
      const space = li.querySelector(':scope > span')?.previousSibling
      if (space?.nodeType === 3) space.remove()
      item = { columns: [{ svg: box(check.checked), width: 10, margin: [0, 1.5, 0, 0] }, { text: inline(li, done), width: '*' }], columnGap: 7 }
    }
    return sub ? { stack: [item, list(sub, [tasks ? 17 : 0, 0, 0, 0])] } : item
  })
  return { [tasks ? 'stack' : el.tagName === 'OL' ? 'ol' : 'ul']: items, margin }
}

async function blocks(root: Element): Promise<Node[]> {
  const out: Node[] = []
  for (const el of root.children) {
    const tag = el.tagName
    const heading = /^H([1-6])$/.exec(tag)
    if (heading) out.push(text(el, { fontSize: [18, 15, 13, 12, 11, 11][Number(heading[1]) - 1], bold: true, margin: [0, 8, 0, 4] }))
    else if (tag === 'UL' || tag === 'OL') out.push(list(el, [0, 0, 0, 8]))
    else if (tag === 'BLOCKQUOTE') out.push(text(el, { color: '#555555', italics: true, margin: [14, 0, 0, 8] }))
    else if (tag === 'PRE') out.push({ table: { widths: ['*'], body: [[{ text: runs(el.textContent ?? ''), preserveLeadingSpaces: true, fontSize: 9.5, fillColor: '#f2f2f2' }]] }, layout: 'noBorders', margin: [0, 0, 0, 8] })
    else if (tag === 'HR') out.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: WIDTH, y2: 0, lineWidth: 0.5, lineColor: '#999999' }], margin: [0, 6, 0, 10] })
    else if (tag === 'TABLE') {
      const rows = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map((cell) => text(cell, cell.tagName === 'TH' ? { bold: true } : {})))
      if (rows.length) out.push({ table: { headerRows: 1, body: rows }, margin: [0, 0, 0, 8] })
    } else {
      const line = inline(el)
      if (line.length) out.push({ text: line, margin: [0, 0, 0, 7] })
      for (const img of el.querySelectorAll('img')) {
        const node = await image(img)
        if (node) out.push(node)
      }
    }
  }
  return out
}

/** PDF із заголовка та відрендереної нотатки (той самий HTML, що й для друку) */
export async function makePdf(title: string, body: Element): Promise<Blob> {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')])
  pdfMake.addVirtualFileSystem(fonts)
  emoji = new EmojiSet()
  const content = [{ text: runs(title), fontSize: 20, bold: true, margin: [0, 0, 0, 12] }, ...(await blocks(body))]
  const doc = {
    pageSize: 'A4',
    pageMargins: [40, 44, 40, 44],
    info: { title },
    defaultStyle: { fontSize: 11, lineHeight: 1.25 },
    content,
  }
  if (!emoji.images.size) return await pdfMake.createPdf(doc).getBlob()
  // Клас документа бібліотека не віддає напряму: беремо його з порожнього пробного
  const probe = await pdfMake.createPdf({ content: '' }).getStream()
  const restore = drawEmoji(Object.getPrototypeOf(probe), emoji.images)
  try {
    return await pdfMake.createPdf(doc).getBlob()
  } finally {
    restore()
  }
}
