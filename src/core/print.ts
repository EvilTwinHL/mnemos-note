// Експорт нотатки в PDF. На комп'ютері через друк системи (у вікні друку обирають «Зберегти як PDF»).
// На телефонах вікна друку в застосунку немає, тому там створюється файл (core/pdf.ts) і відкривається «Поділитися».
import { confirmBox } from './ask.svelte'
import { imageBlob } from './files'
import { isLockedNote, plainOf } from './lock.svelte'
import { renderMarkdown } from './markdown'
import { app, noteTitle, notify } from './store.svelte'

import { tt } from './i18n'

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

/** Телефон чи планшет (iPad удає з себе Mac, але має дотик) */
export const pdfByFile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Заголовок і HTML нотатки з картинками всередині */
async function renderNote(id: string): Promise<{ title: string; body: HTMLElement } | null> {
  const note = app.notes.find((n) => n.id === id)
  if (!note) return null
  let text = note.text
  if (isLockedNote(note)) {
    const plain = plainOf(note.id)
    if (plain === undefined) throw new Error(tt('Нотатка заблокована паролем: спершу розблокуйте її'))
    text = plain
  }
  // Аудіозаписи й прикріплені файли на папір не переносяться: прибираємо їх разом з підписом
  text = text.replace(/!\[(?:🎙|📎)[^\]]*\]\([^)]*\)/g, '')
  for (const m of [...text.matchAll(/!\[[^\]]*\]\(mn:([A-Za-z0-9_-]+)\)/g)]) {
    const img = await imageBlob(m[1])
    if (img) text = text.split(`(mn:${m[1]})`).join(`(${await dataUrl(img.blob)})`)
  }

  const body = document.createElement('div')
  body.className = 'md'
  // renderMarkdown екранує весь текст, тож HTML із нотатки не виконується
  body.innerHTML = renderMarkdown(text)
  return { title: noteTitle(note), body }
}

async function shareFile(file: File) {
  if (!navigator.canShare?.({ files: [file] })) {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return
  }
  try {
    await navigator.share({ files: [file] })
  } catch (e) {
    const name = (e as Error).name
    // Поки файл створювався, дотик «застарів»: просимо ще один
    if (name === 'NotAllowedError') {
      if (await confirmBox(tt('PDF готовий. Відкрити меню «Поділитися», щоб зберегти чи надіслати його?'), { ok: tt('Відкрити') })) await shareFile(file)
    } else if (name !== 'AbortError') throw e
  }
}

export async function printNote(id: string) {
  const rendered = await renderNote(id)
  if (!rendered) return
  const { title, body } = rendered

  if (pdfByFile()) {
    notify(tt('Створюю PDF…'))
    const { makePdf } = await import('./pdf')
    const blob = await makePdf(title, body)
    const name = title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'note'
    await shareFile(new File([blob], `${name}.pdf`, { type: 'application/pdf' }))
    return
  }

  document.getElementById('print-root')?.remove()
  const root = document.createElement('div')
  root.id = 'print-root'
  const h1 = document.createElement('h1')
  h1.textContent = title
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
