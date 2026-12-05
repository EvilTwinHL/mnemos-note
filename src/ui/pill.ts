// Перемикач із «пігулкою», що плавно переїжджає під вибраний пункт (вигляд у app.css, клас .pilled).
// Вибраний пункт — кнопка з класом on, aria-selected або aria-checked.
export function pill(node: HTMLElement) {
  const SELECTED = ':scope > .on, :scope > [aria-selected="true"], :scope > [aria-checked="true"]'
  function place() {
    const el = node.querySelector<HTMLElement>(SELECTED)
    if (!el || !el.offsetWidth) {
      node.classList.remove('pilled', 'moving')
      return
    }
    // Спершу клас (він міняє відступи контейнера), і лише потім заміри
    const first = !node.classList.contains('pilled')
    if (first) node.classList.add('pilled')
    node.style.setProperty('--px', `${el.offsetLeft}px`)
    node.style.setProperty('--py', `${el.offsetTop}px`)
    node.style.setProperty('--pw', `${el.offsetWidth}px`)
    node.style.setProperty('--ph', `${el.offsetHeight}px`)
    node.style.setProperty('--pr', getComputedStyle(el).borderRadius)
    // Рух вмикається лише після першого розміщення: пігулка не має «прилітати» з кута
    if (first) requestAnimationFrame(() => node.classList.add('moving'))
  }
  const changes = new MutationObserver((list) => {
    // Власні класи самого контейнера не вважаються зміною вибору
    if (list.some((m) => m.target !== node || m.type === 'childList')) place()
  })
  changes.observe(node, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-selected', 'aria-checked'] })
  const size = new ResizeObserver(place)
  size.observe(node)
  place()
  return {
    destroy() {
      changes.disconnect()
      size.disconnect()
    },
  }
}
