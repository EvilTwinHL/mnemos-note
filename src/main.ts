import '@fontsource-variable/inter'
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/golos-text'
import '@fontsource-variable/onest'
import '@fontsource-variable/literata'
import './assets/emoji-font.css'
import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

// Посилання #share=КОД і #joint=КОД відкриває окремий маленький застосунок shared.html (src/shared/main.ts).
// Старі посилання на корінь переносимо туди (перевірка шляху не дає зациклитися)
const move = /^#(share|joint)=/.test(location.hash) && !('__TAURI_INTERNALS__' in window) && !location.pathname.includes('shared')
if (move) location.replace(new URL('shared.html' + location.hash, location.href))
const app = move ? undefined : mount(App, { target: document.getElementById('app')! })

if ('serviceWorker' in navigator) {
  if ('__TAURI_INTERNALS__' in window) {
    // У Windows-застосунку офлайн-кеш не потрібен: прибираємо воркер, якщо він лишився зі старих версій
    navigator.serviceWorker.getRegistrations().then((list) => list.forEach((r) => r.unregister()))
  } else if (import.meta.env.PROD) {
    // Офлайн-режим веб-версії: сервіс-воркер лише у зібраній версії
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  }
}

export default app
