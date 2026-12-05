<script lang="ts">
  import type { Note } from '../core/types'
  import { tt } from '../core/i18n'
  import { relDate, notesWord, snippet } from '../core/format'
  import { cycleSort, filterMenuItems, listMenuItems, moveNoteDialog, noteMenuItems, sortLabel } from '../core/menus'
  import {
    allTags,
    app,
    clearTagFilter,
    toggleTagFilter,
    collectionPath,
    createNote,
    folderLabel,
    menuAt,
    noteTitle,
    openMenu,
    openNote,
    queryTerms,
    restoreNote,
    setView,
    subfolders,
    trashNote,
    updateNote,
    viewCrumbs,
    visibleNotes,
  } from '../core/store.svelte'
  import { INBOX_ID } from '../core/types'
  import { hueFor } from '../core/hues'
  import { remindOf } from '../core/reminders'
  import { highlightSnippet } from '../core/search'
  import { attachedTexts } from '../core/docindex.svelte'
  import CollIcon from './CollIcon.svelte'
  import Icon from './Icon.svelte'
  import TagMenu from './TagMenu.svelte'
  import { longpress } from './longpress'
  import SwipeRow from './SwipeRow.svelte'
  import SelectBar from './SelectBar.svelte'
  import { clearSelection, selection, startSelection, toggleSelected } from '../core/selection.svelte'

  const notes = $derived(visibleNotes())
  const pinned = $derived(notes.filter((n) => n.pinned))
  const rest = $derived(notes.filter((n) => !n.pinned))
  const crumbs = $derived(viewCrumbs())
  const title = $derived(crumbs[crumbs.length - 1])
  const isTrash = $derived(app.view.kind === 'trash')
  const isArchive = $derived(app.view.kind === 'archive')
  const subs = $derived(subfolders())
  const showSubs = $derived(app.view.kind === 'collection' && app.includeSub && subs.length > 0)
  // Вкладені теки рядками над нотатками, а в списку лише нотатки цієї теки
  const showFolders = $derived(app.view.kind === 'collection' && !app.includeSub && subs.length > 0 && !app.query.trim() && !app.tags.length)
  const topTags = $derived(app.tags.length ? app.tags.map((tag) => ({ tag })) : (app.pinnedTags.length ? app.pinnedTags.slice(0, 3).map((tag) => ({ tag })) : allTags().slice(0, 3)))
  const terms = $derived(queryTerms())

  // Кнопка «назад»: на рівень вище в дереві або до екрана тек
  const parent = $derived.by(() => {
    if (app.view.kind !== 'collection') return undefined
    const path = collectionPath(app.view.id)
    return path.length > 1 ? path[path.length - 2] : undefined
  })

  function back() {
    if (parent) setView({ kind: 'collection', id: parent.id })
    else app.pane = 'tree'
  }

  async function pasteNew() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) return
      createNote({ text })
    } catch {
      openNote(createNote().id)
    }
  }

  const sub = $derived(crumbs.length > 1 ? `${notesWord(notes.length)} · ${crumbs.slice(0, -1).join(' › ')}` : notesWord(notes.length))
  const rowMenu = (n: Note) => [{ label: tt('Вибрати'), icon: 'tick', run: () => startSelection(n.id) }, { sep: true }, ...noteMenuItems(n)]
</script>

<div class="scr">
  <div class="hd">
    <button class="chp" onclick={back}>
      <Icon name="chev-l" size={22} />{parent ? parent.name : tt('Теки')}
    </button>
    <span class="sp"></span>
    <button class="rb" class:on={app.searchOpen} aria-label={tt('Пошук')} onclick={() => (app.searchOpen = !app.searchOpen)}><Icon name="search" size={22} /></button>
    <button class="rb" aria-label={tt('Ще')} onclick={(e) => menuAt(e.currentTarget, listMenuItems(), { align: 'right' })}><Icon name="more" size={22} /></button>
  </div>
  <h1>{title}</h1>
  <div class="sub">{sub}</div>

  {#if app.searchOpen}
    <div class="sr">
      <Icon name="search" size={20} />
      <!-- svelte-ignore a11y_autofocus -->
      <input placeholder={tt('Пошук: слова, #тег, тека:…')} aria-label={tt('Пошук')} bind:value={app.query} autofocus />
      <button class="flt" aria-label={tt('Фільтри пошуку')} onclick={(e) => menuAt(e.currentTarget, filterMenuItems(), { align: 'right' })}><Icon name="sliders" size={20} /></button>
    </div>
  {/if}

  <div class="chips">
    {#if showSubs}
      <button class="cp" class:on={!app.subFilter} onclick={() => (app.subFilter = null)}>{tt('Усі')}</button>
      {#each subs as s (s.id)}
        <button class="cp" class:on={app.subFilter === s.id} onclick={() => (app.subFilter = app.subFilter === s.id ? null : s.id)}><span class="sdot" style="background:{hueFor(s.color, app.dark)}"></span>{s.name} {s.count}</button>
      {/each}
    {/if}
    <button class="cp" class:on={!app.tags.length} onclick={clearTagFilter}>{showSubs ? tt('Усі теги') : tt('Усі')}</button>
    {#each topTags as t (t.tag)}
      <button class="cp" class:on={app.tags.includes(t.tag)} onclick={() => toggleTagFilter(t.tag)}>#{t.tag}</button>
    {/each}
    <button class="cp" aria-label={tt('Усі теги')} onclick={() => (app.tagMenu = true)}><Icon name="tagicon" size={16} />{tt('Теги')}</button>
    <button class="cp" onclick={cycleSort}><Icon name="sort" size={16} />{sortLabel()}</button>
    <button class="cp" class:on={selection.on} aria-pressed={selection.on} onclick={() => (selection.on ? clearSelection() : startSelection())}><Icon name="check" size={16} />{tt('Вибрати')}</button>
  </div>

  <div class="sc">
    {#if showFolders}
      <div class="fl2">
        {#each subs as s (s.id)}
          {@const col = app.collections.find((c) => c.id === s.id)}
          <button class="fr2" onclick={() => setView({ kind: 'collection', id: s.id })}>
            <span class="fic" style="color:{hueFor(s.color, app.dark)}">{#if col}<CollIcon {col} size={22} />{:else}<Icon name="folder" size={22} />{/if}</span>
            <span class="fn">{s.name}</span>
            <span class="fcnt">{s.count}</span>
            <Icon name="chev-r" size={16} />
          </button>
        {/each}
      </div>
    {/if}
    {#if !notes.length && !showFolders}
      <div class="emp">
        <div class="big"><Icon name="note" size={30} /></div>
        <b>{app.query || app.tags.length ? tt('Нічого не знайдено') : isTrash ? tt('Кошик порожній') : tt('Нотаток немає')}</b>
        <span>{app.query || app.tags.length ? tt('Спробуйте змінити пошук або фільтр') : isTrash ? tt('Видалені нотатки тримаються тут 30 днів') : tt('Створіть нову або вставте текст із буфера')}</span>
        {#if !isTrash && !app.query && !app.tags.length}<button class="pr" onclick={() => openNote(createNote().id)}>{tt('Створити')}</button>{/if}
      </div>
    {/if}

    {#snippet card(n: (typeof notes)[number])}
      <SwipeRow>
        <button class="card" class:picked={selection.ids.includes(n.id)} aria-pressed={selection.on ? selection.ids.includes(n.id) : undefined} class:rem={!!remindOf(n) && !remindOf(n)?.fired} use:longpress={(x, y) => openMenu({ x, y, items: rowMenu(n) })} onclick={() => (selection.on ? toggleSelected(n.id) : openNote(n.id))} oncontextmenu={(e) => { e.preventDefault(); openMenu({ x: e.clientX, y: e.clientY, items: rowMenu(n) }) }}>
          <span class="ct">
            {#if selection.on}<span class="box" class:on={selection.ids.includes(n.id)} aria-hidden="true">{#if selection.ids.includes(n.id)}<Icon name="tick" size={13} />{/if}</span>{/if}{#if n.pinned}<Icon name="pin" size={16} />{/if}{#if n.fav}<Icon name="star" size={16} />{/if}
            {#if n.icon}<CollIcon col={{ icon: n.icon }} size={18} gap />{/if}<span>{noteTitle(n)}</span>
          </span>
          {#if terms.length && highlightSnippet(n, terms, attachedTexts)}
            <span class="cv hl">{@html highlightSnippet(n, terms, attachedTexts)}</span>
          {:else if snippet(n)}<span class="cv">{snippet(n)}</span>{/if}
          <span class="cm">
            {#if folderLabel(n)}{@const fl = folderLabel(n)!}<span class="fd"><i style="background:{hueFor(fl.color, app.dark)}"></i>{fl.text}</span>{/if}
            <span>{relDate(n.updated)}</span>
            {#if n.tags[0]}<span class="tag">#{n.tags[0]}</span>{/if}
            {#if n.source}<span class="src">{n.source}</span>{/if}
          </span>
        </button>
        {#snippet actions()}
          {#if isTrash}
            <button class="a mk" onclick={() => restoreNote(n.id)}><Icon name="restore" size={22} />{tt('Відновити')}</button>
          {:else}
            <button class="a fl" onclick={() => moveNoteDialog(n.id)}><Icon name="folder" size={22} />{tt('Тека')}</button>
            <button class="a mk" onclick={() => updateNote(n.id, { archived: !n.archived })}><Icon name="archive" size={22} />{isArchive ? tt('З архіву') : tt('Архів')}</button>
            <button class="a dg" onclick={() => trashNote(n.id)}><Icon name="trash" size={22} />{tt('Видалити')}</button>
          {/if}
        {/snippet}
      </SwipeRow>
    {/snippet}

    {#if pinned.length}
      <div class="lab">{tt('Закріплені')}</div>
      {#each pinned as n (n.id)}{@render card(n)}{/each}
    {/if}
    {#if rest.length}
      {#if pinned.length}<div class="lab">{tt('Раніше')}</div>{/if}
      {#each rest as n (n.id)}{@render card(n)}{/each}
    {/if}
  </div>

  {#if !isTrash && !isArchive && !selection.on}
    <div class="tray">
      <button class="qp" onclick={pasteNew}><Icon name="paste" size={18} />{tt('Вставити з буфера')}</button>
    </div>
  {/if}
</div>
{#if app.tagMenu}<TagMenu anchor={undefined} />{/if}

<SelectBar visible={notes.map((n) => n.id)} />

<style>
  .box {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    margin-right: 8px;
    vertical-align: -4px;
    border-radius: 6px;
    border: 1.5px solid var(--ink2);
  }
  .box.on {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--oninv);
  }
  .card:focus-visible {
    outline: none;
  }
  .card.picked {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .scr {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding-bottom: calc(150px + env(safe-area-inset-bottom, 0px));
  }
  .scr > * {
    flex-shrink: 0;
  }
  .hd {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(env(safe-area-inset-top, 0px) + 6px) 12px 10px;
    flex: none;
  }
  .sp {
    flex: 1;
  }
  .chp {
    height: 44px;
    padding: 0 16px 0 8px;
    border-radius: 22px;
    background: var(--fl);
    border: 1px solid var(--bd);
    box-shadow: var(--sh);
    display: flex;
    align-items: center;
    gap: 2px;
    font-weight: 500;
    max-width: 60%;
    white-space: nowrap;
    overflow: hidden;
  }
  h1 {
    padding: 0 20px;
    font-size: 28px;
    line-height: 34px;
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sub {
    padding: 2px 20px 12px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .sr {
    margin: 0 16px 10px;
    height: 46px;
    border-radius: 23px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    color: var(--ink2);
    flex: none;
  }
  .sr input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: none;
    font-size: 16px;
    color: var(--ink);
  }
  .chips {
    display: flex;
    gap: 8px;
    padding: 0 16px 12px;
    overflow-x: auto;
    flex: none;
  }
  .cp {
    height: 36px;
    padding: 0 14px;
    border-radius: 18px;
    border: 1px solid var(--bd);
    background: var(--fl);
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    line-height: 18px;
    white-space: nowrap;
    flex: none;
  }
  .cp.on {
    background: var(--mk);
    color: var(--onmk);
    border-color: transparent;
    font-weight: 600;
  }
  .sc {
    flex: 1 0 auto;
  }
  .lab {
    padding: 6px 20px;
    font-size: 12px;
    line-height: 16px;
    font-weight: 600;
    color: var(--ink2);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .fl2 {
    margin: 0 16px 10px;
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 20px;
    overflow: hidden;
  }
  .fr2 {
    width: 100%;
    height: 48px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 16px;
    text-align: left;
    border-top: 1px solid var(--bd);
  }
  .fr2:first-child {
    border-top: 0;
  }
  .fic {
    display: flex;
    flex: none;
  }
  .fn {
    flex: 1;
    min-width: 0;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .fcnt {
    font-size: 13px;
    color: var(--ink2);
  }
  .card.rem {
    box-shadow: inset 4px 0 0 #e0792e;
  }
  .card {
    width: 100%;
    padding: 14px 16px;
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 20px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    text-align: left;
    height: 100%;
  }
  .ct {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 16px;
    line-height: 22px;
    min-width: 0;
  }
  .ct :global(.i) {
    color: var(--ink2);
  }
  .ct span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    flex: 1;
  }
  .cv {
    color: var(--ink2);
    font-size: 14px;
    line-height: 20px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .sdot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 6px;
  }
  .cm {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 12px;
    line-height: 16px;
    color: var(--ink2);
    margin-top: 4px;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }
  .fd {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  .fd i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
  }
  .tag {
    padding: 0 8px;
    height: 20px;
    border-radius: 10px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    color: var(--ink);
  }
  .src {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .a {
    width: 56px;
    border-radius: 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 11px;
    line-height: 13px;
    font-weight: 600;
    min-height: 96px;
  }
  .a.fl {
    background: var(--fl);
    border: 1px solid var(--bd);
  }
  .a.mk {
    background: var(--mk);
    color: var(--onmk);
  }
  .a.dg {
    background: var(--dg);
    color: var(--bg);
  }
  .tray {
    position: fixed;
    z-index: 4;
    right: 14px;
    /* Над нижньою панеллю: її висота 64 px плюс відступ знизу (на iPhone він більший за 18 px) */
    bottom: calc(max(2px, env(safe-area-inset-bottom, 0px) - 24px) + 60px + 10px);
  }
  .qp {
    height: 40px;
    padding: 0 16px 0 12px;
    border-radius: 20px;
    background: var(--inv);
    color: var(--oninv);
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 13px;
    box-shadow: var(--sh);
  }
  .emp {
    margin: 0 16px;
    padding: 28px 24px;
    border-radius: 24px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
  }
  .big {
    width: 64px;
    height: 64px;
    border-radius: 32px;
    background: var(--mk);
    color: var(--onmk);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .emp b {
    font-size: 20px;
    line-height: 26px;
  }
  .emp span {
    font-size: 14px;
    line-height: 20px;
    color: var(--ink2);
  }
  .pr {
    margin-top: 8px;
    height: 44px;
    padding: 0 24px;
    border-radius: 22px;
    background: var(--ink);
    color: var(--bg);
    font-weight: 600;
  }
  /* на широкому планшеті контент не розтягується */
  @media (min-width: 640px) {
    .hd,
    h1,
    .sub,
    .chips,
    .sc,
    .sr {
      max-width: 640px;
      margin-left: auto;
      margin-right: auto;
      width: 100%;
    }
  }
  .flt {
    width: 36px;
    height: 36px;
    border-radius: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    color: var(--ink2);
  }
  .hl :global(mark) {
    background: rgba(255, 213, 79, 0.55);
    color: inherit;
    border-radius: 3px;
    padding: 0 1px;
  }
</style>
