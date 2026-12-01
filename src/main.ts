import '@fontsource-variable/inter'
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/golos-text'
import '@fontsource-variable/onest'
import '@fontsource-variable/literata'
import './assets/emoji-font.css'
import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { readJointRequest, readShareRequest } from './core/sync.svelte'
import JointGuest from './modules/joint/JointGuest.svelte'
import ShareView from './ui/ShareView.svelte'

// Посилання #share=КОД відкриває лише читання однієї нотатки, без входу й без застосунку
const share = readShareRequest()
// #joint=КОД: спільний простір двох людей, теж без входу
const joint = readJointRequest()
// Посилання відкриваються на окремій сторінці shared.html без маніфесту, щоб значок на екрані телефона вів саме
// на них. Старі посилання на корінь переносимо туди (перевірка шляху не дає зациклитися)
const move = (joint || share) && !('__TAURI_INTERNALS__' in window) && !document.documentElement.hasAttribute('data-shared') && !location.pathname.includes('shared')
if (move) location.replace(new URL('shared.html' + location.hash, location.href))
const app = move
  ? undefined
  : joint
    ? mount(JointGuest, { target: document.getElementById('app')!, props: joint })
    : share
      ? mount(ShareView, { target: document.getElementById('app')!, props: share })
      : mount(App, { target: document.getElementById('app')! })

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
