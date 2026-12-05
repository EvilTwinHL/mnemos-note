<script lang="ts">
  import { tt } from '../core/i18n'
  import { newNoteMenuItems, profileMenuItems } from '../core/menus'
  import { syncInfo } from '../core/syncinfo'
  import { moveTool, sortTools } from '../core/toolorder.svelte'
  import { dragRow } from './dragrow'
  import { registry } from '../core/modules.svelte'
  import {
    app,
    childrenOf,
    startNewCollection,
    createNote,
    menuAt,
    openNote,
    setView,
    viewCount,
  } from '../core/store.svelte'
  import { INBOX_ID } from '../core/types'
  import { isTauri } from '../core/version'
  import Icon from './Icon.svelte'
  import Avatar from './Avatar.svelte'
  import Logo from './Logo.svelte'
  import TreeNode from './TreeNode.svelte'

  const roots = $derived(childrenOf(null).filter((c) => c.id !== INBOX_ID))
  const kind = $derived(app.tool ? null : app.view.kind)
  // Ряд інструментів: модулі (щоденник, дошка…) і граф зв'язків з ядра
  // Порядок значків користувач задає сам, перетягуючи їх
  const tools = $derived(
    sortTools([
      ...registry.tools.map((t) => ({ id: t.id, title: t.title, icon: t.icon, kbd: t.kbd })),
      { id: 'graph', title: tt('Граф зв\'язків'), icon: 'graph', kbd: undefined },
    ]),
  )
  const reorder = (from: number, to: number) => moveTool(tools.map((t) => t.id), from, to)

  const sy = (syncInfo())

  function add() {
    startNewCollection(null)
  }
</script>

<aside class="sd island" aria-label={tt('Теки')}>
  <!-- У Windows-застосунку логотип і назва вже є у смузі вікна, тут вони зайві -->
  {#if !isTauri}
    <div class="br">
      <Logo size={28} />
      <b>Mnemos Note</b>
      <button class="ib" aria-label={tt('Показати чи сховати список нотаток')} title={tt('Показати чи сховати список нотаток')} onclick={() => (app.listOpen = !app.listOpen)}><Icon name="listpane" size={17} /></button>
    </div>
  {/if}
  <div class="srow">
    <button class="sbx" onclick={() => (app.paletteOpen = true)}>
      <Icon name="search" size={16} /><span class="sl">{tt('Пошук')}</span><span class="kbd">Ctrl K</span>
    </button>
    <div class="nb">
      <button class="n1" aria-label={tt('Нова нотатка (Alt+N)')} title={tt('Нова нотатка (Alt+N)')} onclick={() => openNote(createNote().id)} oncontextmenu={(e) => (e.preventDefault(), menuAt(e.currentTarget, newNoteMenuItems(), { align: 'right' }))}><Icon name="noteplus" size={18} /></button>
      {#if registry.newNoteSources.length}
        <button class="n2s" aria-label={tt('Інші способи створити нотатку')} title={tt('Нова з шаблону та інше')} onclick={(e) => menuAt(e.currentTarget, newNoteMenuItems(), { align: 'right' })}><Icon name="chev-d" size={15} /></button>
      {/if}
    </div>  </div>
  <div class="cap" title={tt('Перетягніть значки, щоб змінити порядок')}>{tt('Інструменти')}</div>
  <div class="rail" role="toolbar" aria-label={tt('Інструменти')} use:dragRow={reorder}>
    {#each tools as t (t.id)}
      <button class="rb" data-drag class:on={app.tool === t.id} aria-label={t.title} title={t.kbd ? `${t.title} (${t.kbd})` : t.title} onclick={() => (app.tool = app.tool === t.id ? null : t.id)}>
        <Icon name={t.icon} size={17} />
      </button>
    {/each}
    {#if isTauri}<button class="rb tgl" aria-label={tt('Показати чи сховати список нотаток')} title={tt('Показати чи сховати список нотаток')} onclick={() => (app.listOpen = !app.listOpen)}><Icon name="listpane" size={17} /></button>{/if}
  </div>

  <button class="ni" class:on={kind === 'all'} onclick={() => setView({ kind: 'all' })}><Icon name="note" size={17} /><span class="t">{tt('Усі нотатки')}</span><span class="n2">{viewCount('all')}</span></button>
  <button class="ni" class:on={kind === 'fav'} onclick={() => setView({ kind: 'fav' })}><Icon name="star" size={17} /><span class="t">{tt('Улюблені')}</span><span class="n2">{viewCount('fav')}</span></button>

  <div class="lb"><span>{tt('Теки')}</span><button class="ib sm" aria-label={tt('Нова тека')} onclick={add}><Icon name="plus" size={15} /></button></div>
  <div class="tree">
    {#each roots as col (col.id)}
      <TreeNode {col} root />
    {:else}
      <p class="none">{tt('Тек ще немає')}</p>
    {/each}
  </div>

  <div class="two">
    <button class="ni half" title={tt('Архів')} class:on={kind === 'archive'} onclick={() => setView({ kind: 'archive' })}><Icon name="archive" size={17} /><span class="t">{tt('Архів')}</span><span class="n2">{viewCount('archive')}</span></button>
    <button class="ni half" title={tt('Кошик')} class:on={kind === 'trash'} onclick={() => setView({ kind: 'trash' })}><Icon name="trash" size={17} /><span class="t">{tt('Кошик')}</span><span class="n2">{viewCount('trash')}</span></button>
  </div>
  <button class="prof" aria-label={tt('Меню профілю')} aria-haspopup="menu" onclick={(e) => menuAt(e.currentTarget, profileMenuItems(), { up: true })}>
    <Avatar size={22} />
    <span class="pn">{app.profile.name.trim() || tt('Мій профіль')}</span>
    <i class="sd2 {sy.kind}" title={sy.label}></i>
    <Icon name="chev-u" size={13} />
  </button></aside>

<style>
  .sd {
    padding: 12px;
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
  }
  .br {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 30px;
    padding: 0 4px;
  }
  .br b {
    flex: 1;
    font-size: 15px;
    font-weight: 700;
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
  .ib.sm {
    width: 28px;
    height: 28px;
  }
  .nb {
    display: flex;
    align-items: center;
    height: 28px;
    border-radius: 8px;
    background: var(--inv);
    color: var(--oninv);
    flex: none;
    overflow: hidden;
  }
  .nb button {
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .nb button:hover {
    background: rgba(128, 128, 128, 0.28);
  }
  .n1 {
    width: 30px;
  }
  .n2s {
    width: 30px;
    border-left: 1px solid rgba(128, 128, 128, 0.4);
  }
  .cap {
    padding: 2px 8px 4px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  /* Значок, який тягнуть, піднімається над іншими */
  .rail :global(.rb.dragged) {
    position: relative;
    z-index: 2;
    cursor: grabbing;
    box-shadow: var(--sh2);
  }
  .rail .rb {
    touch-action: none;
    user-select: none;
  }
  .rb.tgl {
    margin-left: auto;
  }


  .srow {
    display: flex;
    gap: 6px;
    align-items: center;
    margin: 4px 0 8px;
  }
  .sbx {
    flex: 1;
    min-width: 0;
    height: 30px;
    border-radius: 8px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    color: var(--ink2);
    text-align: left;
  }
  .kbd {
    margin-left: auto;
    white-space: nowrap;
    flex: none;
    font-size: 11px;
    line-height: 16px;
    border: 1px solid var(--bd);
    border-radius: 6px;
    padding: 0 6px;
    background: var(--fl);
  }
  .rail {
    display: flex;
    gap: 4px;
    padding: 0 2px 8px;
    border-bottom: 1px solid var(--bd);
    margin-bottom: 6px;
    flex: none;
  }
  .rb {
    width: 30px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .rb:hover {
    background: var(--hv);
    color: var(--ink);
  }
  .rb.on {
    background: var(--inv);
    color: var(--oninv);
  }
  .ni {
    height: 30px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 10px;
    min-width: 0;
    flex: none;
    text-align: left;
  }
  .ni:hover {
    background: var(--fl2);
  }
  .ni.on {
    background: var(--hv);
    font-weight: 600;
  }
  .t {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .n2 {
    font-size: 12px;
    color: var(--ink2);
    font-weight: 400;
  }
  .lb {
    display: flex;
    align-items: center;
    height: 28px;
    padding: 0 10px;
    margin-top: 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    flex: none;
  }
  .lb span {
    flex: 1;
  }
  /* Дерево тек трохи ширше за решту панелі: ближче до країв, решта відступів як були */
  .tree {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin: 0 -6px;
  }
  .none {
    padding: 8px 10px;
    font-size: 13px;
    color: var(--ink2);
  }
  .two {
    display: flex;
    gap: 4px;
    margin-top: auto;
    padding-top: 6px;
    border-top: 1px solid var(--bd);
    flex: none;
  }
  .half {
    flex: 1;
    gap: 6px;
    padding: 0 8px;
  }
  .prof {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 34px;
    margin-top: 4px;
    padding: 0 8px;
    border-radius: 8px;
    min-width: 0;
    text-align: left;
    flex: none;
  }
  .prof:hover {
    background: var(--hv);
  }
  .pn {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sd2 {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    background: var(--ink2);
  }
  .sd2.ok {
    background: #2e9e5b;
  }
  .sd2.busy {
    background: #d9a400;
    animation: sdp 1s ease-in-out infinite;
  }
  .sd2.err {
    background: var(--dg);
  }
  @keyframes sdp {
    50% {
      opacity: 0.35;
    }
  }
  .prof :global(.i) {
    color: var(--ink2);
  }  .sl {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Вузька панель: «Архів» і «Кошик» лишаються значком із лічильником, без підказки «Ctrl K» */
  .sd {
    container-type: inline-size;
  }
  @container (max-width: 190px) {
    .half .t {
      display: none;
    }
    .half {
      justify-content: center;
    }
    .sbx .kbd {
      display: none;
    }
  }</style>
