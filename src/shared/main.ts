// Сторінка за посиланнями (shared.html): знімок нотатки чи список завдань. Окремий маленький
// застосунок без входу, без сховища нотаток і без синхронізації блокнота.
import '@fontsource-variable/inter'
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/golos-text'
import '@fontsource-variable/onest'
import '@fontsource-variable/literata'
import '../assets/emoji-font.css'
import '../app.css'
import { mount } from 'svelte'
import ShareView from '../ui/ShareView.svelte'
import { readShareRequest } from './api'

const target = document.getElementById('app')!
const share = readShareRequest()

if (share) mount(ShareView, { target, props: share })
// Без коду в адресі тут показувати нічого: відкриваємо блокнот
else location.replace('./')

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {})