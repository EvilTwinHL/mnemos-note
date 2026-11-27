// Перевірка прикріплених файлів у тексті. Запуск: npx tsx worker/test/attach-test.ts
import './uk-env'
import { attachAlt, attachExt, attachName, attachType, isAttachAlt, isNotPicture } from '../../src/core/attach'
import { renderMarkdown, stripMarkdown } from '../../src/core/markdown'
import { mediaName } from '../../src/core/media-names'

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

const taken = new Set<string>()
const pdf = new TextEncoder().encode('%PDF-1.7')
check('своя назва файлу', mediaName('abcdef123456', 'application/octet-stream', pdf, '📎 звіт.pdf', taken) === 'звіт.pdf')
check('двійник отримує номер', mediaName('abcdef999999', 'application/octet-stream', pdf, '📎 Звіт.pdf', taken) === 'Звіт (2).pdf')
check('картинка й запис із розширенням', mediaName('abcdef123456', 'image/webp', pdf, '', taken) === 'image-abcdef12.webp' && mediaName('abcdef123456', 'audio/mp4', pdf, '🎙 0:04', taken) === 'audio-abcdef12.m4a')
check('невідомий файл за вмістом', mediaName('abcdef123456', 'application/octet-stream', pdf, '', taken) === 'file-abcdef12.pdf')
check('шлях у назві не проходить', !mediaName('abcdef123456', 'image/png', pdf, '../../evil', taken).includes('/'))

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
