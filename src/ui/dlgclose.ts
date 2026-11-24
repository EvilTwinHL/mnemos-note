import { tt } from '../core/i18n'
// Кнопка «Закрити» для вспливаючих вікон: нерухома (не прокручується разом із вмістом), діє як клік по затемненню
export function dlgx(node: HTMLElement) {
  const prev = node.previousElementSibling
  const scrim = (prev?.classList.contains('scrim') ? prev : node.closest('.scrim')) as HTMLElement | null
  const wrap = document.createElement('div')
  wrap.className = 'dlgx'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'dlgx-b'
  btn.title = tt('Закрити')
  btn.setAttribute('aria-label', tt('Закрити'))
  btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  btn.onclick = (e) => {
    e.stopPropagation()
    if (scrim) scrim.click()
    else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  }
  wrap.appendChild(btn)
  node.prepend(wrap)
  node.classList.add('has-x')
  return {
    destroy() {
      wrap.remove()
    },
  }
}