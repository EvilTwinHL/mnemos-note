// Тести з українськими рядками й київським часом не мають залежати від налаштувань комп'ютера (CI англійський, UTC).
// Імпортувати першим, до коду застосунку.
process.env.TZ = 'Europe/Kyiv'
Object.defineProperty(globalThis, 'navigator', { value: { language: 'uk-UA' }, configurable: true })
