// Довгий дотик на телефоні: відкриває контекстне меню так само, як правий клік мишкою.
// iPhone не надсилає подію contextmenu при довгому натисканні, тому ловимо його самі.
import { dragState } from './dragsort'

export function longpress(node: HTMLElement, handler: (x: number, y: number) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let sx = 0
  let sy = 0
  let fired = false

  const cancel = () => {
    clearTimeout(timer)
    timer = undefined
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return
    fired = false
    sx = e.clientX
    sy = e.clientY
    cancel()
    timer = setTimeout(() => {
      if (dragState.active) return
      fired = true
      navigator.vibrate?.(12)
      handler(sx, sy)
    }, 480)
  }
  const move = (e: PointerEvent) => {
    if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel()
  }
  // Після довгого натискання клік, що йде за відпусканням пальця, не має відкривати саму нотатку чи теку
  const click = (e: MouseEvent) => {
    if (!fired) return
    fired = false
    e.preventDefault()
    e.stopPropagation()
  }
  const ctx = (e: Event) => {
    if (fired) e.preventDefault()
  }

  node.addEventListener('pointerdown', down)
  node.addEventListener('pointermove', move)
  node.addEventListener('pointerup', cancel)
  node.addEventListener('pointercancel', cancel)
  node.addEventListener('pointerleave', cancel)
  node.addEventListener('click', click, true)
  node.addEventListener('contextmenu', ctx)
  node.style.setProperty('-webkit-touch-callout', 'none')
  // Довгий дотик відкриває меню, а не виділяє текст картки
  node.style.setProperty('-webkit-user-select', 'none')
  node.style.setProperty('user-select', 'none')

  return {
    update(next: (x: number, y: number) => void) {
      handler = next
    },
    destroy() {
      cancel()
      node.removeEventListener('pointerdown', down)
      node.removeEventListener('pointermove', move)
      node.removeEventListener('pointerup', cancel)
      node.removeEventListener('pointercancel', cancel)
      node.removeEventListener('pointerleave', cancel)
      node.removeEventListener('click', click, true)
      node.removeEventListener('contextmenu', ctx)
    },
  }
}
