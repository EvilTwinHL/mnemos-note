// У Safari на iPhone вміст видно під панеллю адреси лише тоді, коли прокручується сама сторінка,
// а не вікно всередині неї. Тому там на екранах нотаток увімкнено «прокрутку сторінки» (клас docscroll).
// Застосунок з екрана «Додому», Android і комп'ютер лишаються з власною прокруткою.
export function iosBrowser(): boolean {
  try {
    // Ручне ввімкнення для перевірки на комп'ютері
    if (localStorage.getItem('mynote.docscroll') === '1') return true
  } catch {
    /* сховище недоступне */
  }
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches
  return /iP(hone|od|ad)/.test(navigator.userAgent) && !standalone
}

export const docScrolls = (): boolean => document.documentElement.classList.contains('docscroll')
