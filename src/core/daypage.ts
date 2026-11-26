// Сторінки днів мають сталий id (diary-РРРР-ММ-ДД), тож два пристрої можуть незалежно створити «двійників» тієї
// самої сторінки (наприклад, щойно встановлений застосунок ще до входу). Двійника видно за різним часом
// створення. Порожній двійник не повинен перекрити справжню сторінку, хоч він і «новіший».
// Спільне для клієнта й сервера, тому без залежностей.

interface Page {
  id: string
  created?: unknown
  text?: unknown
  meta?: unknown
}

/** Чи є на сторінці щось, зроблене людиною (час, курс і погода в заголовку не рахуються) */
export function hasDayContent(p: Page): boolean {
  if (typeof p.text === 'string' && p.text.replace(/&nbsp;/g, '').trim()) return true
  const d = (p.meta as { diary?: { events?: unknown[]; attached?: unknown[]; mood?: unknown; habits?: unknown[] } } | undefined)?.diary
  return !!(d?.events?.length || d?.attached?.length || d?.mood || d?.habits?.length)
}

/** Котрий із двійників лишити; null, якщо це не двійники або обидва з вмістом (тоді звичайне злиття) */
export function pickTwin<T extends Page>(a: T, b: T): T | null {
  if (!a.id.startsWith('diary-') || typeof a.created !== 'number' || typeof b.created !== 'number' || a.created === b.created) return null
  const ca = hasDayContent(a)
  const cb = hasDayContent(b)
  if (ca && cb) return null
  if (ca !== cb) return ca ? a : b
  return a.created < b.created ? a : b
}
