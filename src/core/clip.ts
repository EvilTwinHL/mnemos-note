// Веб-кліпер без розширення: кнопка-закладка відкриває застосунок з виділеним текстом і адресою сторінки.
// Дані йдуть після «#», тож не потрапляють у запити й журнали сервера. Нічого не зберігається саме:
// відкривається «Швидка нотатка», і рішення за людиною. Без залежностей, щоб перевіряти тестом.

const MAX_TEXT = 20_000

/** Адреса кнопки-закладки для застосунку, що живе за адресою webUrl */
export function bookmarklet(webUrl: string): string {
  const to = webUrl.replace(/#.*$/, '').replace(/['\\\s%]/g, '')
  // cut не лишає половину емодзі наприкінці: на ній encodeURIComponent падає
  return `javascript:(()=>{const cut=(v,n)=>String(v).slice(0,n).replace(/[\\uD800-\\uDBFF]$/,'');const d={t:cut(document.title,200),u:cut(location.href,2000),s:cut(getSelection(),${MAX_TEXT})};window.open('${to}#clip='+encodeURIComponent(JSON.stringify(d)),'_blank','noopener')})()`
}

/** Текст для «Швидкої нотатки» з «#clip=…» або null, якщо це не кліп. Перший рядок стане назвою */
export function parseClip(hash: string): string | null {
  if (!hash.startsWith('#clip=')) return null
  try {
    const d = JSON.parse(decodeURIComponent(hash.slice(6))) as { t?: unknown; u?: unknown; s?: unknown }
    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
    const url = /^https?:\/\/\S+$/i.test(str(d.u, 2000)) ? str(d.u, 2000) : ''
    // Картинки з чужої сторінки не вставляємо: показ нотатки не повинен нічого завантажувати з інтернету
    const clean = (s: string) => s.replace(/!(?=\[)/g, '').replace(/<(?=[a-z/!])/gi, '‹')
    const title = clean(str(d.t, 200)).replace(/\s+/g, ' ').trim() || url.replace(/^https?:\/\//i, '').split('/')[0]
    const quote = clean(str(d.s, MAX_TEXT))
      .replace(/\r\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .split('\n')
      .map((l) => (l.trim() ? `> ${l.trimEnd()}` : '>'))
      .join('\n')
    const body = [quote === '>' ? '' : quote, url].filter(Boolean).join('\n\n')
    return title || body ? [title, body].filter(Boolean).join('\n') : null
  } catch {
    return null
  }
}
