// Назви міст «Спільних» англійською (їх читають обоє) та часові пояси для подій.
import type { City } from '../diary/weather.svelte'
import { deviceZone, zoneName } from './events'

const english = $state<Record<string, string>>({})
const asked = new Set<string>()

async function getJson(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}

/** Місто, збережене кирилицею: знаходимо те саме за координатами й беремо англійську назву */
export function askEnglish(c: City) {
  const key = `${c.name}|${c.lat}|${c.lon}`
  if (!/[Ѐ-ӿ]/.test(c.name) || asked.has(key)) return
  asked.add(key)
  void (async () => {
    const found = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(c.name)}&count=10&language=uk&format=json`)) as { results?: { id: number; latitude: number; longitude: number }[] }
    const same = found.results?.find((x) => Math.abs(x.latitude - c.lat) < 0.2 && Math.abs(x.longitude - c.lon) < 0.2)
    if (!same) return
    const en = (await getJson(`https://geocoding-api.open-meteo.com/v1/get?id=${same.id}&language=en`)) as { name?: string }
    if (en.name) english[key] = en.name
  })().catch(() => asked.delete(key))
}

export const cityName = (c: City): string => english[`${c.name}|${c.lat}|${c.lon}`] ?? c.name

export interface Zone {
  tz: string
  label: string
}

/** Пояси, з яких можна вибрати час події: міста з налаштувань і пояс цього пристрою */
export function zonesOf(cities: City[]): Zone[] {
  const out = new Map<string, string>()
  for (const c of cities) if (c.tz) out.set(zoneName(c.tz), cityName(c))
  const here = deviceZone()
  if (!out.has(here)) out.set(here, zoneLabel(here, []))
  return [...out].map(([tz, label]) => ({ tz, label }))
}

export const zoneLabel = (tz: string, zones: Zone[]): string => zones.find((z) => z.tz === tz)?.label ?? (tz.split('/').pop() ?? tz).replace(/_/g, ' ')
