<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { lockNote } from '../core/lock.svelte'
  import { app } from '../core/store.svelte'

  // Захист нотатки паролем: текст шифрується на пристрої, на сервер потрапляє лише шифртекст.
  const note = $derived(app.notes.find((n) => n.id === app.lockFor))
  let pass = $state('')
  let again = $state('')
  let busy = $state(false)
  let error = $state('')

  const close = () => (app.lockFor = null)

  async function submit() {
    if (!note) return
    if (pass.length < 4) return (error = tt('Пароль має бути не коротшим за 4 символи'))
    if (pass !== again) return (error = tt('Паролі не збігаються'))
    busy = true
    try {
      await lockNote(note.id, pass)
      close()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && app.lockFor && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Захистити паролем')}>
  <div class="hd">
    <h2>{tt('Захистити паролем')}</h2>
    <p>{tt('Текст нотатки «{n}» буде зашифровано. Без пароля його не прочитати ні на цьому пристрої, ні на сервері.', { n: note?.title || tt('Без назви') })} <b>{tt('Пароль не відновлюється')}</b>{tt(': якщо забути, текст втрачено. Назва, теги й картинки лишаються видимими.')}</p>
  </div>
  <form class="sec" onsubmit={(e) => (e.preventDefault(), submit())}>
    <label><span>{tt('Пароль')}</span><input type="password" bind:value={pass} autocomplete="new-password" /></label>
    <label><span>{tt('Ще раз')}</span><input type="password" bind:value={again} autocomplete="new-password" /></label>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    <div class="row">
      <button type="button" class="ghost" onclick={close}>{tt('Скасувати')}</button>
      <button type="submit" class="pr" disabled={busy || !pass}>{busy ? tt('Шифрую…') : tt('Захистити')}</button>
    </div>
  </form>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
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
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
  }
  input {
    height: 44px;
    border-radius: 14px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 0 14px;
    font-size: 15px;
    font-weight: 400;
    outline: none;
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
  .err {
    color: var(--dg);
    font-size: 13px;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 17px;
  }
  :global(.desk) input {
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
