// Емодзі в PDF: чорно-білий шрифт Noto Emoji (кольорові шрифти PDF-бібліотека не вміє). Шрифт поділений на
// частини за діапазонами символів, тому завантажуються лише ті, що справді трапились у нотатці.
import css from '@fontsource/noto-emoji/400.css?raw'

const urls = import.meta.glob('/node_modules/@fontsource/noto-emoji/files/*-400-normal.woff', { query: '?url', import: 'default', eager: true }) as Record<string, string>

interface Slice {
  font: string
  file: string
  url: string
  ranges: [number, number][]
}

const slices: Slice[] = [...css.matchAll(/url\(\.\/files\/(noto-emoji-(\d+)-400-normal)\.woff2\)[\s\S]*?unicode-range:\s*([^;]+);/g)].map(([, base, n, list]) => ({
  font: `Emoji${n}`,
  file: `${base}.woff`,
  url: urls[`/node_modules/@fontsource/noto-emoji/files/${base}.woff`],
  ranges: list.split(',').map((r) => {
    const [from, to] = r.trim().slice(2).split('-')
    return [parseInt(from, 16), parseInt(to ?? from, 16)]
  }),
}))

const has = (s: Slice, code: number) => s.ranges.some(([a, b]) => code >= a && code <= b)

// Символи нижче U+2000 (©, ®) є в основному шрифті
const IS_EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]|\u{20E3}/u
const isEmoji = (g: string) => g.codePointAt(0)! > 0x2000 && IS_EMOJI.test(g)

export interface Run {
  text: string
  font?: string
}

/** Ділить рядок на звичайний текст і емодзі з потрібною частиною шрифту; used збирає ці частини */
export function emojiRuns(text: string, used: Set<Slice>): Run[] {
  const out: Run[] = []
  let plain = ''
  // Рамка «клавіші» (1️⃣) у шрифті не складається з цифрою: лишаємо саму цифру
  for (const { segment } of new Intl.Segmenter().segment(text.replace(/\u{FE0F}?\u{20E3}/gu, ''))) {
    if (!isEmoji(segment)) {
      plain += segment
      continue
    }
    // Варіантний селектор малюється порожнім квадратом, а на вигляд не впливає
    const glyphs = segment.replace(/\u{FE0F}/gu, '')
    const codes = [...glyphs].map((c) => c.codePointAt(0)!)
    // Складене емодзі беремо цілим, якщо одна частина шрифту знає всі його символи, інакше лише перший
    const whole = slices.find((s) => codes.every((c) => has(s, c)))
    const slice = whole ?? slices.find((s) => has(s, codes[0]))
    if (!slice) continue
    if (plain) out.push({ text: plain })
    plain = ''
    used.add(slice)
    out.push({ text: whole ? glyphs : String.fromCodePoint(codes[0]), font: slice.font })
  }
  if (plain) out.push({ text: plain })
  return out
}

const base64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Завантажує потрібні частини шрифту та описує їх для pdfmake */
export async function emojiFonts(used: Set<Slice>) {
  const files: Record<string, string> = {}
  const fonts: Record<string, Record<'normal' | 'bold' | 'italics' | 'bolditalics', string>> = {}
  await Promise.all(
    [...used].map(async (s) => {
      const res = await fetch(s.url)
      if (!res.ok) throw new Error(String(res.status))
      files[s.file] = base64(await res.arrayBuffer())
      fonts[s.font] = { normal: s.file, bold: s.file, italics: s.file, bolditalics: s.file }
    }),
  )
  return { files, fonts }
}
