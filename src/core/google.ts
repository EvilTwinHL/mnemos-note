import { tt } from './i18n'
// Кнопка «Увійти через Google» (Google Identity Services). Працює лише у веб-версії;
// у Windows-застосунку вхід іде через системний браузер (див. sync.svelte.ts).
interface GoogleId {
  initialize(cfg: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean }): void
  renderButton(el: HTMLElement, opts: Record<string, unknown>): void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error(tt('Не вдалося завантажити вхід Google. Перевірте інтернет')))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Малює офіційну кнопку Google в елементі; після входу викликає onToken з підписаним токеном */
export async function renderGoogleButton(el: HTMLElement, clientId: string, onToken: (idToken: string) => void): Promise<void> {
  await loadScript()
  const id = window.google!.accounts.id
  id.initialize({ client_id: clientId, callback: (r) => onToken(r.credential) })
  id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'uk', width: 280 })
}
