import { plainChars, renderMarkdown } from '../../src/core/markdown'
const html = renderMarkdown('Текст\n\n| Назва | Ціна |\n| ----- | ---- |\n| яблуко | 10 |\n| груша | 12 |\n\nПісля ![x](data:image/png;base64,AAAA) і ![](mn:abc) <b>')
const ok = html.includes('<table>') && html.includes('<th>Назва</th>') && html.includes('<td>груша</td>') && html.includes('<img alt=\"x\"') && html.includes('noimg') && !html.includes('<b>')
// Те, що зберігає редактор: службові записи не мають бути видні, а HTML із них не виконується
const stored = 'a &lt; b &amp; c &gt; d &amp;amp; \\~ \\* не курсив \\*\n\n&nbsp;\n\n&lt;script&gt; `&nbsp; \\*`'
const shown = renderMarkdown(stored)
const entities =
  shown.includes('a &lt; b &amp; c &gt; d &amp;amp; ~ * не курсив *') &&
  shown.includes('<p>&nbsp;</p>') &&
  shown.includes('&lt;script&gt;') &&
  !shown.includes('<em>') &&
  !shown.includes('<script') &&
  shown.includes('<code>&amp;nbsp; \\*</code>') &&
  plainChars('a &lt; b &amp;amp; \\_x\\_') === 'a < b &amp; _x_'
console.log(ok && entities ? 'markdown ok' : html + '\n' + shown)
process.exit(ok && entities ? 0 : 1)
