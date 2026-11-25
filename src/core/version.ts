// Версії застосунку. Веб-частина й Windows-оболонка мають окремі номери та окремі журнали змін.
import webLog from '../../docs/CHANGELOG-web.md?raw'
import windowsLog from '../../docs/CHANGELOG-windows.md?raw'
import serverLog from '../../docs/CHANGELOG-server.md?raw'
import webLogEn from '../../docs/CHANGELOG-web.en.md?raw'
import windowsLogEn from '../../docs/CHANGELOG-windows.en.md?raw'
import serverLogEn from '../../docs/CHANGELOG-server.en.md?raw'
import { lang } from './i18n'

export const webVersion: string = __WEB_VERSION__
export const buildDate = new Date(__BUILD_DATE__)

/** Працюємо всередині Windows-застосунку (Tauri) */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** Журнали змін мовою інтерфейсу (англійська: docs/CHANGELOG-*.en.md; українські лишаються джерелом) */
export const changelogs = lang === 'en' ? { web: webLogEn, windows: windowsLogEn, server: serverLogEn } : { web: webLog, windows: windowsLog, server: serverLog }

export type LogPart = 'web' | 'windows' | 'server'

/** Версія верхнього запису журналу як число для порівняння (0.46.7 → 46007) */
const topVersion = (log: string): number => {
  const m = /^## (\d+)\.(\d+)\.(\d+)/m.exec(log)
  return m ? Number(m[1]) * 1_000_000 + Number(m[2]) * 1000 + Number(m[3]) : -1
}

/** Чи є в журналі записи про новіші версії, ніж у вбудованому */
export const isNewerLog = (log: string, than: string): boolean => topVersion(log) > topVersion(than)

/** Свіжий журнал із веб-хоста; null без інтернету, на старому хості чи коли він не новіший за вбудований */
export async function freshChangelog(webUrl: string, part: LogPart): Promise<string | null> {
  try {
    const res = await fetch(new URL(`changelog/CHANGELOG-${part}${lang === 'en' ? '.en' : ''}.md`, webUrl), { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    const text = await res.text()
    // Замість відсутнього файла хост віддає сторінку застосунку: у ній немає заголовків версій
    return topVersion(text) >= topVersion(changelogs[part]) && topVersion(text) >= 0 ? text : null
  } catch {
    return null
  }
}

/** Кодова назва випуску (`## 0.40.0 «Мнемозіна» · дата`): береться з журналу змін, якщо для цієї версії вона є */
export function codenameOf(log: string, version: string | null): string {
  if (!version) return ''
  const named = (v: string) => new RegExp('^## ' + v.replace(/\./g, '\\.') + '\\s+«([^»]+)»', 'm').exec(log)?.[1]
  // Виправлення (X.Y.Z) носять назву свого мажорного випуску X.Y.0
  return named(version) ?? named(version.replace(/\.\d+$/, '.0')) ?? ''
}

/** Версія сервера синхронізації (GET /version); старі сервери без цієї адреси дають null */
export async function serverInfo(baseUrl: string): Promise<{ version: string } | null> {
  try {
    const res = await fetch(baseUrl.replace(/\/+$/, '') + '/version', { cache: 'no-store' })
    if (!res.ok) return null
    const j = await res.json()
    return typeof j.version === 'string' ? { version: j.version } : null
  } catch {
    return null
  }
}

let cached: Promise<string | null> | undefined

/** Версія Windows-оболонки; поза Windows-застосунком повертає null */
export function windowsVersion(): Promise<string | null> {
  if (!isTauri) return Promise.resolve(null)
  cached ??= import('@tauri-apps/api/app').then((m) => m.getVersion()).catch(() => null)
  return cached
}
