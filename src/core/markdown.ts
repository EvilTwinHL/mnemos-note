// Невеликий і безпечний рендер Markdown для режиму перегляду.
// Весь текст спершу екранується, тому HTML із нотаток не виконується.

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Редактор зберігає деякі знаки службово: «&lt;», «&amp;», порожній рядок як «&nbsp;», а «*» чи «_» як «\*», «\_»
const ESCAPED = /\\([\\`*_{}[\]()#+\-.!|~>])/g
const ENTITIES: Record<string, string> = { nbsp: '\u00a0', lt: '<', gt: '>', amp: '&', quot: '"' }

/** Повертає знаки такими, як їх набрали (для простого тексту, Word і коротких описів) */
export const plainChars = (s: string): string => s.replace(/\\([\\`*_{}[\]()#+\-.!|~>])|&(nbsp|lt|gt|amp|quot);/g, (_, ch: string | undefined, name: string) => ch ?? ENTITIES[name])

export function inline(raw: string): string {
  // Службові знаки нижче позначають сховані шматки: у самому тексті їх бути не повинно
  let s = esc(raw.replace(/[\u0000-\u0002]/g, ''))
  const codes: string[] = []
  s = s.replace(/`([^`]+)`/g, (_, c: string) => {
    codes.push(c)
    return `\u0000${codes.length - 1}\u0000`
  })
  // Екрановані знаки ховаємо, щоб вони не стали форматуванням, а службові записи повертаємо знаками
  const kept: string[] = []
  s = s.replace(ESCAPED, (_, c: string) => `\u0001${kept.push(c) - 1}\u0001`)
  s = s.replace(/&amp;(nbsp|lt|gt|amp|quot);/g, '&$1;')

  // Готові теги ховаються одразу: наступні правила бачать лише текст і не можуть щось дописати всередину тега.
  // Інакше адреса в підписі картинки чи посилання на нотатку «розривала» б атрибут і ставала кодом
  const tags: string[] = []
  const hold = (html: string) => `\u0002${tags.push(html) - 1}\u0002`
  /** Значення атрибута: сховані теги в нього не потрапляють */
  const attr = (v: string) => v.replace(/\u0002\d+\u0002/g, '')
  const link = (href: string, extra = ' target="_blank" rel="noopener noreferrer"') => hold(`<a href="${attr(href)}"${extra}>`)
  const end = () => hold('</a>')

  // Аудіозаписи й картинки: лише вбудовані (data:), інших адрес не підставляємо
  s = s.replace(/!\[([^\]]*)\]\((data:audio\/(?:webm|ogg|mp4);base64,[A-Za-z0-9+/=]+)\)/g, (_, alt: string, src: string) => `${alt} ${hold(`<audio controls src="${src}"></audio>`)}`)
  s = s.replace(/!\[([^\]]*)\]\((data:image\/(?:webp|jpeg|png|gif);base64,[A-Za-z0-9+/=]+)\)/g, (_, alt: string, src: string) => hold(`<img alt="${attr(alt)}" src="${src}">`))
  s = s.replace(/!\[((?:🎙|📎)[^\]]*)\]\((?:mn:[^)]*|missing)\)/g, (_, alt: string) => `${hold('<span class="noimg">')}${alt}${hold('</span>')}`)
  s = s.replace(/!\[([^\]]*)\]\((?:mn:[^)]*|missing)\)/g, () => hold('<span class="noimg">[картинка]</span>'))
  // Внутрішні посилання на нотатки: [[Назва]]
  s = s.replace(/\[\[([^\]\n]+)\]\]/g, (_, name: string) => `${link('#', ` class="wikilink" data-link="${attr(name)}"`)}${name}${end()}`)
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)\u0002]+|mailto:[^\s)\u0002]+)\)/g, (_, label: string, href: string) => `${link(href)}${label}${end()}`)
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)\u0002]+)/g, (_, before: string, href: string) => `${before}${link(href)}${href}${end()}`)
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>')
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
  // Спершу теги (у них можуть бути сховані шматки тексту), потім екрановані знаки й код
  while (/\u0002\d+\u0002/.test(s)) s = s.replace(/\u0002(\d+)\u0002/g, (_, i: string) => tags[Number(i)])
  s = s.replace(/\u0001(\d+)\u0001/g, (_, i: string) => kept[Number(i)])
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `<code>${codes[Number(i)]}</code>`)
  return s
}

const reFence = /^```/
const reHeading = /^(#{1,6})\s+(.*)$/
const reHr = /^\s*([-*_])\1{2,}\s*$/
const reQuote = /^>\s?/
const reList = /^\s*([-*+]|\d+\.)\s+/
const reTask = /^\[([ xX])\]\s+(.*)$/
const reTableSep = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

function isBlockStart(line: string): boolean {
  return reFence.test(line) || reHeading.test(line) || reHr.test(line) || reQuote.test(line) || reList.test(line)
}

interface ListItem {
  indent: number
  ordered: boolean
  text: string
  line: number
}

/** Список із вкладеністю: пункт із більшим відступом стає підсписком попереднього */
function renderList(items: ListItem[]): string {
  let k = 0
  const level = (indent: number): string => {
    const tag = items[k].ordered ? 'ol' : 'ul'
    const li: string[] = []
    while (k < items.length && items[k].indent >= indent) {
      const { text, line, indent: own } = items[k++]
      const t = reTask.exec(text)
      const body = t ? `<input type="checkbox" data-line="${line}"${t[1] !== ' ' ? ' checked' : ''}> <span>${inline(t[2])}</span>` : inline(text)
      const nested = k < items.length && items[k].indent > own ? level(items[k].indent) : ''
      li.push(`<li${t ? ' class="task"' : ''}>${body}${nested}</li>`)
    }
    return `<${tag}>${li.join('')}</${tag}>`
  }
  let html = ''
  while (k < items.length) html += level(items[k].indent)
  return html
}

/** Номери рядків у чекбоксах (data-line) відповідають рядкам тексту після заміни \r\n на \n */
export function renderMarkdown(src: string): string {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]

    if (reFence.test(line)) {
      const buf: string[] = []
      i++
      while (i < lines.length && !reFence.test(lines[i])) buf.push(lines[i++])
      i++
      out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`)
      continue
    }

    const h = reHeading.exec(line)
    if (h) {
      const n = h[1].length
      out.push(`<h${n}>${inline(h[2])}</h${n}>`)
      i++
      continue
    }

    if (reHr.test(line)) {
      out.push('<hr>')
      i++
      continue
    }

    if (reQuote.test(line)) {
      const buf: string[] = []
      while (i < lines.length && reQuote.test(lines[i])) buf.push(lines[i++].replace(reQuote, ''))
      out.push(`<blockquote>${inline(buf.join('\n')).replace(/\n/g, '<br>')}</blockquote>`)
      continue
    }

    if (reList.test(line)) {
      const items: ListItem[] = []
      while (i < lines.length && reList.test(lines[i])) {
        const indent = /^\s*/.exec(lines[i])![0].replace(/\t/g, '    ').length
        items.push({ indent, ordered: /^\s*\d+\./.test(lines[i]), text: lines[i].replace(reList, ''), line: i })
        i++
      }
      out.push(renderList(items))
      continue
    }

    if (!line.trim()) {
      i++
      continue
    }

    // Таблиця: рядок із | і далі рядок-роздільник ---
    if (line.includes('|') && i + 1 < lines.length && reTableSep.test(lines[i + 1])) {
      const head = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]))
      const th = head.map((c) => `<th>${inline(c)}</th>`).join('')
      const body = rows.map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] ?? '')}</td>`).join('')}</tr>`).join('')
      out.push(`<table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`)
      continue
    }

    const buf: string[] = []
    while (i < lines.length && lines[i].trim() && (buf.length === 0 || (!isBlockStart(lines[i]) && !(lines[i].includes('|') && reTableSep.test(lines[i + 1] ?? ''))))) {
      buf.push(lines[i++])
    }
    out.push(`<p>${inline(buf.join('\n')).replace(/\n/g, '<br>')}</p>`)
  }
  return out.join('\n')
}

/** Перемикає чекбокс у вихідному тексті за номером рядка */
export function toggleTask(text: string, line: number): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  if (line < 0 || line >= lines.length) return text
  lines[line] = lines[line].replace(/\[([ xX])\]/, (_, c: string) => (c === ' ' ? '[x]' : '[ ]'))
  return lines.join('\n')
}

/**
 * Простий текст для TXT і «Копіювати без форматування»: без розмітки й без того, чого в тексті не показати
 * (картинки, аудіозаписи). Вміст коду лишається як є.
 */
export function stripMarkdown(text: string): string {
  const code: string[] = []
  const keep = (s: string) => `\u0002${code.push(s) - 1}\u0002`
  const stripped = text
    .replace(/\r\n?/g, '\n')
    .replace(/^```[^\n]*\n([\s\S]*?)\n?^```[^\n]*$/gm, (_, body: string) => keep(body))
    .replace(/`([^`\n]+)`/g, (_, body: string) => keep(body))
    // Картинки й записи: разом із рядком, якщо вони в ньому самі, і разом із пробілом перед ними
    .replace(/^[ \t]*!\[[^\]]*\]\([^)]*\)[ \t]*$/gm, '')
    .replace(/[ \t]?!\[[^\]]*\]\([^)]*\)/g, '')
    // Таблиця: рядок-роздільник зайвий, клітинки через табуляцію
    .replace(/^\|[ \t:|-]*-{3,}[ \t:|-]*\n?/gm, '')
    .replace(/^\|(.*)\|[ \t]*$/gm, (_, row: string) => row.split('|').map((c) => c.trim()).join('\t'))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^([ \t]*)[-*+]\s+\[ \]\s*/gm, '$1☐ ')
    .replace(/^([ \t]*)[-*+]\s+\[[xX]\]\s*/gm, '$1☑ ')
    .replace(/\[\[([^\]\n]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => (label === url ? url : `${label} (${url})`))
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/(^|[^*\\])\*([^*\s][^*]*)\*/g, '$1$2')
  return plainChars(stripped)
    .replace(/[ \t\u00a0]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .replace(/\u0002(\d+)\u0002/g, (_, i: string) => code[Number(i)])
}
