// Сторінка за посиланнями (shared.html): «Спільні», знімок нотатки чи список завдань. Окремий маленький
// застосунок без входу, без сховища нотаток і без синхронізації блокнота.
import '@fontsource-variable/inter'
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/golos-text'
import '@fontsource-variable/onest'
import '@fontsource-variable/literata'
import '../assets/emoji-font.css'
import '../app.css'
import { mount } from 'svelte'
import JointGuest from '../modules/joint/JointGuest.svelte'
import ShareView from '../ui/ShareView.svelte'
import { readJointRequest, readShareRequest } from './api'

const target = document.getElementById('app')!
// Відкрито без коду (наприклад, зі сповіщення): беремо посилання «Спільних», яке тут уже відкривали
if (!location.hash) {
  try {
    const last = localStorage.getItem('mynote.joint.link')
    if (last?.startsWith('#joint=')) location.hash = last
  } catch {
    /* сховище може бути недоступним */
  }
}
const joint = readJointRequest()
const share = readShareRequest()

if (joint) mount(JointGuest, { target, props: joint })
else if (share) mount(ShareView, { target, props: share })
// Без коду в адресі тут показувати нічого: відкриваємо блокнот
else location.replace('./')

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {})
