<script lang="ts">
  import { untrack } from 'svelte'
  import { tt } from '../core/i18n'
  import { app } from '../core/store.svelte'
  import { archiveSelected, clearSelection, moveSelected, purgeSelected, restoreSelected, selection, tagSelected, trashSelected } from '../core/selection.svelte'
  import Icon from './Icon.svelte'

  /** Усі нотатки, які зараз показує список */
  let { visible }: { visible: string[] } = $props()

  const isTrash = $derived(app.view.kind === 'trash')
  const isArchive = $derived(app.view.kind === 'archive')
  const count = $derived(selection.ids.length)

  // Інший розділ чи пошук: попереднє виділення вже не видно, тож знімаємо його
  $effect(() => {
    void [app.view.kind, (app.view as { id?: string }).id, app.query, app.tags.length]
    untrack(clearSelection)
  })

  function onKey(e: KeyboardEvent) {
    if (selection.on && e.key === 'Escape') clearSelection()
  }
</script>

<svelte:window onkeydown={onKey} />

{#if selection.on}
  <div class="bar" role="toolbar" aria-label={tt('Дії з виділеними нотатками')}>
    <div class="head">
      <button class="x" aria-label={tt('Скасувати виділення')} onclick={clearSelection}><Icon name="close" size={16} /></button>
      <b>{tt('Вибрано: {n}', { n: count })}</b>
      <button class="all" onclick={() => ((selection.ids = [...visible]), (selection.on = true))}>{tt('Вибрати всі')}</button>
    </div>
    <div class="acts">
      {#if isTrash}
        <button disabled={!count} onclick={restoreSelected}><Icon name="restore" size={17} /><span>{tt('Відновити')}</span></button>
        <button class="dg" disabled={!count} onclick={purgeSelected}><Icon name="trash" size={17} /><span>{tt('Видалити')}</span></button>
      {:else}
        <button disabled={!count} onclick={moveSelected}><Icon name="folder" size={17} /><span>{tt('Тека')}</span></button>
        <button disabled={!count} onclick={(e) => tagSelected({ x: e.clientX, y: e.clientY })}><Icon name="tag" size={17} /><span>{tt('Тег')}</span></button>
        <button disabled={!count} onclick={() => archiveSelected(!isArchive)}><Icon name="archive" size={17} /><span>{isArchive ? tt('З архіву') : tt('Архів')}</span></button>
        <button class="dg" disabled={!count} onclick={trashSelected}><Icon name="trash" size={17} /><span>{tt('У кошик')}</span></button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bar {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border-top: 1px solid var(--bd);
    background: var(--fl);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .head b {
    flex: 1;
  }
  .x {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .all {
    height: 26px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cbtn);
    font-size: 12.5px;
  }
  .acts {
    display: flex;
    gap: 6px;
  }
  .acts button {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 2px;
    border-radius: 9px;
    border: 1px solid var(--cbd);
    background: var(--cbtn);
    font-size: 11.5px;
    line-height: 14px;
  }
  .acts button:disabled {
    opacity: 0.4;
  }
  .acts .dg {
    color: var(--dg);
  }
  /* Телефон: панель поверх нижнього меню */
  :global(.phone) .bar {
    position: fixed;
    z-index: 35;
    left: 8px;
    right: 8px;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    border: 1px solid var(--bd);
    border-radius: 18px;
    box-shadow: var(--sh2);
  }
  :global(.phone) .acts button {
    min-height: 48px;
  }
</style>
