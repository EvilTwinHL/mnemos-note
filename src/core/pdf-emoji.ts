// Кольорові емодзі в PDF. Бібліотека кольорових шрифтів не вміє, тому на місці кожного емодзі лишаємо
// проміжок завширшки з літеру, а замість літери малюємо картинку із системним емодзі (на iPhone від Apple).
// Решта тексту лишається текстом: його можна виділяти й шукати.

// Символи нижче U+2000 (©, ®) є в основному шрифті
const IS_EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]|\u{20E3}/u
const isEmoji = (g: string) => g.codePointAt(0)! > 0x2000 ? IS_EMOJI.test(g) : g.includes('\u{20E3}')

const SIZE = 96

function picture(emoji: string): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const g = canvas.getContext('2d')!
  g.font = `${SIZE * 0.82}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#000'
  g.fillText(emoji, SIZE / 2, SIZE * 0.54)
  return canvas.toDataURL('image/png')
}

export interface Run {
  text: string
  color?: string
}

/** Емодзі одного документа: кожне різне отримує службовий «колір», за яким його впізнають під час малювання */
export class EmojiSet {
  private colors = new Map<string, string>()
  readonly images = new Map<string, string>()

  private color(emoji: string): string {
    let color = this.colors.get(emoji)
    if (!color) {
      color = '#fd' + this.colors.size.toString(16).padStart(4, '0')
      this.colors.set(emoji, color)
      this.images.set(color, picture(emoji))
    }
    return color
  }

  /** Ділить рядок на звичайний текст і місця для емодзі */
  runs(text: string): Run[] {
    const out: Run[] = []
    let plain = ''
    for (const { segment } of new Intl.Segmenter().segment(text)) {
      if (!isEmoji(segment)) {
        plain += segment
        continue
      }
      if (plain) out.push({ text: plain })
      plain = ''
      out.push({ text: 'W', color: this.color(segment) })
    }
    if (plain) out.push({ text: plain })
    return out
  }
}

type Doc = Record<string, (...args: never[]) => unknown> & { emojiNow?: string }

/**
 * Підміняє малювання тексту в документі бібліотеки: коли колір службовий, замість літери ставиться картинка.
 * Повертає функцію, що повертає все як було.
 */
export function drawEmoji(prototype: object, images: Map<string, string>): () => void {
  const proto = prototype as Doc
  const own = { fill: Object.getOwnPropertyDescriptor(proto, 'fill'), text: Object.getOwnPropertyDescriptor(proto, 'text') }
  const { fill, text } = proto as unknown as {
    fill: (this: Doc, ...a: unknown[]) => unknown
    text: (this: Doc, ...a: unknown[]) => unknown
  }
  Object.assign(proto, {
    fill(this: Doc, ...args: unknown[]) {
      this.emojiNow = typeof args[0] === 'string' ? images.get(args[0]) : undefined
      return fill.apply(this, args)
    },
    text(this: Doc, str: string, x: number, y: number, options?: unknown) {
      if (!this.emojiNow) return text.call(this, str, x, y, options)
      const d = this as unknown as { widthOfString(s: string): number; image(src: string, x: number, y: number, o: object): unknown }
      const size = d.widthOfString(str)
      d.image(this.emojiNow, x, y, { width: size, height: size })
      return this
    },
  })
  return () => {
    for (const key of ['fill', 'text'] as const) {
      const was = own[key]
      if (was) Object.defineProperty(proto, key, was)
      else delete (proto as Record<string, unknown>)[key]
    }
  }
}
