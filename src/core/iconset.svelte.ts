// Набір значків для тек: емодзі (як є) і вбудовані монохромні значки Lucide (рядок `l:Назва`).
// Обидва набори великі, тому вантажаться окремими шматками лише тоді, коли справді потрібні.
import type { IconNode } from 'lucide'

import { lang } from './i18n'
export type EmojiGroup = { name: string; items: [string, string][] }

let lucide = $state<Record<string, IconNode> | null>(null)
let loading: Promise<void> | null = null

/** Значки Lucide за назвою (null, поки не завантажено) */
export const lucideIcons = (): Record<string, IconNode> | null => lucide

export function ensureLucide(): Promise<void> {
  loading ??= import('lucide').then((m) => {
    lucide = m.icons as unknown as Record<string, IconNode>
  })
  return loading
}

let emoji: Promise<EmojiGroup[]> | null = null
export function loadEmoji(): Promise<EmojiGroup[]> {
  emoji ??= (lang === 'en' ? import('../assets/emoji-en.json') : import('../assets/emoji.json')).then((m) => withoutMissingGlyphs(m.default as unknown as EmojiGroup[]))
  return emoji
}

/**
 * Емодзі новіші за шрифт пристрою малюються чорною рамкою. Порівнюємо кожен із «порожнім» символом, який шрифт
 * теж не знає: якщо малюнок той самий, смайла в шрифті немає, і в списку його не показуємо.
 */
/**
 * Emoji 18: цього набору ще немає у шрифті жодного iPhone чи Mac, але Safari малює їх порожньою рамкою так, що
 * програмна перевірка її не бачить. Тому на пристроях Apple їх ховаємо за списком (коли система їх отримає,
 * список можна порожнім).
 */
const EMOJI_18 = ['🫫', '🫹', '🫺', '🫌', '🫝', '🛙', '🪋', '🪌', '🪍']
const isApple = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)

async function withoutMissingGlyphs(groups: EmojiGroup[]): Promise<EmojiGroup[]> {
  if (isApple()) groups = groups.map((g) => ({ ...g, items: g.items.filter(([e]) => !EMOJI_18.includes(e)) }))
  try {
    await document.fonts?.load("24px 'Noto Color Emoji'", '😀')
    const c = document.createElement('canvas')
    c.width = c.height = 40
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return groups
    const draw = (s: string) => {
      ctx.clearRect(0, 0, 40, 40)
      ctx.fillStyle = '#000'
      ctx.font = "28px 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"
      ctx.textBaseline = 'top'
      ctx.fillText(s, 2, 2)
      return ctx.getImageData(0, 0, 40, 40).data
    }
    // Різні пристрої малюють «немає в шрифті» по-різному, тож порівнюємо одразу з кількома невідомими символами
    const refs = [0x10fffd, 0x1faff, 0x1fa7d, 0xe0001].map((c) => draw(String.fromCodePoint(c)).join(','))
    // Найнадійніше: найновіші смайли зі списку. Якщо пристрій їх не знає, усі вони малюються однією й тією ж рамкою,
    // і цю картинку ховаємо скрізь. Якщо знає, усі різні, і нічого не ховаємо.
    const newest = groups
      .flatMap((g) => g.items.map(([e]) => e))
      .filter((e) => [...e].length === 1 && (e.codePointAt(0) ?? 0) >= 0x1f300)
      .sort((a, b) => (b.codePointAt(0) ?? 0) - (a.codePointAt(0) ?? 0))
      .slice(0, 8)
    const seen = new Map<string, number>()
    for (const e of newest) {
      const k = draw(e).join(',')
      seen.set(k, (seen.get(k) ?? 0) + 1)
    }
    for (const [k, n] of seen) if (n >= 2) refs.push(k)
    // Друга перевірка: заглушка — чорно-біла прямокутна рамка з порожнім центром, а справжній смайл не такий
    const isTofu = (d: Uint8ClampedArray) => {
      const on = (x: number, y: number) => d[(y * 40 + x) * 4 + 3] >= 40
      let x0 = 40, x1 = -1, y0 = 40, y1 = -1
      for (let y = 0; y < 40; y++) {
        for (let x = 0; x < 40; x++) {
          if (!on(x, y)) continue
          const i = (y * 40 + x) * 4
          if (Math.abs(d[i] - d[i + 1]) > 12 || Math.abs(d[i + 1] - d[i + 2]) > 12) return false
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
        }
      }
      if (x1 < 0 || x1 - x0 < 6 || y1 - y0 < 6) return false
      if (on((x0 + x1) >> 1, (y0 + y1) >> 1)) return false
      const run = (n: number, f: (k: number) => boolean) => {
        let c = 0
        for (let k = 0; k < n; k++) if (f(k)) c++
        return c / n >= 0.85
      }
      const h = y1 - y0 + 1, w = x1 - x0 + 1
      return (
        run(h, (k) => on(x0, y0 + k) || on(x0 + 1, y0 + k)) &&
        run(h, (k) => on(x1, y0 + k) || on(x1 - 1, y0 + k)) &&
        run(w, (k) => on(x0 + k, y0) || on(x0 + k, y0 + 1)) &&
        run(w, (k) => on(x0 + k, y1) || on(x0 + k, y1 - 1))
      )
    }
    // Третя перевірка: усі смайли шрифту однієї ширини, заглушка й нерозпізнана послідовність виходять вужчими чи ширшими
    const base = ctx.measureText('😀').width
    const oddWidth = (e: string) => {
      const r = ctx.measureText(e).width / base
      return r < 0.9 || r > 1.15
    }
    return groups.map((g) => ({
      ...g,
      items: g.items.filter(([e]) => {
        const d = draw(e)
        return !refs.includes(d.join(',')) && !isTofu(d) && !oddWidth(e)
      }),
    }))
  } catch {
    return groups
  }
}

/** Значок Lucide в рядку: `l:Music` → `Music`, для емодзі й порожнього — null */
export const lucideName = (icon: string | undefined): string | null => (icon?.startsWith('l:') ? icon.slice(2) : null)
