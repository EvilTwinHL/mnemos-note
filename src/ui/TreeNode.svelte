<script lang="ts">
  import { tt } from '../core/i18n'
  import TreeNode from './TreeNode.svelte'
  import { collectionMenuItems } from '../core/menus'
  import { hueFor } from '../core/hues'
  import {
    app,
    childrenOf,
    countNotesIn,
    menuAt,
    openMenu,
    setView,
  } from '../core/store.svelte'
  import { isSystemCollection, type Collection } from '../core/types'
  import Icon from './Icon.svelte'
  import CollIcon from './CollIcon.svelte'
  import { dragsort } from './dragsort'
  import { longpress } from './longpress'

  let { col, root = false }: { col: Collection; root?: boolean } = $props()

  let open = $state(true)
  const kids = $derived(childrenOf(col.id))
  const active = $derived(app.view.kind === 'collection' && app.view.id === col.id)
  const color = $derived(hueFor(col.color, app.dark))
</script>

<div class="tn" class:root style="--fc:{color}">
  <div
    class="tw"
    class:sel={active}
    role="presentation"
    data-cid={col.id}
    data-smart={col.smart !== undefined ? 1 : 0}
    use:dragsort={{ id: col.id, draggable: !isSystemCollection(col.id) }}
    use:longpress={(x, y) => openMenu({ x, y, items: collectionMenuItems(col) })}
    oncontextmenu={(e) => {
      e.preventDefault()
      openMenu({ x: e.clientX, y: e.clientY, items: collectionMenuItems(col) })
    }}
  >
    <button class="cv" aria-label={open ? tt('Згорнути') : tt('Розгорнути')} onclick={() => (open = !open)} disabled={!kids.length}>
      {#if kids.length}<Icon name={open ? 'chev-d' : 'chev-r'} size={13} />{/if}
    </button>
    <button class="nm" onclick={() => setView({ kind: 'collection', id: col.id })}>
      <span class="fi"><CollIcon {col} size={20} /></span>
      <span class="t">{col.name}</span>
      <span class="n2">{countNotesIn(col.id)}</span>
    </button>
    {#if active}
      <button class="more" aria-label={tt('Дії з текою')} onclick={(e) => menuAt(e.currentTarget, collectionMenuItems(col), { align: 'right' })}>
        <Icon name="more" size={18} />
      </button>
    {/if}
  </div>
  {#if open && kids.length}
    <div class="tk" style="--pc:{color}">
      {#each kids as c (c.id)}
        <TreeNode col={c} />
      {/each}
    </div>
  {/if}
</div>

<style>
  .tn {
    position: relative;
  }
  /* Підтеки: тонка вертикальна лінія кольору батьківської теки й невеликий відступ */
  .tk {
    margin-left: 7px;
    padding-left: 0;
    border-left: 1.5px solid color-mix(in srgb, var(--pc) 55%, transparent);
  }
  .tw {
    height: var(--rh);
    display: flex;
    align-items: center;
    gap: 1px;
    border-radius: 9px;
    min-width: 0;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  .tw.sel {
    background: var(--hv);
  }
  .tw.sel .t {
    font-weight: 500;
  }
  .tw:global(.dragging) {
    opacity: 0.45;
  }
  .tw:global([data-drop='before']) {
    box-shadow: inset 0 2px 0 var(--ink);
  }
  .tw:global([data-drop='after']) {
    box-shadow: inset 0 -2px 0 var(--ink);
  }
  .tw:global([data-drop='into']) {
    background: var(--hv);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .cv {
    width: 14px;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    flex: none;
  }
  .nm {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 7px;
    text-align: left;
  }
  .fi {
    display: flex;
    color: var(--fc);
  }
  .fi :global(.i) {
    fill: var(--fc);
    fill-opacity: 0.22;
  }
  .t {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: var(--fw);
    color: color-mix(in srgb, var(--ink) 84%, var(--bg));
  }
  .tw.sel .t {
    color: var(--ink);
  }
  .n2 {
    font-size: 12px;
    color: var(--ink2);
    font-weight: 400;
    padding-right: 4px;
  }
  .more {
    width: 28px;
    height: 100%;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 9px;
  }
  :global(html.dnd),
  :global(html.dnd) * {
    cursor: grabbing !important;
  }
</style>