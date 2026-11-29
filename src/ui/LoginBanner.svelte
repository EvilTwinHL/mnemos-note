<script lang="ts">
  // Нагадування про вхід. Без нього злетілий чи неповний вхід непомітний: нотатки на пристрої є,
  // а з іншими пристроями вже не сходяться.
  import { onMount } from 'svelte'
  import { tt } from '../core/i18n'
  import { registry } from '../core/modules.svelte'
  import { app } from '../core/store.svelte'
  import { account, loginHintOff, setLoginHintOff, sync } from '../core/sync.svelte'
  import { webUpdate } from '../core/webupdate.svelte'
  import { updater } from '../core/updater.svelte'
  import Icon from './Icon.svelte'

  /** Не одразу після запуску: спершу застосунок читає збережений вхід */
  let waited = $state(false)
  let later = $state(false)
  let off = $state(loginHintOff())
  onMount(() => {
    const t = setTimeout(() => (waited = true), 3000)
    return () => clearTimeout(t)
  })

  /** lost: був вхід у профіль, а доступу вже немає; profile: нотатки синхронізуються без профілю; none: не входили */
  const kind = $derived(!sync.configured ? (account.id ? 'lost' : 'none') : account.id ? null : 'profile')

  $effect(() => {
    // Увійшли як слід: якщо вхід колись злетить, нагадаємо знову
    if (sync.configured && account.id) {
      setLoginHintOff(false)
      off = false
    }
  })
  // Поки відкрите вікно синхронізації, налаштувань чи є повідомлення про оновлення, не заважаємо
  const busy = $derived(app.syncOpen || app.settingsOpen || app.captureOpen || (webUpdate.available && !webUpdate.dismissed) || updater.status === 'available' || updater.status === 'downloading')
  const visible = $derived(waited && !!kind && !off && !later && !busy && registry.enabled['sync'])

  function never() {
    setLoginHintOff(true)
    off = true
  }
</script>

{#if visible}
  <div class="bn island" role="status">
    <div class="row">
      <Icon name="warn" size={22} />
      <div class="tx">
        {#if kind === 'lost'}
          <b>{tt('Вхід у профіль злетів')}</b>
          <small>{tt('Синхронізація зупинилась, нотатки на пристрої збережені. Увійдіть знову.')}</small>
        {:else if kind === 'profile'}
          <b>{tt('Налаштування не синхронізуються')}</b>
          <small>{tt('Увійдіть через Google, щоб щоденник, тема й модулі були однакові на всіх пристроях.')}</small>
        {:else}
          <b>{tt('Синхронізацію не ввімкнено')}</b>
          <small>{tt('Увійдіть через Google, щоб нотатки й налаштування були на всіх ваших пристроях.')}</small>
        {/if}
      </div>
    </div>
    <div class="act">
      {#if kind !== 'lost'}<button class="ghost" onclick={never}>{tt('Не нагадувати')}</button>{/if}
      <button class="ghost" onclick={() => (later = true)}>{tt('Пізніше')}</button>
      <button class="pr" onclick={() => (app.syncOpen = true)}>{tt('Увійти')}</button>
    </div>
  </div>
{/if}

<style>
  .bn {
    position: fixed;
    z-index: 35;
    left: 0;
    right: 0;
    margin: 0 auto;
    bottom: 96px;
    width: min(460px, calc(100vw - 24px));
    padding: 14px 14px 12px 16px;
    border-radius: var(--r-dlg, 28px);
    border: 1px solid var(--bd);
    background: var(--fl);
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-shadow: var(--sh2);
    animation: pop 160ms ease-out;
  }
  .row {
    display: flex;
    gap: 12px;
  }
  .tx {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .tx b {
    font-size: 14px;
    line-height: 20px;
  }
  small {
    font-size: 12px;
    line-height: 16px;
    color: var(--ink2);
  }
  .act {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }
  .pr,
  .ghost {
    height: 38px;
    padding: 0 16px;
    border-radius: 12px;
    font-weight: 600;
    font-size: 13px;
    border: 1px solid var(--cbd);
  }
  .ghost {
    background: var(--cbtn);
  }
  .pr {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  :global(.desk) .pr,
  :global(.desk) .ghost {
    height: 28px;
    border-radius: 7px;
    padding: 0 12px;
  }
</style>
