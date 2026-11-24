// Перетягування тек у дереві: мишкою (потягнути за рядок) і пальцем (притримати, потім потягнути).
// Відпустити можна на верхню частину рядка (перед ним), нижню (після) або посередині (всередину теки).
import { placeCollection } from '../core/store.svelte'

/** Спільний прапорець: поки тягнемо, довге натискання не має відкривати контекстне меню */
export const dragState = { active: false }

type Zone = 'before' | 'after' | 'into'

export function dragsort(node: HTMLElement, opts: { id: string; draggable?: boolean }) {
  let id = opts.id
  let enabled = opts.draggable !== false
  let sx = 0
  let sy = 0
  let pid = -1
  let kind = 'mouse'
  let armed = false
  let dragging = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let mark: HTMLElement | null = null
  let swallow = false
  let scroller: HTMLElement | null = null
  let lastY = 0
  let raf = 0

  const clearMark = () => {
    mark?.removeAttribute('data-drop')
    mark = null
  }

  const cancelTimer = () => {
    clearTimeout(timer)
    timer = undefined
  }

  const finish = () => {
    cancelTimer()
    cancelAnimationFrame(raf)
    if (dragging) {
      node.classList.remove('dragging')
      document.documentElement.classList.remove('dnd')
      try {
        node.releasePointerCapture(pid)
      } catch {
        /* вже відпущено */
      }
    }
    clearMark()
    dragging = false
    armed = false
    // dragState скидаємо трохи згодом, щоб таймер довгого натискання встиг побачити перетягування
    setTimeout(() => (dragState.active = false), 60)
  }

  const find = (x: number, y: number): { el: HTMLElement; zone: Zone } | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-cid]')
    if (!el || el.dataset.cid === id) return null
    // Не кладемо теку всередину самої себе
    if (node.closest('.tn')?.contains(el)) return null
    const r = el.getBoundingClientRect()
    const k = (y - r.top) / r.height
    const smart = el.dataset.smart === '1'
    const zone: Zone = k < 0.28 ? 'before' : k > 0.72 ? 'after' : smart ? (k < 0.5 ? 'before' : 'after') : 'into'
    return { el, zone }
  }

  const tick = () => {
    if (!dragging) return
    if (scroller) {
      const r = scroller.getBoundingClientRect()
      if (lastY < r.top + 36) scroller.scrollTop -= 8
      else if (lastY > r.bottom - 36) scroller.scrollTop += 8
    }
    raf = requestAnimationFrame(tick)
  }

  const start = () => {
    dragging = true
    dragState.active = true
    swallow = true
    node.classList.add('dragging')
    document.documentElement.classList.add('dnd')
    try {
      node.setPointerCapture(pid)
    } catch {
      /* не критично */
    }
    scroller = (() => {
      for (let p: HTMLElement | null = node.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowY
        if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p
      }
      return null
    })()
    raf = requestAnimationFrame(tick)
  }

  const down = (e: PointerEvent) => {
    if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return
    if ((e.target as HTMLElement).closest('.more,.cv')) return
    kind = e.pointerType
    pid = e.pointerId
    sx = e.clientX
    sy = e.clientY
    swallow = false
    if (kind === 'mouse') armed = true
    else {
      armed = false
      cancelTimer()
      timer = setTimeout(() => {
        armed = true
        navigator.vibrate?.(10)
      }, 300)
    }
  }

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pid) return
    lastY = e.clientY
    const dist = Math.hypot(e.clientX - sx, e.clientY - sy)
    if (!dragging) {
      if (kind === 'mouse') {
        if (e.buttons === 1 && dist > 5) start()
      } else if (armed) {
        if (dist > 4) start()
      } else if (dist > 8) {
        cancelTimer()
      }
      if (!dragging) return
    }
    const hit = find(e.clientX, e.clientY)
    if (mark && mark !== hit?.el) clearMark()
    if (hit) {
      mark = hit.el
      hit.el.setAttribute('data-drop', hit.zone)
    }
  }

  const up = (e: PointerEvent) => {
    if (e.pointerId !== pid) return
    if (dragging) {
      const hit = find(e.clientX, e.clientY)
      if (hit) placeCollection(id, hit.el.dataset.cid!, hit.zone)
    }
    finish()
  }

  const cancel = (e: PointerEvent) => {
    if (e.pointerId === pid) finish()
  }

  // Клік, що йде за відпусканням після перетягування, не має відкривати теку
  const click = (e: MouseEvent) => {
    if (!swallow) return
    swallow = false
    e.preventDefault()
    e.stopPropagation()
  }

  // Поки тягнемо пальцем, список не має прокручуватись
  const touchmove = (e: TouchEvent) => {
    if ((armed || dragging) && e.cancelable) e.preventDefault()
  }

  node.addEventListener('pointerdown', down)
  node.addEventListener('pointermove', move)
  node.addEventListener('pointerup', up)
  node.addEventListener('pointercancel', cancel)
  node.addEventListener('click', click, true)
  node.addEventListener('touchmove', touchmove, { passive: false })

  return {
    update(next: { id: string; draggable?: boolean }) {
      id = next.id
      enabled = next.draggable !== false
    },
    destroy() {
      finish()
      node.removeEventListener('pointerdown', down)
      node.removeEventListener('pointermove', move)
      node.removeEventListener('pointerup', up)
      node.removeEventListener('pointercancel', cancel)
      node.removeEventListener('click', click, true)
      node.removeEventListener('touchmove', touchmove)
    },
  }
}
