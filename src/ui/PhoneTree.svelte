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
    <span class="sp"></span>
    <button class="rb" aria-label={tt('Пошук')} onclick={() => (app.paletteOpen = true)}><Icon name="search" size={22} /></button>
    <button class="rb" aria-label={tt('Теги')} onclick={() => (app.tagsOpen = true)}><Icon name="tagicon" size={22} /></button>
    <button class="rb" aria-label={tt('Нова тека')} onclick={add}><Icon name="plus" size={22} /></button>
  </div>
  <h1>{tt('Теки')}</h1>
  <div class="sub">{colsCount} {plural(colsCount, [tt('тека'), tt('теки'), tt('тек')])} · {notesWord(total)}</div>

  <div class="tiles">
    {#each tiles as t (t.kind)}
      <button class="tile" onclick={() => setView({ kind: t.kind })}>
        <Icon name={t.icon} size={22} />
        <span><b>{t.label}</b><span class="n">{viewCount(t.kind)}</span></span>
      </button>
    {/each}
  </div>

  <div class="sc">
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
    display: flex;
    flex-direction: column;
    padding-top: env(safe-area-inset-top, 0px);
    padding-bottom: 92px;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 16px;
    height: 56px;
    flex: none;
  }
  .sp {
    flex: 1;
  }
  h1 {
    padding: 6px 20px 0;
    font-size: 32px;
    line-height: 38px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .sub {
    padding: 2px 20px 12px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .tiles {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding: 0 16px 12px;
    flex: none;
  }
  .tile {
    height: 64px;
    border-radius: 20px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 14px;
    text-align: left;
  }
  .tile b {
    display: block;
    font-size: 14px;
    line-height: 18px;
    font-weight: 600;
  }
  .tile .n {
    display: block;
    font-size: 12px;
    line-height: 16px;
    color: var(--ink2);
  }
  .sc {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-bottom: 24px;
    --rh: 44px;
  }
  .tcard {
    margin: 0 16px 10px;
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 20px;
    padding: 6px;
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
    .hd,
    h1,
    .sub,
    .tiles,
    .sc {
      max-width: 640px;
      margin-left: auto;
      margin-right: auto;
      width: 100%;
    }
  }
  .tgs {
    margin-top: 12px;
    padding: 8px 6px;
  }
</style>
