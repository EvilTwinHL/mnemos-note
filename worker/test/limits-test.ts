// Перевірка правил лімітів. Запуск: npx tsx worker/test/limits-test.ts
import { defaultLimits, full, kindOfMime, withOverrides, type Used } from '../src/limits'

let failed = 0
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}

const MB = 1_000_000
const used: Used = { count: 10, notes: 2 * MB, images: 5 * MB, files: 0, audio: 1 * MB, encrypted: 0 }
const limits = defaultLimits({ LIMIT_NOTES_MB: '20', LIMIT_IMAGES_MB: '5', LIMIT_FILES_MB: '5', LIMIT_AUDIO_MB: 'x', QUOTA_NOTES: '5000' })
check('значення сервера; нерозбірливе = без обмеження', limits.notes === 20 && limits.audio === 0 && limits.count === 5000)
check('повний лише свій вид', full('images', used, limits) && !full('files', used, limits) && !full('notes', used, limits) && !full('audio', used, limits))
check('кількість нотаток', full('notes', used, { ...limits, count: 10 }))
check('загальний ліміт зупиняє все', full('files', used, limits, 8) && !full('files', used, limits, 9))
check('зашифровані: разом, коли обмежені всі', !full('encrypted', used, limits) && full('encrypted', used, { ...limits, images: 2, files: 2, audio: 2 }))
const own = withOverrides(limits, '{"images":100,"count":0,"files":-4,"extra":1}')
check('зміни адміністратора', own.images === 100 && own.count === 0 && own.files === 0 && own.notes === 20 && !('extra' in own))
check('зіпсоване налаштування не міняє нічого', withOverrides(limits, '{') === limits)
check('вид за типом', kindOfMime('image/webp') === 'images' && kindOfMime('audio/mp4') === 'audio' && kindOfMime('application/octet-stream') === 'files' && kindOfMime('application/x-mnemos-enc') === 'encrypted')

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
