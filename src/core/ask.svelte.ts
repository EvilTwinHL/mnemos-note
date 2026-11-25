// Власні вікна підтвердження, запиту тексту й повідомлення замість системних confirm/prompt/alert:
// системні мають чужий вигляд і показують технічні дані (наприклад, «tauri.localhost says»).

export interface AskRequest {
  kind: 'confirm' | 'prompt' | 'alert'
  message: string
  /** Напис головної кнопки (інакше «Так», «Готово» чи «Зрозуміло») */
  ok?: string
  /** Дія щось видаляє: головна кнопка червона, а у фокусі «Скасувати» */
  danger?: boolean
  value?: string
  resolve: (result: string | boolean | null) => void
}

/** Черга: нове вікно чекає, поки закриють попереднє */
export const asks = $state<{ list: AskRequest[] }>({ list: [] })

const push = <T>(req: Omit<AskRequest, 'resolve'>) =>
  new Promise<T>((resolve) => asks.list.push({ ...req, resolve: resolve as AskRequest['resolve'] }))

export const confirmBox = (message: string, opts: { ok?: string; danger?: boolean } = {}) => push<boolean>({ kind: 'confirm', message, ...opts })

/** Повертає введений текст або null, якщо скасовано */
export const promptBox = (message: string, value = '') => push<string | null>({ kind: 'prompt', message, value })

export const alertBox = (message: string) => push<boolean>({ kind: 'alert', message })
