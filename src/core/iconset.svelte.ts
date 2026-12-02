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
async function withoutMissingGlyphs(groups: EmojiGroup[]): Promise<EmojiGroup[]> {
  try {
    await document.fonts?.load("24px 'Noto Color Emoji'", '😀')
    const c = document.createElement('canvas')
    c.width = c.height = 40
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return groups
    const draw = (s: string) => {
      ctx.clearRect(0, 0, 40, 40)
      ctx.font = "28px 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"
      ctx.textBaseline = 'top'
      ctx.fillText(s, 2, 2)
      return ctx.getImageData(0, 0, 40, 40).data.join(',')
    }
    const missing = draw(String.fromCodePoint(0x10fffd))
    return groups.map((g) => ({ ...g, items: g.items.filter(([e]) => draw(e) !== missing) }))
  } catch {
    return groups
  }
}

/** Значок Lucide в рядку: `l:Music` → `Music`, для емодзі й порожнього — null */
export const lucideName = (icon: string | undefined): string | null => (icon?.startsWith('l:') ? icon.slice(2) : null)
