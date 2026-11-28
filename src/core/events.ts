// Прості події ядра. Модулі підписуються на них і реагують на дії користувача.

export type AppEvent =
  | 'app:ready'
  | 'note:created'
  | 'note:updated'
  | 'note:opened'
  | 'note:trashed'
  | 'note:restored'
  | 'note:deleted'
  | 'collection:changed'
  | 'notes:imported'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventHandler = (payload?: any) => void

const handlers = new Map<AppEvent, Set<EventHandler>>()

/** Підписка. Повертає функцію для відписки. */
export function on(event: AppEvent, handler: EventHandler): () => void {
  let set = handlers.get(event)
  if (!set) handlers.set(event, (set = new Set()))
  set.add(handler)
  return () => set.delete(handler)
}

export function emit(event: AppEvent, payload?: unknown) {
  for (const h of [...(handlers.get(event) ?? [])]) {
    try {
      h(payload)
    } catch (e) {
      console.error(`Помилка в обробнику події ${event}`, e)
    }
  }
}
