// Показ тексту нотатки не повинен давати жодного тега чи атрибута, крім дозволених, хай що написано в тексті
// (посилання «Поділитися» показує чужий текст). Запуск: npx tsx worker/test/md-safety-test.ts
import { renderMarkdown } from '../../src/core/markdown'

const TAGS: Record<string, string[]> = {
  p: [], h1: [], h2: [], h3: [], h4: [], h5: [], h6: [], hr: [], br: [], ul: [], ol: [], strong: [], em: [], del: [], code: [], pre: [], blockquote: [], table: [], thead: [], tbody: [], tr: [], th: [], td: [],
  li: ['class'], span: ['class'], a: ['href', 'class', 'data-link', 'target', 'rel'], img: ['alt', 'src'], audio: ['controls', 'src'], input: ['type', 'data-line', 'checked'],
}

/** Перша недозволена річ у HTML або порожньо. Розбирає теги так само, як браузер: з урахуванням лапок */
function problem(html: string): string {
  for (let i = html.indexOf('<'); i >= 0; i = html.indexOf('<', i)) {
    const tag = /^<\/?([a-z][a-z0-9]*)/.exec(html.slice(i))
    if (!tag || !(tag[1] in TAGS)) return html.slice(i, i + 80)
    let rest = html.slice(i + tag[0].length)
    for (;;) {
      const attr = /^\s+([^\s"'>\/=]+)(?:="([^"]*)")?/.exec(rest)
      if (!attr) break
      if (!TAGS[tag[1]].includes(attr[1])) return `${tag[1]} ${attr[1]}`
      if ((attr[1] === 'href' || attr[1] === 'src') && !/^(#|https?:\/\/|mailto:|data:(image|audio)\/)/.test(attr[2] ?? '')) return `${attr[1]}=${attr[2]}`
      rest = rest.slice(attr[0].length)
    }
    if (rest[0] !== '>') return html.slice(i, i + 80)
    i = html.length - rest.length + 1
  }
  return ''
}

let failed = 0
const check = (input: string) => {
  const bad = problem(renderMarkdown(input))
  if (bad && failed++ < 5) console.log('FAIL', JSON.stringify(input), '\n   ', bad)
}

const URL = 'https://a/onmouseover=x=1//'
for (const c of [
  `![x ${URL}](data:image/png;base64,AAAA)`,
  `[[a ${URL}]]`,
  `[[![b ${URL}](data:image/png;base64,AAAA)]]`,
  `[[ ${URL} ]] [t ${URL}](https://e.com)`,
  `![📎 ${URL}](mn:abc)`,
  `[a](https://e.com/\`x\`"onclick=1)`,
  `https://e.com/[[x]]`,
  `<img src=x onerror=1> <script>1</script>`,
  `![" onerror="x](data:image/png;base64,AAAA)`,
  `[x](javascript:alert) [y](data:text/html,1)`,
  `\u00020\u0002 \u00000\u0000 \u00010\u0001`,
])
  check(c)

// Випадкові суміші шматків розмітки (з постійним зерном, щоб запуск повторювався)
const PIECES = ['[', ']', '(', ')', '[[', ']]', '!', '`', '*', '**', '~~', '|', '\\', ' ', ' ', '\n', '#', '>', '- ', '[x] ', '"', "'", '<', '&', '&amp;', '=', '/', 'https://a.b/', 'mailto:a@b', 'mn:abc', 'data:image/png;base64,AA', 'onerror=1', 'missing', '📎', '🎙', 'text', '--- ', '```']
let seed = 7
const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n
for (let i = 0; i < 40_000; i++) check(Array.from({ length: 2 + next(24) }, () => PIECES[next(PIECES.length)]).join(''))

console.log(failed ? `\nПровалено: ${failed}` : 'Усе гаразд: лише дозволені теги й атрибути')
process.exit(failed ? 1 : 0)
