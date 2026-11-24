// HTML → Markdown для імпорту (Evernote, Apple Notes, Google Keep тощо). Охоплює те, що справді трапляється в нотатках:
// заголовки, абзаци, списки (і чекліст Evernote), посилання, жирний/курсив/закреслений, код, цитати, таблиці, картинки.

export interface Html2MdOptions {
  /** Для <img> та <en-media>: повертає адресу вже збереженої картинки або null, щоб пропустити */
  image?: (el: Element) => string | null
}

const BLOCK = new Set(['en-note', 'p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'figure', 'li', 'ul', 'ol', 'table', 'tr', 'pre', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr'])

export function htmlToMarkdown(root: Node, opts: Html2MdOptions = {}): string {
  const inline = (node: Node): string => {
    if (node.nodeType === 3) return (node.textContent ?? '').replace(/\s+/g, ' ')
    if (node.nodeType !== 1) return ''
    const el = node as Element
    const tag = el.tagName.toLowerCase()
    const inner = () => Array.from(el.childNodes).map(inline).join('')
    switch (tag) {
      case 'br':
        return '\n'
      case 'strong':
      case 'b': {
        const t = inner().trim()
        return t ? `**${t}**` : ''
      }
      case 'em':
      case 'i': {
        const t = inner().trim()
        return t ? `*${t}*` : ''
      }
      case 's':
      case 'del':
      case 'strike': {
        const t = inner().trim()
        return t ? `~~${t}~~` : ''
      }
      case 'code': {
        const t = el.textContent ?? ''
        return t ? `\`${t}\`` : ''
      }
      case 'a': {
        const href = el.getAttribute('href') ?? ''
        const t = inner().trim()
        return href && t && !href.startsWith('javascript:') ? `[${t}](${href})` : t
      }
      case 'img':
      case 'en-media': {
        const url = opts.image?.(el)
        return url ? `![${el.getAttribute('alt') ?? ''}](${url})` : ''
      }
      case 'en-todo':
        return (el.getAttribute('checked') === 'true' ? '- [x] ' : '- [ ] ') + inner() // в HTML-розборі текст після en-todo стає його дочірнім
      case 'script':
      case 'style':
      case 'head':
        return ''
      default:
        return inner()
    }
  }

  const lines: string[] = []
  const push = (s: string) => lines.push(s)
  const blank = () => {
    if (lines.length && lines[lines.length - 1] !== '') lines.push('')
  }

  const listItem = (li: Element, marker: string, indent: string) => {
    // Текст пункту: усе, крім вкладених списків
    const own = Array.from(li.childNodes)
      .filter((c) => !(c.nodeType === 1 && /^(ul|ol)$/i.test((c as Element).tagName)))
      .map(inline)
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
    push(`${indent}${marker} ${own}`)
    for (const c of Array.from(li.children)) if (/^(ul|ol)$/i.test(c.tagName)) list(c, indent + '  ')
  }

  const list = (el: Element, indent: string) => {
    const ordered = el.tagName.toLowerCase() === 'ol'
    let i = 1
    for (const li of Array.from(el.children)) {
      if (li.tagName.toLowerCase() !== 'li') continue
      const checkbox = li.querySelector(':scope > input[type=checkbox]')
      const marker = checkbox ? ((checkbox as HTMLInputElement).checked || checkbox.hasAttribute('checked') ? '- [x]' : '- [ ]') : ordered ? `${i}.` : '-'
      listItem(li, marker, indent)
      i++
    }
  }

  const table = (el: Element) => {
    const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.children).map((c) => inline(c).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()),
    )
    if (!rows.length) return
    const width = Math.max(...rows.map((r) => r.length))
    const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? '')
    blank()
    push(`| ${pad(rows[0]).join(' | ')} |`)
    push(`| ${pad(rows[0]).map(() => '---').join(' | ')} |`)
    for (const r of rows.slice(1)) push(`| ${pad(r).join(' | ')} |`)
    blank()
  }

  /** Склеює підряд інлайнові вузли в один рядок, а блоки обробляє окремо */
  const walk = (parent: Node) => {
    let buf = ''
    const flush = () => {
      const text = buf.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n')
      for (const part of text.split('\n')) {
        const t = part.trim()
        if (t) push(t)
      }
      buf = ''
    }
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === 3) {
        buf += (node.textContent ?? '').replace(/\s+/g, ' ')
        continue
      }
      if (node.nodeType !== 1) continue
      const el = node as Element
      const tag = el.tagName.toLowerCase()
      if (!BLOCK.has(tag)) {
        buf += inline(el)
        continue
      }
      flush()
      if (/^h[1-6]$/.test(tag)) {
        blank()
        push(`${'#'.repeat(Number(tag[1]))} ${inline(el).replace(/\s+/g, ' ').trim()}`)
        blank()
      } else if (tag === 'ul' || tag === 'ol') {
        blank()
        list(el, '')
        blank()
      } else if (tag === 'li') {
        listItem(el, '-', '')
      } else if (tag === 'pre') {
        blank()
        push('```')
        for (const l of (el.textContent ?? '').replace(/\n$/, '').split('\n')) push(l)
        push('```')
        blank()
      } else if (tag === 'blockquote') {
        const inner: string[] = []
        const saved = lines.splice(0, lines.length)
        walk(el)
        inner.push(...lines.splice(0, lines.length))
        lines.push(...saved)
        blank()
        for (const l of inner) push(l ? `> ${l}` : '>')
        blank()
      } else if (tag === 'hr') {
        blank()
        push('---')
        blank()
      } else if (tag === 'table') {
        table(el)
      } else {
        // p, div та інші: абзац, у якому можуть бути вкладені блоки
        const hasBlock = Array.from(el.children).some((c) => BLOCK.has(c.tagName.toLowerCase()))
        if (hasBlock) walk(el)
        else {
          const t = inline(el).trim()
          if (t) {
            if (tag === 'p') blank()
            for (const part of t.split('\n')) if (part.trim()) push(part.trim())
            if (tag === 'p') blank()
          }
        }
      }
    }
    flush()
  }

  walk(root)
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
