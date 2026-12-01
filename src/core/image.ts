// Стиснення картинки перед збереженням. Без залежностей від блокнота: нею користується і сторінка за посиланням.
import { tt } from './i18n'

const MAX_SIDE = 1600
export const MAX_IMAGE_BYTES = 1_000_000

/** Зменшує картинку й перекодовує у WebP (або JPEG), поки вона не стане меншою за ~1 МБ */
export async function compress(blob: Blob): Promise<Blob> {
  // GIF з анімацією не чіпаємо, якщо він малий
  if (blob.type === 'image/gif' && blob.size <= MAX_IMAGE_BYTES) return blob
  const bmp = await createImageBitmap(blob)
  let side = MAX_SIDE
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) break
    ctx.drawImage(bmp, 0, 0, w, h)
    const quality = attempt < 2 ? 0.84 : 0.7
    const out =
      (await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', quality))) ??
      (await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality)))
    if (out && out.size <= MAX_IMAGE_BYTES) {
      bmp.close()
      return out
    }
    side = Math.round(side * 0.75)
  }
  bmp.close()
  throw new Error(tt('Картинка завелика навіть після стиснення'))
}
