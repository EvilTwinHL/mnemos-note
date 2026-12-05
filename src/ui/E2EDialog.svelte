<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { e2e, recoveryKeyText } from '../core/e2e.svelte'
  import { e2eDismiss, e2eSetup, e2eUnlock } from '../core/sync.svelte'
  import { app, notify } from '../core/store.svelte'

  // Наскрізне шифрування: фраза → ключ відновлення (показується один раз при створенні й потім з цього пристрою)
  // → розблокування на новому пристрої. Сервер бачить лише шифртекст.
  const mode = $derived(e2e.status === 'locked' ? 'unlock' : e2e.status === 'on' ? 'manage' : 'setup')
  let pass = $state('')
  let again = $state('')
  let secret = $state('')
  let saved = $state(false)
  let busy = $state(false)
  let error = $state('')
  /** Після увімкнення показуємо ключ відновлення, доки його не збережено */
  let fresh = $state('')
  let shown = $state(false)

  const key = $derived(fresh || (mode === 'manage' && shown ? (recoveryKeyText() ?? '') : ''))

  const close = () => {
    if (fresh && !saved) return
    if (mode === 'setup' && e2e.suggest) return e2eDismiss()
    app.e2eOpen = false
  }

  async function setup() {
    error = ''
    if (pass.length < 8) return (error = tt('Фраза має бути не коротшою за 8 символів'))
    if (pass !== again) return (error = tt('Фрази не збігаються'))
    busy = true
    try {
      fresh = await e2eSetup(pass)
      pass = again = ''
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function unlock() {
    error = ''
    busy = true
    try {
      await e2eUnlock(secret)
      secret = ''
      app.e2eOpen = false
      notify(tt('Ключ введено. Синхронізація триває'))
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(key)
      notify(tt('Ключ скопійовано'))
    } catch {
      notify(tt('Не вдалося скопіювати: виділіть і скопіюйте вручну'))
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && app.e2eOpen && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Шифрування')}>
  {#if fresh}
    <div class="hd">
      <h2>{tt('Збережіть ключ відновлення')}</h2>
      <p>{tt('Шифрування ввімкнено. Якщо забути фразу й втратити всі пристрої, нотатки не відновить ніхто: ні ми, ні сервер. Ключ нижче це запасний вхід. Запишіть його й сховайте окремо від пристрою.')}</p>
    </div>
    <div class="sec">
      <code class="key" data-testid="recovery-key">{fresh}</code>
      <div class="row">
        <button type="button" class="ghost" onclick={copy}>{tt('Скопіювати')}</button>
      </div>
      <label class="chk"><input type="checkbox" bind:checked={saved} /> {tt('Я зберіг(ла) ключ відновлення')}</label>
      <div class="row">
        <button type="button" class="pr" disabled={!saved} onclick={() => ((fresh = ''), (app.e2eOpen = false))}>{tt('Готово')}</button>
      </div>
    </div>
  {:else if mode === 'setup'}
    <div class="hd">
      <h2>{tt('Наскрізне шифрування')}</h2>
      <p>{tt('Нотатки, назви, теги й картинки шифруються на пристрої. Сервер зберігатиме лише шифртекст і не зможе їх прочитати.')}</p>
    </div>
    <form class="sec" onsubmit={(e) => (e.preventDefault(), setup())}>
      <ul class="notes">
        <li>{tt('Фразу не можна відновити. Її треба буде ввести на кожному новому пристрої.')}</li>
        <li>{tt('Історія версій на сервері й текст у push-нагадуваннях для зашифрованого профілю вимкнені.')}</li>
        <li>{tt('Посилання «Поділитися» робить відкриту копію нотатки: це ваш свідомий вибір.')}</li>
        <li>{tt('Вимкнути шифрування потім не можна.')}</li>
      </ul>
      <label><span>{tt('Фраза шифрування')}</span><input type="password" bind:value={pass} autocomplete="new-password" /></label>
      <label><span>{tt('Ще раз')}</span><input type="password" bind:value={again} autocomplete="new-password" /></label>
      {#if error}<p class="err" role="alert">{error}</p>{/if}
      <div class="row">
        <button type="button" class="ghost" onclick={close}>{e2e.suggest ? tt('Не зараз') : tt('Скасувати')}</button>
        <button type="submit" class="pr" disabled={busy || !pass}>{busy ? tt('Вмикаю…') : tt('Увімкнути')}</button>
      </div>
    </form>
  {:else if mode === 'unlock'}
    <div class="hd">
      <h2>{tt('Введіть фразу шифрування')}</h2>
      <p>{tt('Профіль зашифровано. Введіть фразу або ключ відновлення, щоб читати нотатки з сервера на цьому пристрої.')}</p>
    </div>
    <form class="sec" onsubmit={(e) => (e.preventDefault(), unlock())}>
      <label><span>{tt('Фраза або ключ відновлення')}</span><input type="password" bind:value={secret} autocomplete="current-password" /></label>
      {#if error}<p class="err" role="alert">{error}</p>{/if}
      <div class="row">
        <button type="button" class="ghost" onclick={close}>{tt('Пізніше')}</button>
        <button type="submit" class="pr" disabled={busy || !secret}>{busy ? tt('Перевіряю…') : tt('Розблокувати')}</button>
      </div>
    </form>
  {:else}
    <div class="hd">
      <h2>{tt('Шифрування ввімкнено')}</h2>
      <p>{tt('Ключ збережено на цьому пристрої. Щоб додати новий пристрій, введіть на ньому фразу або ключ відновлення.')}</p>
    </div>
    <div class="sec">
      {#if key}
        <code class="key">{key}</code>
        <div class="row"><button type="button" class="ghost" onclick={copy}>{tt('Скопіювати')}</button></div>
      {:else}
        <div class="row"><button type="button" class="ghost" onclick={() => (shown = true)}>{tt('Показати ключ відновлення')}</button></div>
      {/if}
      <div class="row"><button type="button" class="pr" onclick={close}>{tt('Закрити')}</button></div>
    </div>
  {/if}
</div>

<style>
  .box {
    position: fixed;
    z-index: 61;
    inset: 0;
    margin: auto;
    height: fit-content;
    max-height: calc(var(--app-h, 100dvh) - 20px);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  .hd {
    padding: 22px 24px 8px;
  }
  h2 {
    font-size: 22px;
    line-height: 28px;
    font-weight: 700;
  }
  .hd p {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .sec {
    padding: 12px 24px 20px;
    border-top: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .notes {
    margin: 0;
    padding-left: 18px;
    font-size: 12.5px;
    line-height: 17px;
    color: var(--ink2);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
  }
  .chk {
    flex-direction: row;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 500;
    color: var(--ink);
  }
  input:not([type='checkbox']) {
    height: 44px;
    border-radius: 14px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 0 14px;
    font-size: 15px;
    font-weight: 400;
    outline: none;
  }
  .key {
    display: block;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--fl2);
    border: 1px solid var(--bd);
    font: 600 14px/22px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    letter-spacing: 0.04em;
    word-break: break-all;
    user-select: all;
  }
  .row {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .ghost,
  .pr {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost {
    border: 1px solid var(--cbd);
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  button:disabled {
    opacity: 0.45;
  }
  .err {
    color: var(--dg);
    font-size: 13px;
  }
  :global(.desk) h2 {
    font-size: 17px;
  }
  :global(.desk) input:not([type='checkbox']) {
    height: 30px;
    border-radius: 7px;
    font-size: 13.5px;
  }
  :global(.desk) .ghost,
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
</style>
