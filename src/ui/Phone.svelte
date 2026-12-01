<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import {
    app,
    createNote,
    openNote,
    setView,
    viewCount,
  } from '../core/store.svelte'
  import { INBOX_ID } from '../core/types'
  import DetailsPanel from './DetailsPanel.svelte'
  import Icon from './Icon.svelte'
  import PhoneEditor from './PhoneEditor.svelte'
  import PhoneList from './PhoneList.svelte'
  import PhoneTree from './PhoneTree.svelte'
  import PhoneViews from './PhoneViews.svelte'
  import { onMount } from 'svelte'
  import { registry } from '../core/modules.svelte'

  const inInbox = $derived(app.view.kind === 'collection' && app.view.id === INBOX_ID)
  const showDock = $derived(app.pane !== 'editor')

  // Довге натискання на «+» відкриває «Швидку нотатку» замість повної
  let held = false
  let holdTimer: ReturnType<typeof setTimeout> | undefined
  function startHold() {
    held = false
    holdTimer = setTimeout(() => {
      held = true
      app.captureOpen = true
    }, 500)
  }
  function endHold() {
    clearTimeout(holdTimer)
  }

  function goNotes() {
    if (app.pane === 'list' && !inInbox) return
    setView({ kind: 'all' })
  }

  void viewCount
  // Застосунок на телефоні відкривається зі списку тек
  onMount(() => {
    if (!app.selectedId) app.pane = 'tree'
  })
</script>

<div class="pshell">
  {#if app.pane === 'list'}
    <PhoneList />
  {:else if app.pane === 'tree'}
    <PhoneTree />
  {:else if app.pane === 'views'}
    <PhoneViews />
  {:else}
    <PhoneEditor />
  {/if}

  {#if showDock}
    <div class="dockw">
      <nav class="dock island" aria-label={tt('Розділи')}>
        <button class="dki" class:on={app.pane === 'tree'} onclick={() => (app.pane = 'tree')}><Icon name="folder" size={22} />{tt('Теки')}</button>
        {#if registry.enabled['diary']}
          <button class="dki" onclick={() => (app.tool = 'diary')}><Icon name="book" size={22} />{tt('Щоденник')}</button>
        {:else}
          <button class="dki" class:on={app.pane === 'list' && !inInbox} onclick={goNotes}><Icon name="note" size={22} />{tt('Нотатки')}</button>
        {/if}
        <button
          class="add"
          aria-label={tt('Створити нотатку')}
          title={tt('Довге натискання: швидка нотатка')}
          onpointerdown={startHold}
          onpointerup={endHold}
          onpointerleave={endHold}
          onpointercancel={endHold}
          oncontextmenu={(e) => e.preventDefault()}
          onclick={() => (held ? (held = false) : openNote(createNote().id))}
        ><Icon name="plus" size={26} /></button>
        {#if registry.enabled['joint']}
          <!-- «Спільні» замість «Модулів»; решта інструментів: «Налаштування» → «Модулі» -->
          <button class="dki" onclick={() => (app.tool = 'joint')}><Icon name="users" size={22} />{tt('Спільні')}</button>
        {:else}
          <button class="dki" class:on={app.pane === 'views'} onclick={() => (app.pane = 'views')}><Icon name="module" size={22} />{tt('Модулі')}</button>
        {/if}
        <button class="dki" onclick={() => (app.settingsOpen = 'list')}><Icon name="sliders" size={22} />{tt('Налаштування')}</button>
      </nav>
    </div>
  {/if}

  {#if app.details}
    <button class="scrim" aria-label={tt('Закрити відомості')} onclick={() => (app.details = false)}></button>
    <div class="dlg sheet" use:dlgx role="dialog" aria-label={tt('Відомості')}>
      <DetailsPanel />
    </div>
  {/if}
</div>

<style>
  .pshell {
    position: absolute;
    inset: 0;
  }
  .dockw {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: max(18px, env(safe-area-inset-bottom));
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .dock {
    pointer-events: auto;
    width: 100%;
    max-width: 480px;
    height: 58px;
    border-radius: 29px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 8px;
  }
  .dki {
    width: 68px;
    height: 48px;
    border-radius: 26px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 10.5px;
    line-height: 13px;
    color: var(--ink2);
    position: relative;
  }
  .dki.on {
    background: var(--fl2);
    color: var(--ink);
    font-weight: 600;
  }
  .add {
    width: 52px;
    height: 52px;
    border-radius: 26px;
    background: var(--mk);
    color: var(--onmk);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .sheet {
    position: fixed;
    z-index: 41;
    left: 0;
    right: 0;
    bottom: max(10px, env(safe-area-inset-bottom));
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    max-height: 80%;
  }
</style>
