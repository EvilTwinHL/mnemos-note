<script lang="ts">
  import { tt } from '../core/i18n'
  import { dateTime, notesWord, snippet } from '../core/format'
  import { cycleSort, filterMenuItems, listMenuItems, newNoteMenuItems, noteMenuItems, sortLabel } from '../core/menus'
  import {
    app,
    clearTagFilter,
    createNote,
    descendantIds,
    folderLabel,
    menuAt,
    noteTitle,
    openMenu,
    openNote,
    queryTerms,
    restoreNote,
    setView,
    subfolders,
    updateNote,
    trashDays,
    viewCrumbs,
    visibleNotes,
  } from '../core/store.svelte'
  import { hueFor } from '../core/hues'
  import { remindOf } from '../core/reminders'
  import { isLocalOnly, type Note } from '../core/types'
  import { highlightSnippet } from '../core/search'
  import { attachedTexts } from '../core/docindex.svelte'
  import CollIcon from './CollIcon.svelte'
  import Icon from './Icon.svelte'
  import TagStrip from './TagStrip.svelte'
  import { longpress } from './longpress'
  import SelectBar from './SelectBar.svelte'
  import { clearSelection, selectClick, selection, startSelection } from '../core/selection.svelte'

  const notes = $derived(visibleNotes())
  const crumbs = $derived(viewCrumbs())
  const isTrash = $derived(app.view.kind === 'trash')
  const terms = $derived(queryTerms())
  // Підтеки відкритої теки: чіпи для фільтра й (за бажанням) групи з заголовками
  const subs = $derived(subfolders())
  const showChips = $derived(app.view.kind === 'collection' && app.includeSub && subs.length > 0)
  // Вкладені теки показуємо рядками над нотатками, а нотатки лише цієї теки; вкладені нотатки можна ввімкнути в меню «…»
  const showFolders = $derived(app.view.kind === 'collection' && !app.includeSub && subs.length > 0 && !app.query.trim() && !app.tags.length)
  const grouped = $derived(showChips && app.groupSub && !app.subFilter)
  let collapsed = $state<Record<string, boolean>>({})
  const groups = $derived.by(() => {
    if (!grouped) return []
    const owner = new Map<string, string>()
    for (const s of subs) for (const id of descendantIds(s.id)) owner.set(id, s.id)
    const own: Note[] = []
    const by = new Map<string, Note[]>()
    for (const n of notes) {
      const g = owner.get(n.collectionId)
      if (!g) own.push(n)
      else by.set(g, [...(by.get(g) ?? []), n])
    }
    const out: { id: string; label: string; color?: string; notes: Note[] }[] = []
    if (own.length) out.push({ id: 'own', label: tt('У цій теці'), notes: own })
    for (const s of subs) if (by.get(s.id)?.length) out.push({ id: s.id, label: s.name, color: s.color, notes: by.get(s.id)! })
    return out
  })
  const pickSub = (id: string) => (app.subFilter = app.subFilter === id ? null : id)
  const rowMenu = (n: Note) => [{ label: tt('Вибрати'), icon: 'tick', run: () => startSelection(n.id) }, { sep: true }, ...noteMenuItems(n)]
  /** Позначка про заплановане нагадування */
  const remindText = (n: (typeof notes)[number]) => {
    const r = remindOf(n)
    return r && !r.fired ? ` · ⏰ ${dateTime(r.at)}` : ''
  }
</script>

<section class="lc island" aria-label={tt('Список нотаток')}>
  <div class="lh">
    <div class="ttl">
      <b>{crumbs[crumbs.length - 1]}</b>
      <span class="cnt">{notesWord(notes.length)}</span>
    </div>
    <button class="ib" class:act={selection.on} aria-pressed={selection.on} aria-label={tt('Вибрати кілька')} title={tt('Вибрати кілька')} onclick={() => (selection.on ? clearSelection() : startSelection())}><Icon name="check" size={16} /></button>
    <button class="ib" onclick={cycleSort} aria-label={tt('Сортування: {sortLabel}', { sortLabel: sortLabel() })} title={tt('Сортування: {sortLabel}', { sortLabel: sortLabel() })}><Icon name="sort" size={16} /></button>
    {#if !isTrash}
      <button class="ib" aria-label={tt('Нова нотатка')} onclick={() => openNote(createNote().id)} oncontextmenu={(e) => (e.preventDefault(), menuAt(e.currentTarget, newNoteMenuItems(app.view.kind === 'collection' ? app.view.id : null), { align: 'right' }))}><Icon name="noteplus" size={17} /></button>
    {/if}
    <button class="ib" aria-label={tt('Ще')} onclick={(e) => menuAt(e.currentTarget, listMenuItems(), { align: 'right' })}><Icon name="more" size={16} /></button>
  </div>
  <div class="sr">
    <Icon name="search" size={15} />
    <input placeholder={tt('Пошук: слова, #тег, тека:…')} aria-label={tt('Пошук у списку')} bind:value={app.query} />
    {#if app.tags.length}<button class="tg" onclick={clearTagFilter} title={tt('Скинути теги')}>{app.tags.length === 1 ? '#' + app.tags[0] : app.tags.length + tt(' тегів')}<Icon name="close" size={12} /></button>{/if}
    <button class="fl" aria-label={tt('Фільтри пошуку')} onclick={(e) => menuAt(e.currentTarget, filterMenuItems(), { align: 'right' })}><Icon name="sliders" size={15} /></button>
  </div>
  {#if isTrash}
    <div class="inf"><Icon name="info" size={16} /><span>{tt('Нотатки в кошику видаляються назавжди через {trashDays} днів.', { trashDays })}</span></div>
  {/if}
  {#if showChips}
    <div class="sf" role="group" aria-label={tt('Підтеки')}>
      <button class="c" class:on={!app.subFilter} onclick={() => (app.subFilter = null)}>{tt('Усі')}</button>
      {#each subs as s (s.id)}
        <button class="c" class:on={app.subFilter === s.id} onclick={() => pickSub(s.id)}><i style="background:{hueFor(s.color, app.dark)}"></i>{s.name}<em>{s.count}</em></button>
      {/each}
    </div>
  {/if}
  {#snippet row(n: Note, base?: string)}
    <div class="tl" class:on={app.selectedId === n.id && !selection.on} class:picked={selection.ids.includes(n.id)} class:rem={!!remindOf(n) && !remindOf(n)?.fired}>
      <button
        class="open"
        data-note={n.id}
        aria-pressed={selection.on ? selection.ids.includes(n.id) : undefined}
        use:longpress={(x, y) => openMenu({ x, y, items: rowMenu(n) })}
        onmousedown={(e) => {
          // Миша не ставить фокус на рядок: інакше Shift (зокрема його автоповтор під час кліку) малює рамку.
          // Клавіатурою (Tab) фокус і обведення працюють як раніше.
          e.preventDefault()
          ;(document.activeElement as HTMLElement | null)?.blur?.()
        }}
        onclick={(e) => selectClick(e, n.id) || openNote(n.id)}
        oncontextmenu={(e) => {
          e.preventDefault()
          openMenu({ x: e.clientX, y: e.clientY, items: rowMenu(n) })
        }}
      >
        <b>{#if selection.on}<span class="box" class:on={selection.ids.includes(n.id)} aria-hidden="true">{#if selection.ids.includes(n.id)}<Icon name="tick" size={11} />{/if}</span>{/if}{#if n.pinned}<Icon name="pin" size={13} />{/if}{#if n.fav}<Icon name="star" size={13} />{/if}{#if n.icon}<CollIcon col={{ icon: n.icon }} size={16} gap />{/if}{noteTitle(n)}</b>
        {#if terms.length && highlightSnippet(n, terms, attachedTexts)}
          <small class="hl">{@html highlightSnippet(n, terms, attachedTexts)}</small>
        {:else}
          <small>{snippet(n) || tt('Порожня нотатка')}</small>
        {/if}
        <small class="d">{#if folderLabel(n, base)}{@const fl = folderLabel(n, base)!}<span class="fd"><i style="background:{hueFor(fl.color, app.dark)}"></i>{fl.text}</span>{' · '}{/if}{dateTime(n.updated)}{n.tags[0] ? ` · #${n.tags[0]}` : ''}{isLocalOnly(n) ? tt(' · лише тут') : ''}{remindText(n)}</small>
      </button>
      {#if !isTrash}
        <button class="pnb" class:on={n.pinned} aria-label={n.pinned ? tt('Відкріпити') : tt('Закріпити зверху списку')} title={n.pinned ? tt('Відкріпити від верху списку') : tt('Закріпити зверху списку')} onclick={() => updateNote(n.id, { pinned: !n.pinned })}><Icon name="pin" size={15} /></button>
      {/if}
      {#if isTrash}
        <button class="gh" onclick={() => restoreNote(n.id)}><Icon name="restore" size={15} />{tt('Відновити')}</button>
      {/if}
    </div>
  {/snippet}
  <div class="rows" class:picking={selection.on} data-notes>
    {#if showFolders}
      {#each subs as s (s.id)}
        {@const col = app.collections.find((c) => c.id === s.id)}
        <button class="fr" onclick={() => setView({ kind: 'collection', id: s.id })}>
          <span class="fic" style="color:{hueFor(s.color, app.dark)}">{#if col}<CollIcon {col} size={18} />{:else}<Icon name="folder" size={18} />{/if}</span>
          <span class="fn">{s.name}</span>
          <span class="fc">{s.count}</span>
          <Icon name="chev-r" size={13} />
        </button>
      {/each}
    {/if}
    {#if grouped}
      {#each groups as g (g.id)}
        <button class="gt" aria-expanded={!collapsed[g.id]} onclick={() => (collapsed[g.id] = !collapsed[g.id])}>
          <Icon name={collapsed[g.id] ? 'chev-r' : 'chev-d'} size={13} />
          {#if g.id !== 'own'}<i style="background:{hueFor(g.color, app.dark)}"></i>{/if}
          <span>{g.label}</span><em>{g.notes.length}</em>
        </button>
        {#if !collapsed[g.id]}
          {#each g.notes as n (n.id)}{@render row(n, g.id === 'own' ? undefined : g.id)}{/each}
        {/if}
      {:else}
        <p class="none">{tt('Тут ще немає нотаток')}</p>
      {/each}
    {:else}
      {#each notes as n (n.id)}
        {@render row(n)}
      {:else}
        <p class="none">
          {app.query || app.tags.length ? tt('Нічого не знайдено') : isTrash ? tt('Кошик порожній') : tt('Тут ще немає нотаток')}
        </p>
      {/each}
    {/if}
  </div>  {#if !isTrash}<TagStrip />{/if}
  <SelectBar visible={notes.map((n) => n.id)} />
</section>

<style>
  .tl.picked {
    background: var(--hv);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .open {
    user-select: none;
  }
  /* Під час виділення рамка фокуса лише заважає: вибране видно за галочкою */
  .picking .open:focus-visible {
    outline: none;
  }
  .box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 15px;
    height: 15px;
    margin-right: 7px;
    vertical-align: -2px;
    border-radius: 4px;
    border: 1.5px solid var(--ink2);
  }
  .box.on {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--oninv);
  }
  .ib.act {
    background: var(--inv);
    color: var(--oninv);
  }
  .lc {
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
  .lh {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 42px;
    padding: 0 10px 0 18px;
    flex: none;
  }
  .ttl {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .lh b {
    font-size: 15px;
    line-height: 20px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cnt {
    font-size: 12px;
    line-height: 16px;
    color: var(--ink2);
    white-space: nowrap;
  }
  .gh {
    height: 28px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--bd);
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 500;
    flex: none;
    white-space: nowrap;
  }
  .ib {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    flex: none;
  }
  .ib:hover {
    background: var(--hv);
  }
  .sr {
    margin: 0 12px 8px;
    height: 28px;
    border-radius: 8px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    color: var(--ink2);
    flex: none;
  }
  .sr input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: none;
    font-size: 13px;
    color: var(--ink);
  }
  .tg {
    height: 22px;
    padding: 0 8px;
    border-radius: 11px;
    background: var(--mk);
    color: var(--onmk);
    font-size: 12px;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .inf {
    margin: 0 12px 8px;
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--hv);
    display: flex;
    gap: 10px;
    font-size: 13px;
    line-height: 18px;
    align-items: flex-start;
    flex: none;
  }
  .rows {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  /* Вкладена тека як рядок списку */
  .fr {
    width: 100%;
    height: 36px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    border-top: 1px solid var(--bd);
    text-align: left;
    color: var(--ink);
  }
  .fr:hover {
    background: var(--hv);
  }
  .fr :global(.i) {
    color: var(--ink2);
  }
  .fic {
    display: flex;
    flex: none;
  }
  .fic :global(.i) {
    color: inherit;
  }
  .fn {
    flex: 1;
    min-width: 0;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .fc {
    font-size: 12px;
    color: var(--ink2);
  }
  .tl {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 0 12px 0 0;
    border-top: 1px solid var(--bd);
    min-width: 0;
  }
  /* Нотатка з активним нагадуванням: кольорова смужка зліва */
  .pnb {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    opacity: 0;
  }
  .tl:hover .pnb,
  .pnb.on,
  .pnb:focus-visible {
    opacity: 1;
  }
  .pnb:hover {
    background: var(--hv);
    color: var(--ink);
  }
  .pnb.on {
    color: var(--ink);
  }
  .tl.rem {
    box-shadow: inset 3px 0 0 #e0792e;
  }
  .tl.on {
    background: var(--fl2);
  }
  .open {
    flex: 1;
    min-width: 0;
    padding: 9px 16px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .open b {
    font-size: 14px;
    line-height: 19px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sf {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 12px 8px;
    flex: none;
    max-height: 74px;
    overflow: hidden;
  }
  .sf .c {
    height: 28px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--bd);
    font-size: 12px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    max-width: 100%;
  }
  .sf .c:hover {
    background: var(--hv);
  }
  .sf .c.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .sf .c i,
  .gt i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
  }
  .sf .c em,
  .gt em {
    font-style: normal;
    color: var(--ink2);
  }
  .sf .c.on em {
    color: inherit;
    opacity: 0.8;
  }
  .gt {
    width: 100%;
    height: 28px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.03em;
    color: var(--ink2);
    background: var(--fl2);
    border-bottom: 1px solid var(--bd);
    text-align: left;
  }
  .gt span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-transform: uppercase;
  }
  .gt:hover {
    background: var(--hv);
  }
  .open small.d {
    font-size: 11px;
    line-height: 15px;
    margin-top: 1px;
    opacity: 0.9;
  }
  .fd {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--ink2);
    font-weight: 400;
  }
  .fd i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
  }
  /* Три ступені: назва (яскрава, жирна) → початок тексту (спокійніший) → службовий рядок (дрібний і тьмяний) */
  .open small {
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .none {
    padding: 24px;
    text-align: center;
    color: var(--ink2);
    font-size: 13px;
  }
  .fl {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .fl:hover {
    background: var(--hv);
  }
  .hl :global(mark) {
    background: rgba(255, 213, 79, 0.55);
    color: inherit;
    border-radius: 3px;
    padding: 0 1px;
  }
</style>
