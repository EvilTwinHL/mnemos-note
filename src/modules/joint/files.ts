// Фото страв: стискаються на пристрої й зберігаються на сервері синхронізації. Власник і гість надсилають
// їх кожен своїм шляхом, а показ однаковий.
import { toB64 } from '../../core/crdt-core'
import { compress } from '../../core/image'

export interface JointFiles {
  upload(file: Blob): Promise<string>
  /** Адреса для показу (data:), '' якщо фото недоступне */
  url(id: string): Promise<string>
}

type Put = (id: string, mime: string, data: string) => Promise<unknown>
type Get = (id: string) => Promise<{ mime: string; data: string }>

export function jointFiles(put: Put, get: Get): JointFiles {
  const cache = new Map<string, Promise<string>>()
  return {
    async upload(file) {
      const blob = await compress(file)
      const id = `jf-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
      const data = toB64(new Uint8Array(await blob.arrayBuffer()))
      await put(id, blob.type, data)
      cache.set(id, Promise.resolve(`data:${blob.type};base64,${data}`))
      return id
    },
    url(id) {
      let found = cache.get(id)
      if (!found) {
        found = get(id)
          .then((f) => `data:${f.mime};base64,${f.data}`)
          .catch(() => {
            cache.delete(id) // спробуємо наступного разу
            return ''
          })
        cache.set(id, found)
      }
      return found
    },
  }
}
