<script lang="ts">
  import { tt } from '../core/i18n'
  import { notesWord, plural } from '../core/format'
  import { listMenuItems } from '../core/menus'
  import {
    allTags,
    app,
    childrenOf,
    startNewCollection,
    setView,
    viewCount,
  } from '../core/store.svelte'
  import { INBOX_ID } from '../core/types'
  import Icon from './Icon.svelte'
  import TagTree from './TagTree.svelte'
  import TreeNode from './TreeNode.svelte'

  const roots = $derived(childrenOf(null).filter((c) => c.id !== INBOX_ID))
  const total = $derived(viewCount('all'))
  const hasTags = $derived(allTags().length > 0)
  const colsCount = $derived(app.collections.filter((c) => c.id !== INBOX_ID).length)

  const tiles = [
    { kind: 'all', icon: 'note', label: tt('Усі') },
    { kind: 'fav', icon: 'star', label: tt('Улюблені') },
    { kind: 'archive', icon: 'archive', label: tt('Архів') },
    { kind: 'trash', icon: 'trash', label: tt('Кошик') },
  ] as const

  function add() {
    startNewCollection(null)
  }

  void listMenuItems
</script>

<div class="scr">
  <div class="hd">
    <h1>{tt('Теки')}</h1>
    <span class="sp"></span>
    <button class="rb" aria-label={tt('Пошук')} onclick={() => (app.paletteOpen = true)}><Icon name="search" size={22} /></button>
    <button class="rb" aria-label={tt('Теги')} onclick={() => (app.tagsOpen = true)}><Icon name="tagicon" size={22} /></button>
    <button class="rb" aria-label={tt('Нова тека')} onclick={add}><Icon name="plus" size={22} /></button>
  </div>
  <div class="sub">{colsCount} {plural(colsCount, [tt('тека'), tt('теки'), tt('тек')])} · {notesWord(total)}</div>

  <div class="tiles">
    {#each tiles as t (t.kind)}
      <button class="tile" onclick={() => setView({ kind: t.kind })}>
        <span class="top"><Icon name={t.icon} size={20} /><span class="n">{viewCount(t.kind)}</span></span>
        <b>{t.label}</b>
      </button>
    {/each}
  </div>

  <div class="body">
    {#if roots.length}
      <div class="tcard">
        {#each roots as col (col.id)}
          <TreeNode {col} root />
        {/each}
      </div>
    {:else}
      <div class="emp">
        <b>{tt('Тек ще немає')}</b>
        <span>{tt('Створіть першу, щоб розкласти нотатки за темами.')}</span>
        <button class="pr" onclick={add}>{tt('Створити')}</button>
      </div>
    {/if}
    {#if hasTags}
      <div class="tcard tgs"><TagTree /></div>
    {/if}
  </div>
</div>

<style>
  .scr {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
    --rh: 44px;
  }
  .hd {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(env(safe-area-inset-top, 0px) + 6px) 12px 10px 20px;
  }
  .sp {
    flex: 1;
  }
  h1 {
    margin-left: -10px;
    padding: 2px 14px 4px;
    border-radius: 22px;
    background: color-mix(in srgb, var(--bg) 55%, transparent);
    -webkit-backdrop-filter: blur(18px) saturate(1.5);
    backdrop-filter: blur(18px) saturate(1.5);
    font-size: 30px;
    line-height: 36px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .sub {
    padding: 0 20px 10px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    padding: 0 12px 8px;
  }
  .tile {
    min-width: 0;
    border-radius: 16px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    text-align: left;
    transition: transform var(--slow) var(--spring);
  }
  .tile:active {
    transform: scale(0.95);
  }
  .tile .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .tile b {
    font-size: 11.5px;
    line-height: 15px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tile .n {
    font-size: 13px;
    line-height: 16px;
    color: var(--ink2);
  }
  /* Дерево тек без власної рамки: на всю ширину екрана */
  .tcard {
    margin: 0 8px;
  }
  .emp {
    margin: 0 16px;
    padding: 24px;
    border-radius: 24px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
  }
  .emp span {
    color: var(--ink2);
    font-size: 14px;
  }
  .pr {
    margin-top: 6px;
    height: 44px;
    padding: 0 24px;
    border-radius: 22px;
    background: var(--ink);
    color: var(--bg);
    font-weight: 600;
  }
  @media (min-width: 640px) {
    .scr {
      padding-left: calc((100% - 640px) / 2);
      padding-right: calc((100% - 640px) / 2);
    }
  }
  .tgs {
    margin-top: 12px;
    padding-top: 8px;
    border-top: 1px solid var(--bd);
  }
</style>
