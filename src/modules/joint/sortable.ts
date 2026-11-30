// Перетягування рядків за ручку: мишею й пальцем. Рядки позначені data-row, ручка data-handle;
// без миші ручку можна рухати стрілками вгору й вниз.
export function sortable(list: HTMLElement, move: (from: number, to: number) => void) {
  let onMove = move
  let drag: { row: HTMLElement; rows: HTMLElement[]; from: number; to: number; y: number; id: number } | null = null

  const rowsOf = () => [...list.querySelectorAll<HTMLElement>(':scope > [data-row]')]
  const clear = () => {
    for (const r of drag?.rows ?? []) {
      r.style.transform = ''
      r.style.boxShadow = ''
      r.style.position = ''
      r.style.zIndex = ''
      r.style.background = ''
    }
  }

  function down(e: PointerEvent) {
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]')
    const row = handle?.closest<HTMLElement>('[data-row]')
    if (!handle || !row || e.button > 0) return
    const rows = rowsOf()
    const from = rows.indexOf(row)
    if (from < 0) return
    e.preventDefault()
    handle.setPointerCapture(e.pointerId)
    drag = { row, rows, from, to: from, y: e.clientY, id: e.pointerId }
    Object.assign(row.style, { position: 'relative', zIndex: '2', background: 'var(--fl2)', boxShadow: 'var(--sh)' })
  }

  function moving(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const { row, rows, from } = drag
    const dy = e.clientY - drag.y
    // Місце вставки: скільки інших рядків своєю серединою вище за середину того, що тягнемо
    const own = row.getBoundingClientRect()
    const middle = own.top + own.height / 2 - (Number(/-?[\d.]+(?=px\)$)/.exec(row.style.transform)?.[0]) || 0) + dy
    let to = 0
    rows.forEach((r, i) => {
      if (i === from) return
      const box = r.getBoundingClientRect()
      const shifted = Number(/-?[\d.]+(?=px\)$)/.exec(r.style.transform)?.[0]) || 0
      if (box.top - shifted + box.height / 2 < middle) to++
    })
    drag.to = to
    rows.forEach((r, i) => {
      if (i === from) return
      const step = i > from && i <= to ? -own.height : i < from && i >= to ? own.height : 0
      r.style.transform = step ? `translateY(${step}px)` : ''
    })
    row.style.transform = `translateY(${dy}px)`
  }

  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const { from, to } = drag
    clear()
    drag = null
    if (e.type === 'pointerup' && from !== to) onMove(from, to)
  }

  function key(e: KeyboardEvent) {
    const handle = (e.target as HTMLElement).closest('[data-handle]')
    if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    const rows = rowsOf()
    const from = rows.indexOf(handle.closest<HTMLElement>('[data-row]')!)
    const to = from + (e.key === 'ArrowUp' ? -1 : 1)
    e.preventDefault()
    if (from >= 0 && to >= 0 && to < rows.length) onMove(from, to)
  }

  list.addEventListener('pointerdown', down)
  list.addEventListener('pointermove', moving)
  list.addEventListener('pointerup', up)
  list.addEventListener('pointercancel', up)
  list.addEventListener('keydown', key)
  return {
    update: (next: (from: number, to: number) => void) => void (onMove = next),
    destroy() {
      list.removeEventListener('pointerdown', down)
      list.removeEventListener('pointermove', moving)
      list.removeEventListener('pointerup', up)
      list.removeEventListener('pointercancel', up)
      list.removeEventListener('keydown', key)
    },
  }
}
