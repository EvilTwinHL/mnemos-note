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
  emoji ??= (lang === 'en' ? import('../assets/emoji-en.json') : import('../assets/emoji.json')).then((m) => m.default as unknown as EmojiGroup[])
  return emoji
}

/** Значок Lucide в рядку: `l:Music` → `Music`, для емодзі й порожнього — null */
export const lucideName = (icon: string | undefined): string | null => (icon?.startsWith('l:') ? icon.slice(2) : null)
