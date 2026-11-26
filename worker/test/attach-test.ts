// Перевірка прикріплених файлів у тексті. Запуск: npx tsx worker/test/attach-test.ts
import './uk-env'
import { attachAlt, attachExt, attachName, attachType, isAttachAlt, isNotPicture } from '../../src/core/attach'
import { renderMarkdown, stripMarkdown } from '../../src/core/markdown'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}

const alt = attachAlt('звіт [1]|`а`.PDF')
check('підпис без знаків Markdown', alt === '📎 звіт _1___а_.PDF', alt)
check('назва з підпису', attachName(alt) === 'звіт _1___а_.PDF')
check('розширення', attachExt('a.b.PDF') === 'pdf' && attachExt('Makefile') === 'bin')
check('тип для «Поділитися»', attachType('a.pdf') === 'application/pdf' && attachType('a.xyz') === 'application/octet-stream')
check('файл і запис не картинки', isAttachAlt(alt) && isNotPicture('🎙 0:04') && !isNotPicture('фото'))
const html = renderMarkdown(`![${attachAlt('<b>.txt')}](mn:abcdef12)`)
check('у перегляді лише назва', html.includes('📎 _b_.txt') && !html.includes('<b>') && !html.includes('mn:'), html)
check('у TXT файла немає', stripMarkdown('до\n\n![📎 a.zip](mn:abcdef12)\n\nпісля') === 'до\n\nпісля')

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
