// Експорт нотатки в PDF через друк системи: у вікні друку обирають «Зберегти як PDF».
// Так не потрібні окремі бібліотеки та шрифти, а текст у PDF лишається текстом.
import { imageBlob } from './files'
import { isLockedNote, plainOf } from './lock.svelte'
import { renderMarkdown } from './markdown'
import { app, noteTitle } from './store.svelte'

import { tt } from './i18n'

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

export async function printNote(id: string) {
  const note = app.notes.find((n) => n.id === id)
  if (!note) return
  let text = note.text
  if (isLockedNote(note)) {
    const plain = plainOf(note.id)
    if (plain === undefined) throw new Error(tt('Нотатка заблокована паролем: спершу розблокуйте її'))
    text = plain
  }
  for (const m of [...text.matchAll(/!\[(?!🎙)[^\]]*\]\(mn:([A-Za-z0-9_-]+)\)/g)]) {
    const img = await imageBlob(m[1])
    if (img) text = text.split(`(mn:${m[1]})`).join(`(${await dataUrl(img.blob)})`)
  }

  document.getElementById('print-root')?.remove()
  const root = document.createElement('div')
  root.id = 'print-root'
  const title = noteTitle(note)
  const h1 = document.createElement('h1')
  h1.textContent = title
  const body = document.createElement('div')
  body.className = 'md'
  // renderMarkdown екранує весь текст, тож HTML із нотатки не виконується
  body.innerHTML = renderMarkdown(text)
  root.append(h1, body)
  document.body.append(root)
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})))

  // Назва сторінки стає назвою PDF-файла
  const before = document.title
  document.title = title
  addEventListener(
    'afterprint',
    () => {
      document.title = before
      root.remove()
    },
    { once: true },
  )
  window.print()
}
