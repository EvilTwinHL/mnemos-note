// Стан конектора ШІ: усе зберігається на сервері синхронізації (там і перевіряється доступ).
import { defaultAiConfig, type AiConfig } from '../../core/ai-access'
import { tt } from '../../core/i18n'
import { notify } from '../../core/store.svelte'
import { serverRequest, serverUrl } from '../../core/sync.svelte'

export interface AiGrant {
  id: string
  name: string
  kind: 'key' | 'oauth'
  created: number
  last_used: number
}

export interface AiLogRow {
  at: number
  tool: string
  target: string
  ok: number
  program: string
}

export const ai = $state({
  config: null as AiConfig | null,
  grants: [] as AiGrant[],
  log: [] as AiLogRow[],
  encrypted: false,
  /** Сервер без конектора: там і вимикати нічого */
  oldServer: false,
  /** Чому налаштування недоступні */
  error: '',
  loading: false,
  /** Вікно «Доступ для ШІ» для нотатки чи теки */
  target: null as { kind: 'note' | 'folder'; id: string; name: string } | null,
})

export async function loadAi(): Promise<void> {
  ai.error = ''
  ai.oldServer = false
  if (!serverUrl()) {
    ai.config = null
    ai.error = tt('Спершу підключіть синхронізацію: конектор працює через ваш сервер.')
    return
  }
  ai.loading = true
  try {
    const res = await serverRequest<{ config: AiConfig; grants: AiGrant[]; log: AiLogRow[]; encrypted: boolean }>('/ai/state')
    Object.assign(ai, { config: { ...defaultAiConfig(), ...res.config }, grants: res.grants, log: res.log, encrypted: res.encrypted })
  } catch (e) {
    ai.config = null
    ai.oldServer = (e as { status?: number }).status === 404
    ai.error = ai.oldServer ? tt('Сервер ще не вміє працювати з конектором ШІ: оновіть його.') : e instanceof Error ? e.message : String(e)
  } finally {
    ai.loading = false
  }
}

/** Зберігає зміну; якщо сервер не прийняв, на екрані лишається те, що справді діє */
export async function saveAi(change: (cfg: AiConfig) => void): Promise<boolean> {
  if (!ai.config) return false
  const next = JSON.parse(JSON.stringify(ai.config)) as AiConfig
  change(next)
  try {
    ai.config = (await serverRequest<{ config: AiConfig }>('/ai/config', { config: next })).config
    return true
  } catch (e) {
    notify(e instanceof Error ? e.message : String(e))
    return false
  }
}

/** Вимкнення модуля вимикає й сам конектор на сервері */
export async function turnOffAi(): Promise<void> {
  if (!serverUrl()) return
  try {
    await loadAi()
    if (ai.config?.on && !(await saveAi((c) => (c.on = false)))) throw new Error('save')
    else if (!ai.config && !ai.oldServer) throw new Error('load')
  } catch {
    notify(tt('Не вдалося вимкнути конектор на сервері: увімкніть модуль і вимкніть його ще раз, коли буде зв’язок'))
  }
}
