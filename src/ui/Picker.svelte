<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { hueFor } from '../core/hues'
  import { app, closePicker, flatTree } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  const picker = $derived(app.picker)
  const items = $derived(flatTree())
</script>

<svelte:window onkeydown={(e) => app.picker && e.key === 'Escape' && closePicker(undefined)} />

{#if picker}
  <button class="scrim" aria-label={tt('Закрити')} onclick={() => closePicker(undefined)}></button>
  <div class="dlg wrap pop" use:dlgx role="dialog" aria-modal="true" aria-label={picker.title}>
    <h2>{picker.title}</h2>
    <div class="list">
      {#if picker.allowRoot}
        <button class="pick" onclick={() => closePicker(null)}><Icon name="folder" size={20} />{tt('Корінь (без батьківської)')}</button>
      {/if}
      {#each items as { col, depth } (col.id)}
        <button
          class="pick"
          style="padding-left:{12 + depth * 20}px;--fc:{hueFor(col.color, app.dark)}"
          disabled={picker.exclude.includes(col.id)}
          onclick={() => closePicker(col.id)}
        >
          <span class="fi"><Icon name="folder" size={20} /></span>{col.name}
        </button>
      {/each}
    </div>
    <div class="foot"><button class="cancel" onclick={() => closePicker(undefined)}>{tt('Скасувати')}</button></div>
  </div>
{/if}

<style>
  .wrap {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
    padding: 20px 12px 12px;
    display: flex;
    flex-direction: column;
  }
  :global(.phone) .wrap {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  h2 {
    font-size: 20px;
    line-height: 26px;
    font-weight: 700;
    padding: 0 12px 10px;
  }
  .list {
    overflow-y: auto;
    max-height: 50vh;
    display: flex;
    flex-direction: column;
  }
  .pick {
    min-height: 44px;
    padding: 0 12px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
  }
  .pick:hover:not(:disabled) {
    background: var(--hv);
  }
  .fi {
    display: flex;
    color: var(--fc);
  }
  .fi :global(.i) {
    fill: var(--fc);
    fill-opacity: 0.22;
  }
  .foot {
    display: flex;
    justify-content: flex-end;
    padding: 10px 12px 0;
  }
  .cancel {
    background: var(--cbtn);
  }
  .cancel {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    border: 1px solid var(--cbd);
    font-weight: 600;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 16px;
  }
  :global(.desk) .pick {
    min-height: 30px;
    border-radius: 8px;
  }
  :global(.desk) .cancel {
    height: 30px;
    border-radius: 8px;
  }
</style>
