// Перестановка значків у ряду перетягуванням. Короткий клік лишається кліком; з клавіатури Alt + стрілки.
// Переставляються лише елементи з атрибутом data-drag.
export function dragRow(row: HTMLElement, move: (from: number, to: number) => void) {
  let onMove = move
  let drag: { el: HTMLElement; items: HTMLElement[]; boxes: DOMRect[]; from: number; to: number; x: number; id: number; live: boolean } | null = null

  const itemsOf = () => [...row.querySelectorAll<HTMLElement>(':scope > [data-drag]')]

  function down(e: PointerEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-drag]')
    if (!el || e.button > 0) return
    const items = itemsOf()
    const from = items.indexOf(el)
    if (from < 0 || items.length < 2) return
    drag = { el, items, boxes: items.map((i) => i.getBoundingClientRect()), from, to: from, x: e.clientX, id: e.pointerId, live: false }
  }

  function moving(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const { el, items, boxes, from } = drag
    const raw = e.clientX - drag.x
    if (!drag.live) {
      if (Math.abs(raw) < 5) return
      drag.live = true
      el.setPointerCapture(e.pointerId)
      el.classList.add('dragged')
      for (const i of items) i.style.transition = i === el ? 'none' : 'transform var(--slow) var(--ease)'
    }
    const last = boxes.length - 1
    const dx = Math.max(boxes[0].left - boxes[from].left, Math.min(raw, boxes[last].left - boxes[from].left))
    const middle = boxes[from].left + boxes[from].width / 2 + dx
    let to = 0
    boxes.forEach((b, i) => {
      if (i !== from && (i < from ? middle > b.right : middle >= b.left)) to++
    })
    drag.to = to
    const step = last ? (boxes[last].left - boxes[0].left) / last : 0
    items.forEach((i, n) => {
      const shift = n === from ? dx : n > from && n <= to ? -step : n < from && n >= to ? step : 0
      i.style.transform = n === from ? `translateX(${shift}px) scale(1.08)` : shift ? `translateX(${shift}px)` : ''
    })
  }

  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const { el, items, from, to, live } = drag
    drag = null
    if (!live) return
    el.classList.remove('dragged')
    for (const i of items) {
      i.style.transition = 'none'
      i.style.transform = ''
    }
    if (e.type === 'pointerup' && from !== to) onMove(from, to)
    requestAnimationFrame(() => items.forEach((i) => (i.style.transition = '')))
    // Відпускання після перетягування не повинно відкривати інструмент
    const swallow = (c: Event) => {
      c.stopPropagation()
      c.preventDefault()
    }
    row.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => row.removeEventListener('click', swallow, { capture: true }), 50)
  }

  function key(e: KeyboardEvent) {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-drag]')
    if (!el) return
    const items = itemsOf()
    const from = items.indexOf(el)
    const to = from + (e.key === 'ArrowLeft' ? -1 : 1)
    e.preventDefault()
    e.stopPropagation()
    if (from >= 0 && to >= 0 && to < items.length) {
      onMove(from, to)
      requestAnimationFrame(() => el.focus())
    }
  }

  row.addEventListener('pointerdown', down)
  row.addEventListener('pointermove', moving)
  row.addEventListener('pointerup', up)
  row.addEventListener('pointercancel', up)
  row.addEventListener('keydown', key)
  return {
    update: (next: (from: number, to: number) => void) => void (onMove = next),
    destroy() {
      row.removeEventListener('pointerdown', down)
      row.removeEventListener('pointermove', moving)
      row.removeEventListener('pointerup', up)
      row.removeEventListener('pointercancel', up)
      row.removeEventListener('keydown', key)
    },
  }
}
