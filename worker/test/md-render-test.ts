import { renderMarkdown } from '../../src/core/markdown'
const html = renderMarkdown('Текст\n\n| Назва | Ціна |\n| ----- | ---- |\n| яблуко | 10 |\n| груша | 12 |\n\nПісля ![x](data:image/png;base64,AAAA) і ![](mn:abc) <b>')
const ok = html.includes('<table>') && html.includes('<th>Назва</th>') && html.includes('<td>груша</td>') && html.includes('<img alt=\"x\"') && html.includes('noimg') && !html.includes('<b>')
console.log(ok ? 'markdown ok' : html)
process.exit(ok ? 0 : 1)
