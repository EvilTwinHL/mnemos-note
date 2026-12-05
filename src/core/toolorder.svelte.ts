// Власний порядок інструментів (щоденник, дошка, планер, граф): запам'ятовується на цьому пристрої
const KEY = 'mynote.toolOrder'

function load(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

let order = $state<string[]>(load())

/** Збережений порядок; нові інструменти, яких у ньому ще немає, стають у кінець */
export function sortTools<T extends { id: string }>(list: T[]): T[] {
  const place = (id: string) => {
    const i = order.indexOf(id)
    return i < 0 ? order.length : i
  }
  return [...list].sort((a, b) => place(a.id) - place(b.id))
}

/** shown: теперішній порядок на екрані; вимкнені модулі зберігають своє місце в кінці */
export function moveTool(shown: string[], from: number, to: number) {
  const next = [...shown]
  const [id] = next.splice(from, 1)
  next.splice(to, 0, id)
  order = [...next, ...order.filter((x) => !next.includes(x))]
  try {
    localStorage.setItem(KEY, JSON.stringify(order))
  } catch {
    // Сховище недоступне: порядок діє до перезапуску
  }
}
