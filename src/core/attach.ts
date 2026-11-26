// Прикріплені файли. У тексті це ![📎 звіт.pdf](mn:ІДЕНТИФІКАТОР): той самий вузол, що й картинка та аудіозапис.
// Сервер бачить лише «набір байтів» (application/octet-stream), а тип файлу видно з розширення в назві.

/** Сервер приймає файл приблизно до 1,1 МБ; більше за мільйон байтів не беремо */
export const MAX_ATTACH_BYTES = 1_000_000
export const ATTACH_MIME = 'application/octet-stream'
const MARK = '📎'

export const isAttachAlt = (alt: string) => alt.startsWith(MARK)

/** Аудіозапис чи прикріплений файл: на папір, у TXT і Word такі не переносяться */
export const isNotPicture = (alt: string) => alt.startsWith('🎙') || isAttachAlt(alt)

/** Підпис у тексті: назва файлу без знаків, які зламали б Markdown чи таблицю */
export const attachAlt = (name: string) => `${MARK} ${name.replace(/[[\]\\`|<>\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'file'}`

export const attachName = (alt: string) => alt.slice(MARK.length).trim() || 'file'

export const attachExt = (name: string) => (/\.([A-Za-z0-9]{1,10})$/.exec(name)?.[1] ?? 'bin').toLowerCase()

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
}

/** Тип за розширенням: потрібен меню «Поділитися» на телефоні */
export const attachType = (name: string) => TYPES[attachExt(name)] ?? ATTACH_MIME
