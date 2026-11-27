// Імена файлів у копії з медіа: з розширенням і по змозі зі своєю назвою, щоб їх можна було відкрити й без застосунку.
import { attachName, isAttachAlt } from './attach'

const BY_TYPE: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
}

/** Розширення за першими байтами: для файлів, про які відомо лише «набір байтів» */
function sniff(b: Uint8Array): string {
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0))
  if (at(0, '%PDF')) return 'pdf'
  if (at(1, 'PNG')) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg'
  if (at(0, 'GIF8')) return 'gif'
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp'
  if (at(0, 'PK')) return 'zip'
  return 'bin'
}

const safe = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '')

/**
 * Ім'я для файлу з нотатки. alt: підпис із тексту нотатки (якщо відомий); taken: уже зайняті імена
 * (малими літерами), нове туди додається.
 */
export function mediaName(id: string, type: string, bytes: Uint8Array, alt: string, taken: Set<string>): string {
  let base: string
  let ext: string
  if (isAttachAlt(alt)) {
    const name = safe(attachName(alt))
    const dot = /^(.+)\.([A-Za-z0-9]{1,10})$/.exec(name)
    base = dot ? dot[1] : name
    ext = dot ? dot[2] : sniff(bytes)
  } else {
    ext = BY_TYPE[type] ?? sniff(bytes)
    const kind = type.startsWith('audio/') ? 'audio' : type.startsWith('image/') ? 'image' : 'file'
    const label = alt.startsWith('🎙') ? '' : safe(alt)
    base = label || `${kind}-${id.slice(0, 8)}`
  }
  base ||= `file-${id.slice(0, 8)}`
  let out = `${base}.${ext}`
  for (let i = 2; taken.has(out.toLowerCase()); i++) out = `${base} (${i}).${ext}`
  taken.add(out.toLowerCase())
  return out
}
