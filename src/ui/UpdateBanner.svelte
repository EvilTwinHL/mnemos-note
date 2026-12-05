<script lang="ts">
  import { tt } from '../core/i18n'
  import { dismissUpdate, installUpdate, updater } from '../core/updater.svelte'
  import { applyWebUpdate, webUpdate } from '../core/webupdate.svelte'
  import Icon from './Icon.svelte'

  const visible = $derived(
    (updater.status === 'available' && updater.dismissed !== updater.version) || updater.status === 'downloading',
  )
</script>

{#if webUpdate.available && !webUpdate.dismissed}
  <div class="bn island" role="status">
    <Icon name="save" size={22} />
    <div class="tx">
      <b>{tt('Вийшла нова версія{n}', { n: webUpdate.version ? ` ${webUpdate.version}` : '' })}</b>
      <small>{tt('Сторінка оновиться за мить. Нотатки збережуться.')}</small>
    </div>
    <button class="ghost" onclick={() => (webUpdate.dismissed = true)}>{tt('Пізніше')}</button>
    <button class="pr" onclick={applyWebUpdate}>{tt('Оновити')}</button>
  </div>
{:else if visible}
  <div class="bn island" role="status">
    <Icon name="save" size={22} />
    <div class="tx">
      {#if updater.status === 'downloading'}
        <b>{updater.installing ? tt('Встановлення оновлення…') : tt('Завантаження оновлення…')}</b>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={updater.progress >= 0 ? Math.round(updater.progress * 100) : undefined}>
          <span class:ind={updater.progress < 0} style={updater.progress >= 0 ? `width:${Math.round(updater.progress * 100)}%` : undefined}></span>
        </div>
        <small>{tt('{n}Застосунок перезапуститься сам.', { n: updater.progress >= 0 && !updater.installing ? `${Math.round(updater.progress * 100)}% · ` : '' })}</small>
      {:else}
        <b>{tt('Доступна нова версія {version}', { version: updater.version })}</b>
        <small>{tt('Оновлення встановиться поверх і збереже ваші нотатки.')}</small>
      {/if}
    </div>
    {#if updater.status === 'available'}
      <button class="ghost" onclick={dismissUpdate}>{tt('Пізніше')}</button>
      <button class="pr" onclick={installUpdate}>{tt('Оновити')}</button>
    {/if}
  </div>
{/if}

<style>
  .bn {
    position: fixed;
    z-index: 45;
    left: 0;
    right: 0;
    margin: 0 auto;
    bottom: 96px;
    width: min(460px, calc(100vw - 24px));
    padding: 12px 12px 12px 16px;
    border-radius: var(--r-dlg, 28px);
    border: 1px solid var(--bd);
    background: var(--fl);
    display: flex;
    align-items: center;
    gap: 12px;
    box-shadow: var(--sh2);
    animation: pop 160ms ease-out;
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
  /* Смужка заповнюється синім, як увімкнений перемикач */
  .bar {
    height: 8px;
    border-radius: 4px;
    background: var(--fl2);
    border: 1px solid var(--bd);
    overflow: hidden;
    margin: 4px 0;
  }
  .bar span {
    display: block;
    height: 100%;
    width: 0;
    border-radius: 4px;
    background: var(--accent);
    transition: width 200ms;
  }
  .bar span.ind {
    width: 40%;
    animation: slide 1.1s ease-in-out infinite;
  }
  @keyframes slide {
    from {
      margin-left: -40%;
    }
    to {
      margin-left: 100%;
    }
  }
  .ghost {
    background: var(--cbtn);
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
