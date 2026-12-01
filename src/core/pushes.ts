// Нагадування для push при закритому застосунку: кілька модулів (щоденник, «Спільні») дають свої списки,
// а серверу йде один спільний, бо він замінює попередній повністю.
import { syncEventPushes } from './sync.svelte'

export type PushItem = { k: string; at: number; t: string }
export const pushSources = new Set<() => PushItem[]>()

let timer: ReturnType<typeof setTimeout> | undefined
export function queuePushes(ready: () => boolean) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (ready()) void syncEventPushes([...pushSources].flatMap((source) => source()).sort((a, b) => a.at - b.at).slice(0, 300))
  }, 4000)
}
