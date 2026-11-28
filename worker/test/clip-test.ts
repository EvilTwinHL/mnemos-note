// Веб-кліпер: кнопка-закладка передає сторінку в застосунок, а чужий текст не приносить картинок і тегів.
// Запуск: npx tsx worker/test/clip-test.ts
import { bookmarklet, parseClip } from '../../src/core/clip'

let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}

/** Виконує кнопку-закладку на «сторінці» й повертає адресу, яку вона відкрила */
function press(title: string, href: string, selection: string): string {
  let opened = ''
  const code = decodeURIComponent(bookmarklet('https://app.example/').slice('javascript:'.length))
  new Function('document', 'location', 'getSelection', 'window', code)({ title }, { href }, () => selection, { open: (u: string) => (opened = u) })
  return opened
}
const clip = (title: string, href: string, selection: string) => {
  const url = press(title, href, selection)
  return parseClip(url.slice(url.indexOf('#')))
}

check('відкриває застосунок, дані після «#»', press('T', 'https://a.b/?q=1', 'x').startsWith('https://app.example/#clip='))
const full = clip('Стаття\nпро нотатки', 'https://a.b/p?x=1#y', 'перший рядок\r\n\r\n\r\nдругий')
check('назва, цитата, адреса', full === 'Стаття про нотатки\n> перший рядок\n>\n> другий\n\nhttps://a.b/p?x=1#y', full)
check('без виділення: назва й адреса', clip('T', 'https://a.b/', '') === 'T\nhttps://a.b/')
check('без назви: домен', clip('', 'https://a.b/c', '') === 'a.b\nhttps://a.b/c')
const bad = clip('T', 'javascript:alert(1)', '![x](https://spy/p.png) <img src=x>')!
check('картинки, теги й чужі схеми не проходять', !bad.includes('![') && !bad.includes('<img') && !bad.includes('javascript:'), bad)
check('довгий текст із емодзі не ламає кнопку', (clip('T', 'https://a.b/', 'a' + '🙂'.repeat(15_000))?.length ?? 0) > 1000)
check('чужий «#» не кліп', parseClip('#share=abc') === null && parseClip('#clip=%') === null && parseClip('#clip=%7B%7D') === null)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
