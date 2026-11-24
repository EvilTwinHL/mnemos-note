// Короткий опис стану синхронізації для індикатора («світлофор») і меню профілю
import { registry } from './modules.svelte'
import { sync } from './sync.svelte'

import { tt, LOCALE } from './i18n'
const hm = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })

export type SyncKind = 'off' | 'err' | 'busy' | 'ok'

export function syncInfo(): { kind: SyncKind; label: string } {
  if (!registry.enabled['sync']) return { kind: 'off', label: tt('Синхронізацію вимкнено') }
  if (!sync.configured) return { kind: 'off', label: tt('Не синхронізується') }
  if (sync.status === 'error') return { kind: 'err', label: tt('Помилка синхронізації') }
  if (sync.status === 'syncing') return { kind: 'busy', label: tt('Синхронізація…') }
  if (sync.pending > 0) return { kind: 'ok', label: tt('Не надіслано: {pending}', { pending: sync.pending }) }
  return { kind: 'ok', label: sync.last ? tt('Синхронізовано {format}', { format: hm.format(sync.last) }) : tt('Підключено') }
}