// Фокус клавіатури у вікнах (aria-modal): під час відкриття переходить у вікно, Tab не виходить за нього,
// після закриття повертається туди, звідки вікно відкрили. Одне місце на всі вікна.

const MODAL = '[aria-modal="true"]'
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[contenteditable="true"],[tabindex]:not([tabindex="-1"])'

const shown = (el: Element) => el.getClientRects().length > 0
const topModal = (): HTMLElement | null => [...document.querySelectorAll<HTMLElement>(MODAL)].filter(shown).at(-1) ?? null

export function initModalFocus(): () => void {
  let current: HTMLElement | null = null
  /** Де був фокус до відкриття першого вікна */
  let opener: HTMLElement | null = null
  let outside: HTMLElement | null = null
  let queued = false

  const check = () => {
    queued = false
    const top = topModal()
    if (top === current) return
    if (top) {
      if (!current) opener = outside
      // Вікно, що саме ставить фокус у своє поле, не чіпаємо
      if (!top.contains(document.activeElement)) {
        top.tabIndex = -1
        top.focus({ preventScroll: true })
      }
    } else if (document.activeElement === document.body && opener?.isConnected) {
      opener.focus({ preventScroll: true })
    }
    current = top
  }
  const schedule = () => {
    if (queued) return
    queued = true
    setTimeout(check, 30)
  }

  const onFocus = (e: FocusEvent) => {
    const t = e.target as HTMLElement
    if (!t.closest(MODAL)) outside = t
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.defaultPrevented) return
    const top = topModal()
    if (!top) return
    const active = document.activeElement as HTMLElement | null
    // Меню, відкрите з вікна, лежить поза ним і керує фокусом саме
    if (active?.closest('[role="menu"],[role="listbox"]')) return
    const items = [...top.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(shown)
    if (!items.length) return e.preventDefault()
    const at = active ? items.indexOf(active) : -1
    const leaving = !active || !top.contains(active) || active === top || (e.shiftKey ? at === 0 : at === items.length - 1)
    if (!leaving) return
    e.preventDefault()
    items[e.shiftKey ? items.length - 1 : 0].focus()
  }

  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { childList: true, subtree: true })
  document.addEventListener('focusin', onFocus)
  window.addEventListener('keydown', onKey)
  schedule()
  return () => {
    observer.disconnect()
    document.removeEventListener('focusin', onFocus)
    window.removeEventListener('keydown', onKey)
  }
}
