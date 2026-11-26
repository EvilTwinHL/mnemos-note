// Місце для спливаючого повідомлення: по центру вікна нотатки й над панеллю інструментів, щоб її не закривати.
// Без відкритої нотатки лишається звичайне місце внизу екрана (з CSS).

const GAP = 12

export function toastPlace(node: HTMLElement) {
  const place = () => {
    const bar = [...document.querySelectorAll<HTMLElement>('[role="toolbar"].tbar, [role="toolbar"].pill')].find((el) => el.offsetParent !== null)
    const pane = document.querySelector<HTMLElement>('main.mn')?.getBoundingClientRect() ?? bar?.getBoundingClientRect()
    node.style.left = pane?.width ? `${pane.left}px` : ''
    node.style.right = pane?.width ? `${window.innerWidth - pane.right}px` : ''
    // На телефоні над панеллю ще лежить рядок лічильника слів: стаємо вище за нього
    const tops = [bar, document.querySelector<HTMLElement>('.stl .sch')].filter((el): el is HTMLElement => !!el && el.offsetParent !== null).map((el) => el.getBoundingClientRect().top)
    node.style.bottom = bar ? `${window.innerHeight - Math.min(...tops) + GAP}px` : ''
  }
  place()
  // Панель інструментів з'являється й зникає, а вікно змінює розмір, поки повідомлення на екрані
  const timer = setInterval(place, 200)
  window.addEventListener('resize', place)
  return {
    destroy() {
      clearInterval(timer)
      window.removeEventListener('resize', place)
    },
  }
}
