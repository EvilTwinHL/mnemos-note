// Справжній PDF-файл для телефонів, де вікна друку немає (застосунок з екрана «Початок» на iPhone).
// Бібліотека pdfmake зі шрифтом Roboto (є кирилиця) завантажується лише тоді, коли зберігають PDF.

type Node = Record<string, unknown> | string

/** Ширина тексту на аркуші A4 з нашими полями, у пунктах */
const WIDTH = 515

// У Roboto немає емодзі: без цього на їхньому місці лишаються порожні квадрати
const EMOJI = /(?![\u0000- ])[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu
const clean = (s: string) => s.replace(EMOJI, '')

/** Рядковий вміст: жирний, курсив, закреслений, код, посилання, переноси */
function inline(el: globalThis.Node, style: Record<string, unknown> = {}): Node[] {
  const out: Node[] = []
  for (const child of el.childNodes) {
    if (child.nodeType === 3) {
      const text = clean(child.textContent ?? '').replace(/\n/g, '')
      if (text) out.push({ text, ...style })
      continue
    }
    if (!(child instanceof HTMLElement)) continue
    const tag = child.tagName
    if (tag === 'BR') out.push({ text: '\n', ...style })
    else if (tag === 'INPUT') continue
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

async function blocks(root: Element): Promise<Node[]> {
  const out: Node[] = []
  for (const el of root.children) {
    const tag = el.tagName
    const heading = /^H([1-6])$/.exec(tag)
    if (heading) out.push(text(el, { fontSize: [18, 15, 13, 12, 11, 11][Number(heading[1]) - 1], bold: true, margin: [0, 8, 0, 4] }))
    else if (tag === 'UL' || tag === 'OL') {
      const tasks = el.querySelector(':scope > li.task')
      const items = [...el.children].map((li) => {
        const box = li.querySelector<HTMLInputElement>(':scope > input[type="checkbox"]')
        return box ? { text: [{ text: box.checked ? '[x]  ' : '[  ]  ', color: '#555555' }, ...inline(li, box.checked ? { color: '#555555', decoration: 'lineThrough' } : {})] } : text(li)
      })
      out.push({ [tasks ? 'stack' : tag === 'OL' ? 'ol' : 'ul']: items, margin: [0, 0, 0, 8] })
    } else if (tag === 'BLOCKQUOTE') out.push(text(el, { color: '#555555', italics: true, margin: [14, 0, 0, 8] }))
    else if (tag === 'PRE') out.push({ table: { widths: ['*'], body: [[{ text: clean(el.textContent ?? ''), preserveLeadingSpaces: true, fontSize: 9.5, fillColor: '#f2f2f2' }]] }, layout: 'noBorders', margin: [0, 0, 0, 8] })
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
  const doc = {
    pageSize: 'A4',
    pageMargins: [40, 44, 40, 44],
    info: { title },
    defaultStyle: { fontSize: 11, lineHeight: 1.25 },
    content: [{ text: clean(title), fontSize: 20, bold: true, margin: [0, 0, 0, 12] }, ...(await blocks(body))],
  }
  return await pdfMake.createPdf(doc).getBlob()
}
