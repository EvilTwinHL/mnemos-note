<script lang="ts">
  import { tt } from '../core/i18n'
  import { registry } from '../core/modules.svelte'
  import { app } from '../core/store.svelte'
  import DeskEditor from './DeskEditor.svelte'
  import DeskList from './DeskList.svelte'
  import DeskSidebar from './DeskSidebar.svelte'
  import DetailsPanel from './DetailsPanel.svelte'
  import ToolsDialog from './ToolsDialog.svelte'

  // Список ховається, коли відкрито «Відомості» у вужчому вікні
  const showList = $derived(!app.focus && app.listOpen && (!app.details || app.wide))
  // Відкритий інструмент займає місце списку (і редактора, якщо інструмент не показує його поруч)
  const mode = $derived(app.tool ? registry.tools.find((t) => t.id === app.tool)?.editor : undefined)
  const toolEditor = $derived(mode === 'beside' || (mode === 'drawer' && !!app.selectedId))
  const cols = $derived.by(() => {
    if (app.focus) return 'minmax(0,1fr)'
    if (app.tool) {
      if (mode === 'beside') return app.toolWide ? 'var(--w-side) minmax(0,1fr)' : 'var(--w-side) var(--w-tool) minmax(0,1fr)'
      if (toolEditor) return 'var(--w-side) minmax(0,1fr) var(--w-drawer)'
      return 'var(--w-side) minmax(0,1fr)'
    }
    return `var(--w-side) ${showList ? 'var(--w-list) ' : ''}minmax(0,1fr)${app.details ? ' var(--w-det)' : ''}`
  })

  // Режим без відволікань: видно лише текст, Esc виходить
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && app.focus && !e.defaultPrevented) {
      app.focus = false
      e.preventDefault()
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="stg" style="grid-template-columns:{cols}">
  {#if !app.focus}<DeskSidebar />{/if}
  {#if app.tool}
    <ToolsDialog inline />
    {#if toolEditor && !app.toolWide}<DeskEditor />{/if}
  {:else}
    {#if showList}<DeskList />{/if}
    <DeskEditor />
  {/if}
  {#if app.details && !app.focus && !app.tool}
    <aside class="dt island" aria-label={tt('Відомості')}><DetailsPanel /></aside>
  {/if}
</div>

<style>
  .stg {
    --w-side: 240px;
    --w-list: 320px;
    --w-det: 300px;
    --w-tool: 360px;
    --w-drawer: 480px;
    height: 100%;
    display: grid;
    --pad: 8px;
    gap: var(--pad);
    padding: var(--pad);
  }
  /* У вужчому вікні бічні острівці стискаються, щоб тексту вистачало місця */
  @media (max-width: 1279px) {
    .stg {
      --w-side: 208px;
      --w-list: 264px;
      --w-det: 264px;
      --w-tool: 320px;
      --w-drawer: 380px;
      --pad: 6px;
    }
  }
  .dt {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }
</style>
