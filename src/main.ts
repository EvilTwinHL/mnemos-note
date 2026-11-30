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
// Щоб «На головний екран» запам'ятав саме це посилання, а не сам застосунок
if (joint) document.querySelector('link[rel="manifest"]')?.remove()
const app = joint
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
