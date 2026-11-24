// Дані в заголовку сторінки дня: час створення й курс валют НБУ. Рядок додається один раз при створенні сторінки,
// без інтернету просто лишається лише час. Налаштування зберігаються на цьому пристрої.
import { app, updateNote } from '../../core/store.svelte'

import { LOCALE } from '../../core/i18n'
export interface HeaderOpts {
  time: boolean
  rates: boolean
}

const KEY = 'mynote.diary.header'

export function loadHeaderOpts(): HeaderOpts {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { time: v.time !== false, rates: v.rates !== false }
  } catch {
    return { time: true, rates: true }
  }
}

export function saveHeaderOpts(o: HeaderOpts) {
  try {
    localStorage.setItem(KEY, JSON.stringify(o))
  } catch {
    /* ігноруємо */
  }
}

async function nbuRate(code: string, d: Date): Promise<number | null> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 4000)
  try {
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    const r = await fetch(`https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=${code}&date=${ymd}&json`, { signal: ctl.signal })
    const j = (await r.json()) as { rate?: number }[]
    return typeof j?.[0]?.rate === 'number' ? j[0].rate : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export interface HeaderData {
  time?: string
  usd?: number
  eur?: number
}

/** Дані заголовка дня за налаштуваннями: час (лише для сьогодні) і курс НБУ (для сьогодні й минулих днів) */
export async function buildHeader(d: Date): Promise<HeaderData> {
  const o = loadHeaderOpts()
  const out: HeaderData = {}
  const now = new Date()
  if (o.time && d.toDateString() === now.toDateString()) out.time = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false })
  if (o.rates && d.getTime() <= now.getTime()) {
    const [usd, eur] = await Promise.all([nbuRate('USD', d), nbuRate('EUR', d)])
    if (usd) out.usd = usd
    if (eur) out.eur = eur
  }
  return out
}

const f2 = (n: number) => n.toFixed(2).replace('.', ',')
export const timeChip = (h?: HeaderData): string | null => (h?.time ? `🕘 ${h.time}` : null)
export const ratesChip = (h?: HeaderData): string | null => {
  const r = [h?.usd ? `USD ${f2(h.usd)}` : '', h?.eur ? `EUR ${f2(h.eur)}` : ''].filter(Boolean)
  return r.length ? `💱 ${r.join(' · ')}` : null
}

/** Записує дані заголовка в щойно створену сторінку дня (у meta, текст нотатки лишається порожнім) */
export async function applyHeader(noteId: string, d: Date) {
  const header = await buildHeader(d)
  if (!Object.keys(header).length) return
  const n = app.notes.find((x) => x.id === noteId)
  if (!n) return
  const diary = (n.meta?.diary as Record<string, unknown> | undefined) ?? {}
  updateNote(noteId, { meta: { ...n.meta, diary: { ...diary, header } } })
}