// Збереження файла. У Windows-застосунку відкривається вікно «Зберегти як», щоб обрати місце й назву;
// у браузері файл завантажується звичайним способом (куди саме, вирішують налаштування браузера).
import { notify } from './store.svelte'
import { isTauri } from './version'

import { tt } from './i18n'

export async function saveFile(blob: Blob, filename: string) {
  if (isTauri) {
    const [{ save }, { writeFile }] = await Promise.all([import('@tauri-apps/plugin-dialog'), import('@tauri-apps/plugin-fs')])
    const ext = filename.slice(filename.lastIndexOf('.') + 1)
    const path = await save({ defaultPath: filename, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    if (!path) return
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()))
    notify(tt('Файл збережено'))
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
