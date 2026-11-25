// Адреси публічного сервера: для публічної веб-версії та публічного інсталятора Windows.
// Свій власний сервер лишається типовим (без цих змінних).
export const PUBLIC_SYNC = process.env.PUBLIC_SYNC_URL ?? 'https://mnemos-note-sync.mvoron.workers.dev'
export const PUBLIC_WEB = process.env.PUBLIC_WEB_URL ?? 'https://mnemos-note-app.mvoron.workers.dev/'
/** Тут лежать інсталятор і latest.json публічної збірки (не в git) */
export const PUBLIC_UPDATES = 'public-updates'
