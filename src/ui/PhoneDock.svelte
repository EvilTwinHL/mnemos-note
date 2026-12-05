<script lang="ts">
  // Плаваюче нижнє меню телефона: лежить поверх вмісту і лишається у Щоденнику, Планері та Налаштуваннях
  import { tt } from '../core/i18n'
  import { registry } from '../core/modules.svelte'
  import { app, createNote, openNote, setView } from '../core/store.svelte'
  import { INBOX_ID } from '../core/types'
  import Icon from './Icon.svelte'
  import { pill } from './pill'

  const inInbox = $derived(app.view.kind === 'collection' && app.view.id === INBOX_ID)
  const home = $derived(!app.tool && !app.settingsOpen)

  /** Перехід з будь-якого екрана: спершу закрити те, що відкрите */
  function go(open: () => void) {
    app.tool = null
    app.settingsOpen = null
    app.details = false
    open()
  }

  function goNotes() {
    if (home && app.pane === 'list' && !inInbox) return
    go(() => setView({ kind: 'all' }))
  }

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
</script>

<div class="dockw" class:over={!home}>
  <!-- Лише значки: підписи не вміщались; назви лишаються для читача екрана -->
  <nav class="dock" use:pill aria-label={tt('Розділи')}>
    <button class="dki" aria-label={tt('Теки')} class:on={home && app.pane === 'tree'} onclick={() => go(() => (app.pane = 'tree'))}><Icon name="folder" size={24} /></button>
    {#if registry.enabled['diary']}
      <button class="dki" aria-label={tt('Щоденник')} class:on={app.tool === 'diary'} onclick={() => go(() => (app.tool = 'diary'))}><Icon name="book" size={24} /></button>
    {:else}
      <button class="dki" aria-label={tt('Нотатки')} class:on={home && app.pane === 'list' && !inInbox} onclick={goNotes}><Icon name="note" size={24} /></button>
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
      onclick={() => (held ? (held = false) : go(() => openNote(createNote().id)))}
    ><Icon name="plus" size={26} /></button>
    {#if registry.enabled['joint']}
      <!-- «Планер» замість «Модулів»; решта інструментів: «Налаштування» → «Модулі» -->
      <button class="dki" aria-label={tt('Планер')} class:on={app.tool === 'joint'} onclick={() => go(() => (app.tool = 'joint'))}><Icon name="users" size={24} /></button>
    {:else}
      <button class="dki" aria-label={tt('Модулі')} class:on={home && app.pane === 'views'} onclick={() => go(() => (app.pane = 'views'))}><Icon name="module" size={24} /></button>
    {/if}
    <button class="dki" aria-label={tt('Налаштування')} class:on={!!app.settingsOpen} onclick={() => go(() => (app.settingsOpen = 'list'))}><Icon name="sliders" size={24} /></button>
  </nav>
</div>
<style>
  .dockw {
    position: absolute;
    left: 12px;
    right: 12px;
    /* Якнайближче до краю: на iPhone лишається тільки смуга «додому» */
    bottom: max(2px, calc(env(safe-area-inset-bottom, 0px) - 28px));
    z-index: 3;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  /* Поверх вікна Щоденника, Планера й Налаштувань */
  .dockw.over {
    z-index: 42;
  }
  /* Інше вікно (подія, підтвердження) має бути вище за меню, тож меню тимчасово ховається */
  :global(.app:has(.dlg:not(.navkeep))) .dockw.over {
    display: none;
  }
  .dock {
    pointer-events: auto;
    width: 100%;
    max-width: 330px;
    height: 56px;
    border-radius: 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 6px;
    background: color-mix(in srgb, var(--bar) 94%, transparent);
    -webkit-backdrop-filter: blur(22px) saturate(1.7);
    backdrop-filter: blur(22px) saturate(1.7);
    border: 0;
    box-shadow: var(--sh3);
  }
  .dki {
    flex: 1;
    min-width: 0;
    max-width: 56px;
    height: 44px;
    border-radius: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 10.5px;
    line-height: 13px;
    color: var(--ink2);
    transition:
      background-color var(--slow) var(--ease),
      color var(--fast) var(--ease),
      transform var(--slow) var(--spring);
  }
  .dki:active {
    transform: scale(0.92);
  }
  .dki.on {
    background: color-mix(in srgb, var(--ink) 8%, transparent);
    color: var(--accent);
    font-weight: 600;
  }
  .add {
    width: 46px;
    height: 46px;
    margin: 0 4px;
    border-radius: 23px;
    background: var(--accent);
    color: var(--oninv);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    transition: transform var(--slow) var(--spring);
  }
  .add:active {
    transform: scale(0.9);
  }
  /* Підсвітка переїжджає між значками; саме меню лишається «скляним» */
  .dock:global(.pilled) {
    background: color-mix(in srgb, var(--bar) 94%, transparent) !important;
    padding: 0 6px !important;
    gap: 0 !important;
    border-radius: 28px !important;
  }
  .dock:global(.pilled)::before {
    border-radius: 22px;
  }
  .dock:global(.pilled)::before {
    background: color-mix(in srgb, var(--ink) 9%, transparent);
    box-shadow: none;
  }
  .dock:global(.pilled) > .add {
    background: var(--accent) !important;
  }
  .dock:global(.pilled) > .dki.on {
    color: var(--accent) !important;
  }
</style>
