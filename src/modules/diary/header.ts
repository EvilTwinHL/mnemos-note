// Дані в заголовку сторінки дня: час, курс валют НБУ й погода. Додаються, коли сторінку створено або вперше
// відкрито в щоденнику (сторінки днів створюються наперед порожніми); без інтернету спробуємо наступного разу.
import { app, updateNote } from '../../core/store.svelte'
import { LOCALE } from '../../core/i18n'
import { cachedForecast, loadForecast, weatherState, type City, type DayWeather } from './weather.svelte'

export interface HeaderOpts {
  time: boolean
  rates: boolean
  /** Прогноз погоди: вимкнений, доки його не ввімкнуть */
  weather: boolean
  city?: City
  /** Друге місто: його час і погода */
  second: boolean
  city2?: City
}

const KEY = 'mynote.diary.header'

export function loadHeaderOpts(): HeaderOpts {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const cityOf = (c: City | undefined) => (c && typeof c.lat === 'number' && typeof c.lon === 'number' ? c : undefined)
    return { time: v.time !== false, rates: v.rates !== false, weather: v.weather === true, city: cityOf(v.city), second: v.second === true, city2: cityOf(v.city2) }
  } catch {
    return { time: true, rates: true, weather: false, second: false }
  }
}

export function saveHeaderOpts(o: HeaderOpts) {
  try {
    localStorage.setItem(KEY, JSON.stringify(o))
  } catch {
    /* ігноруємо */
  }
  weatherState.tick++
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
  weather?: DayWeather
  weather2?: DayWeather
}

const f2 = (n: number) => n.toFixed(2).replace('.', ',')
export const timeChip = (h?: HeaderData): string | null => (h?.time ? `🕘 ${h.time}` : null)
export const ratesChip = (h?: HeaderData): string | null => {
  const r = [h?.usd ? `USD ${f2(h.usd)}` : '', h?.eur ? `EUR ${f2(h.eur)}` : ''].filter(Boolean)
  return r.length ? `💱 ${r.join(' · ')}` : null
}

/** Погода сторінки: збережена в ній, а для майбутніх днів свіжий прогноз (у сторінку його не пишемо) */
export function dayWeather(h: HeaderData | undefined, iso: string, todayIso: string, slot: 'weather' | 'weather2' = 'weather'): DayWeather | undefined {
  if (iso <= todayIso) return h?.[slot]
  const city = activeCity(loadHeaderOpts(), slot)
  return city ? cachedForecast(city, iso) : undefined
}

export const activeCity = (o: HeaderOpts, slot: 'weather' | 'weather2'): City | undefined =>
  slot === 'weather' ? (o.weather ? o.city : undefined) : o.second ? o.city2 : undefined

const headerOf = (noteId: string): HeaderData => (app.notes.find((x) => x.id === noteId)?.meta?.diary as { header?: HeaderData } | undefined)?.header ?? {}

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const busy = new Set<string>()

/** Доповнює заголовок сторінки дня тим, чого бракує (у meta, текст нотатки не чіпаємо) */
export async function ensureHeader(noteId: string, d: Date) {
  if (busy.has(noteId)) return
  busy.add(noteId)
  try {
    const o = loadHeaderOpts()
    const now = new Date()
    const isToday = d.toDateString() === now.toDateString()
    const isPast = !isToday && d.getTime() < now.getTime()
    const have = headerOf(noteId)
    const add: HeaderData = {}
    if (o.time && isToday && !have.time) add.time = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false })
    if (o.rates && (isToday || isPast)) {
      const [usd, eur] = await Promise.all([have.usd ? null : nbuRate('USD', d), have.eur ? null : nbuRate('EUR', d)])
      if (usd) add.usd = usd
      if (eur) add.eur = eur
    }
    for (const slot of ['weather', 'weather2'] as const) {
      const city = activeCity(o, slot)
      if (!city || isPast) continue
      await loadForecast(city)
      // Прогноз на сьогодні зберігається в сторінці й лишається в ній назавжди
      const w = isToday ? cachedForecast(city, isoLocal(d)) : undefined
      if (w && JSON.stringify(w) !== JSON.stringify(headerOf(noteId)[slot])) add[slot] = { ...w }
    }
    if (!Object.keys(add).length) return
    const n = app.notes.find((x) => x.id === noteId)
    if (!n) return
    const diary = (n.meta?.diary as Record<string, unknown> | undefined) ?? {}
    updateNote(noteId, { meta: { ...n.meta, diary: { ...diary, header: { ...headerOf(noteId), ...add } } } })
  } finally {
    busy.delete(noteId)
  }
}
