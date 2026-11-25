import { plainChars, renderMarkdown, stripMarkdown } from '../../src/core/markdown'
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
// Простий текст: без картинок, записів і розмітки, код недоторканий
const plain = stripMarkdown(
  '## Т\n\n![фото](mn:a1)\n\nдо ![x](mn:a2) після\n\n![🎙 0:04](mn:a3)\n\n- [x] A\n- [ ] B\n\nна [[Нотатку]], [сайт](https://a.b) і [https://c.d](https://c.d)\n\n| А | Б |\n| --- | --- |\n| 1 | **2** |\n\n```\n**x** &amp; ![y](z)\n```\n\n&nbsp;',
)
const wanted = 'Т\n\nдо після\n\n☑ A\n☐ B\n\nна Нотатку, сайт (https://a.b) і https://c.d\n\nА\tБ\n1\t2\n\n**x** &amp; ![y](z)'
const text = plain === wanted
if (!text) console.log(JSON.stringify(plain))
console.log(ok && entities && text ? 'markdown ok' : html + '\n' + shown)
process.exit(ok && entities && text ? 0 : 1)
