// Прогноз погоди для сторінки дня. Дані Open-Meteo (без ключа, до 16 днів наперед). Назовні йдуть лише
// назва міста під час пошуку та його округлені координати; місцезнаходження пристрою не визначається.
import { tt, lang, LOCALE } from '../../core/i18n'

export interface City {
  name: string
  /** Область і країна, щоб розрізнити однойменні міста */
  region?: string
  lat: number
  lon: number
  /** Часовий пояс (Europe/London): за ним показуємо час другого міста */
  tz?: string
}

export interface DayWeather {
  /** Код погоди WMO */
  code: number
  min: number
  max: number
  /** Імовірність опадів, % */
  rain?: number
  city: string
}

const TTL = 60 * 60 * 1000

/** tick змінюється, коли міняють налаштування заголовка: відкритий щоденник одразу довантажує дані; now рухає годинник */
export const weatherState = $state<{ tick: number; now: number; cache: Record<string, { at: number; days: Record<string, DayWeather> }> }>({ tick: 0, now: Date.now(), cache: {} })
if (typeof window !== 'undefined') setInterval(() => (weatherState.now = Date.now()), 10_000)

const keyOf = (c: City) => `${c.name}|${c.lat}|${c.lon}`

async function getJson(url: string): Promise<unknown> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 5000)
  try {
    const r = await fetch(url, { signal: ctl.signal })
    if (!r.ok) throw new Error(String(r.status))
    return await r.json()
  } finally {
    clearTimeout(timer)
  }
}

/** Пошук міста за назвою; null, якщо сервіс недоступний */
export async function searchCity(query: string, language: string = lang): Promise<City[] | null> {
  try {
    const j = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=${language}&format=json`)) as {
      results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string }[]
    }
    return (j.results ?? []).map((c) => ({
      name: c.name,
      region: [c.admin1, c.country].filter(Boolean).join(', '),
      lat: Math.round(c.latitude * 100) / 100,
      lon: Math.round(c.longitude * 100) / 100,
      tz: c.timezone,
    }))
  } catch {
    return null
  }
}

const pending = new Map<string, Promise<void>>()

/** Завантажує прогноз на 16 днів; повторно не частіше, ніж раз на годину */
export function loadForecast(city: City): Promise<void> {
  const key = keyOf(city)
  const have = weatherState.cache[key]
  if (have && Date.now() - have.at < TTL) return Promise.resolve()
  const running = pending.get(key)
  if (running) return running
  const load = (async () => {
    try {
      const j = (await getJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`,
      )) as { daily?: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: (number | null)[] } }
      const d = j.daily
      if (!d) return
      const days: Record<string, DayWeather> = {}
      d.time.forEach((iso, i) => {
        const [code, min, max] = [d.weather_code[i], d.temperature_2m_min[i], d.temperature_2m_max[i]]
        if (typeof code !== 'number' || typeof min !== 'number' || typeof max !== 'number') return
        const rain = d.precipitation_probability_max?.[i]
        days[iso] = { code, min: Math.round(min), max: Math.round(max), ...(typeof rain === 'number' ? { rain } : {}), city: city.name }
      })
      weatherState.cache[key] = { at: Date.now(), days }
    } catch {
      /* без інтернету сторінка лишається без погоди, спробуємо наступного разу */
    } finally {
      pending.delete(key)
    }
  })()
  pending.set(key, load)
  return load
}

export const cachedForecast = (city: City, iso: string): DayWeather | undefined => weatherState.cache[keyOf(city)]?.days[iso]

function look(code: number): [string, string] {
  if (code === 0) return ['☀️', tt('Ясно')]
  if (code <= 2) return ['🌤️', tt('Мінлива хмарність')]
  if (code === 3) return ['☁️', tt('Хмарно')]
  if (code <= 48) return ['🌫️', tt('Туман')]
  if (code <= 57) return ['🌦️', tt('Мряка')]
  if (code <= 67) return ['🌧️', tt('Дощ')]
  if (code <= 77) return ['🌨️', tt('Сніг')]
  if (code <= 82) return ['🌧️', tt('Злива')]
  if (code <= 86) return ['🌨️', tt('Снігопад')]
  return ['⛈️', tt('Гроза')]
}

const deg = (n: number) => (n > 0 ? `+${n}` : String(n))

/** Чип сторінки дня: «🌧️ +3…+7° ☔60% · Київ», у підказці стан неба словами */
export function weatherChip(w: DayWeather | undefined): { text: string; title: string } | null {
  if (!w) return null
  const [icon, label] = look(w.code)
  const rain = w.rain !== undefined && w.rain >= 30 ? ` ☔${w.rain}%` : ''
  return { text: `${icon} ${deg(w.min)}…${deg(w.max)}°${rain} · ${w.city}`, title: `${label} · Open-Meteo` }
}

/** Час у місті зараз, «18:42»; порожньо, якщо часовий пояс невідомий */
export function cityTime(city: City): string {
  if (!city.tz) return ''
  try {
    return new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: city.tz }).format(weatherState.now)
  } catch {
    return ''
  }
}

/** Чип другого міста: «🌍 Лондон 18:42 · 🌧️ +5…+9°». Час лише на сьогоднішній сторінці */
export function secondChip(city: City | undefined, w: DayWeather | undefined, isToday: boolean): { text: string; title: string } | null {
  const time = isToday && city ? cityTime(city) : ''
  const name = w?.city ?? city?.name
  if (!name || (!time && !w)) return null
  const sky = weatherChip(w)
  const weather = sky ? ` · ${sky.text.slice(0, sky.text.lastIndexOf(' · '))}` : ''
  return { text: `🌍 ${name}${time ? ` ${time}` : ''}${weather}`, title: [time ? tt('Час у місті зараз') : '', sky?.title ?? ''].filter(Boolean).join(' · ') }
}
