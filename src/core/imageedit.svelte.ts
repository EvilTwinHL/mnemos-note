// Картинка в нотатці: розмір зберігається в підписі картинки (title) як «w50» (відсотків від ширини тексту),
// а вікно дій відкривається дотиком до картинки.
export const imageEdit = $state({ open: false, src: '', alt: '', size: 0 })

/** Розмір у відсотках з підпису картинки; 0: без розміру (за замовчуванням) */
export function sizeOf(title: unknown): number {
  const m = /^w(\d{1,3})$/.exec(String(title ?? ''))
  const n = m ? Number(m[1]) : 0
  return n >= 10 && n <= 100 ? n : 0
}

export const titleOf = (size: number): string | null => (size ? `w${Math.min(100, Math.max(10, Math.round(size)))}` : null)

export function openImageEdit(src: string, alt: string, title: unknown) {
  imageEdit.src = src
  imageEdit.alt = alt
  imageEdit.size = sizeOf(title)
  imageEdit.open = true
}
