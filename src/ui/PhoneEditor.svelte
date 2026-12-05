<script lang="ts">
  import { tt } from '../core/i18n'
  import {
    ed,
    bold,
    bulletList,
    checkList,
    getEditorApi,
    heading1,
    heading2,
    inlineCode,
    insertLink,
    italic,
    numberList,
    pasteClipboard,
    quoteBlock,
    redoEdit,
    strike,
    undoEdit,
  } from '../core/editing.svelte'
  import { noteMenuItems, safely, selectionExtraItems } from '../core/menus'
  import { pickFiles, pickImages } from '../core/files'
  import { registry } from '../core/modules.svelte'
  import { app, closeNote, collectionPath, menuAt, type MenuItem } from '../core/store.svelte'
  import EditorBody from './EditorBody.svelte'
  import Icon from './Icon.svelte'

  const note = $derived(app.notes.find((n) => n.id === app.selectedId))
  const path = $derived(note ? collectionPath(note.collectionId) : [])
  const readonly = $derived(app.preview || note?.deletedAt != null)
  // Яка категорія нижнього меню розкрита: форматування чи прикріплення
  let sub = $state<'fmt' | 'att' | null>(null)
  const att = (fn: () => void) => () => {
    sub = null
    fn()
  }

  const statusLine = $derived(note ? registry.status.map((s) => s.text(note)).join(' · ') : '')
  // У слоті «Панель» видно до двох кнопок модулів, решта потрапляє в меню «Ще»
  const shown = $derived(registry.toolbar.slice(0, 2))
  const overflow = $derived(registry.toolbar.slice(2))

  // Кнопки панелі не забирають фокус у тексту, тож виділення не губиться
  const keep = (e: Event) => e.preventDefault()

  function moreItems(): MenuItem[] {
    if (!note) return []
    const items: MenuItem[] = [
      {
        label: app.preview ? tt('Редагувати') : tt('Режим перегляду'),
        icon: 'eye',
        run: () => {
          app.preview = !app.preview
        },
      },
      {
        label: tt('Відомості'),
        icon: 'panel',
        run: () => {
          app.details = true
        },
      },
    ]
    for (const b of overflow) {
      items.push({ label: b.title, icon: b.icon, tag: tt('Модуль'), run: () => safely(() => b.run(getEditorApi())) })
    }
    items.push({ sep: true }, ...noteMenuItems(note))
    return items
  }
</script>

<div class="scr edit">
  <div class="hd">
    <button class="chp" onclick={closeNote}><Icon name="chev-l" size={22} />{app.backTool ? (registry.tools.find((t) => t.id === app.backTool)?.title ?? tt('Назад')) : (path[path.length - 1]?.name ?? tt('Назад'))}</button>
    <span class="sp"></span>
    {#if !readonly}
      <button class="rb" aria-label={tt('Скасувати')} onpointerdown={keep} onclick={undoEdit}><Icon name="undo" size={22} /></button>
      <button class="rb" aria-label={tt('Повторити')} onpointerdown={keep} onclick={redoEdit}><Icon name="redo" size={22} /></button>
    {/if}
    <button class="btn-mk" onclick={closeNote}>{tt('Готово')}</button>
  </div>

  <EditorBody />

  <div class="bs">
    {#if statusLine && !app.menu && !sub && !app.emojiOpen}
      <div class="stl pop"><span class="sch"><Icon name="count" size={16} />{statusLine}</span></div>
    {/if}

    {#if sub === 'fmt' && !readonly}
      <div class="pill pop" role="toolbar" aria-label={tt('Форматування')}>
        <button aria-label={tt('Жирний')} onpointerdown={keep} onclick={bold}><Icon name="bold" size={22} /></button>
        <button aria-label={tt('Курсив')} onpointerdown={keep} onclick={italic}><Icon name="italic" size={22} /></button>
        <button aria-label={tt('Закреслений')} onpointerdown={keep} onclick={strike}><Icon name="strike" size={22} /></button>
        <button aria-label={tt('Код')} onpointerdown={keep} onclick={inlineCode}><Icon name="code" size={22} /></button>
        <span class="vr"></span>
        <button onpointerdown={keep} onclick={heading1}>H1</button>
        <button onpointerdown={keep} onclick={heading2}>H2</button>
        <button aria-label={tt('Список')} onpointerdown={keep} onclick={bulletList}><Icon name="list" size={22} /></button>
        <button aria-label={tt('Нумерація')} onpointerdown={keep} onclick={numberList}><Icon name="ol" size={22} /></button>
        <button aria-label={tt('Чекліст')} onpointerdown={keep} onclick={checkList}><Icon name="check" size={22} /></button>
        <button aria-label={tt('Цитата')} onpointerdown={keep} onclick={quoteBlock}><Icon name="quote" size={22} /></button>
        <button aria-label={tt('Посилання')} onpointerdown={keep} onclick={insertLink}><Icon name="link" size={22} /></button>
      </div>
    {:else if sub === 'att' && !readonly}
      <div class="pill pop" role="toolbar" aria-label={tt('Прикріпити')}>
        <button aria-label={tt('Картинка')} onpointerdown={keep} onclick={att(pickImages)}><Icon name="image" size={22} /></button>
        <button aria-label={tt('Прикріпити файл…')} onpointerdown={keep} onclick={att(pickFiles)}><Icon name="clip" size={22} /></button>
        <button aria-label={tt('Сканувати документ…')} onpointerdown={keep} onclick={att(() => { app.scanFor = app.selectedId })}><Icon name="scan" size={22} /></button>
        <button aria-label={tt('Аудіозапис')} onpointerdown={keep} onclick={att(() => { app.recordFor = app.selectedId })}><Icon name="mic" size={22} /></button>
        <button aria-label={tt('Посилання на нотатку')} onpointerdown={keep} onclick={att(() => { app.linkPicker = true })}><Icon name="linknote" size={22} /></button>
      </div>
    {/if}

    <div class="pill" role="toolbar" aria-label={tt('Панель редагування')}>
     <div class="tl">
      {#if readonly}
        {#if app.preview}<button class="wide" onclick={() => (app.preview = false)}>{tt('Редагувати')}</button>{/if}
        <span class="fl1"></span>
      {:else}
        {#if ed.selWords > 0}
          <button class="sel" aria-label={tt('Дії з виділеним')} title={tt('Дії з виділеним')} onpointerdown={keep} onclick={(e) => menuAt(e.currentTarget, selectionExtraItems(note), { up: true })}><Icon name="copy2" size={22} /></button>
        {/if}
        <button class:on={sub === 'fmt'} aria-label={tt('Форматування')} aria-expanded={sub === 'fmt'} onpointerdown={keep} onclick={() => (sub = sub === 'fmt' ? null : 'fmt')}>Aa</button>
        <button class:on={sub === 'att'} aria-label={tt('Прикріпити')} aria-expanded={sub === 'att'} onpointerdown={keep} onclick={() => (sub = sub === 'att' ? null : 'att')}><Icon name="clip" size={22} /></button>
        <button aria-label={tt('Смайли')} onpointerdown={keep} onclick={() => (app.emojiOpen = !app.emojiOpen)}><Icon name="smile" size={22} /></button>
        <button aria-label={tt('Вставити')} onpointerdown={keep} onclick={pasteClipboard}><Icon name="paste" size={22} /></button>
        {#if shown.length}
          <span class="vr"></span>
          {#each shown as b (b.moduleId + b.id)}
            <button class="mdl" aria-label={b.title} onpointerdown={keep} onclick={() => safely(() => b.run(getEditorApi()))}>
              <Icon name={b.icon} size={22} />
            </button>
          {/each}
        {/if}
        <span class="fl1"></span>
      {/if}
     </div>
      <button class="more" aria-label={tt('Ще')} onclick={(e) => menuAt(e.currentTarget, moreItems(), { align: 'right', up: true })}><Icon name="more" size={22} /></button>
    </div>
  </div>
</div>

<style>
  .scr {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
  }
  .hd {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(env(safe-area-inset-top, 0px) + 4px) 14px 4px;
    pointer-events: none;
  }
  .hd > :global(button) {
    pointer-events: auto;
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
    max-width: 44%;
    white-space: nowrap;
    overflow: hidden;
  }
  /* Панель лежить поверх тексту без власного фону, тож текст прокручується під нею */
  .scr :global(.eb) {
    padding-top: calc(env(safe-area-inset-top, 0px) + 60px);
    padding-bottom: 150px;
  }
  .bs {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 3;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 20px 10px max(2px, calc(env(safe-area-inset-bottom, 0px) - 28px));
  }
  .bs > * {
    pointer-events: auto;
  }
  .stl {
    align-self: flex-start;
  }
  .stl {
    display: flex;
  }
  .sch {
    height: 32px;
    padding: 0 12px 0 10px;
    border-radius: 16px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    line-height: 16px;
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
  }
  .pill {
    height: 52px;
    border-radius: 26px;
    background: color-mix(in srgb, var(--bar) 96%, transparent);
    -webkit-backdrop-filter: blur(22px) saturate(1.7);
    backdrop-filter: blur(22px) saturate(1.7);
    border: 0;
    box-shadow: var(--sh3);
    display: flex;
    align-items: center;
    padding: 0 4px;
    overflow: hidden;
  }
  /* Інструменти прокручуються, а «Ще» завжди лишається видно праворуч, щоб до решти можна було дістатись */
  .tl {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }
  .tl::-webkit-scrollbar {
    display: none;
  }
  .pill button.more {
    flex: none;
  }
  .pill button {
    min-width: 44px;
    height: 44px;
    border-radius: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    /* Кнопки ділять усю ширину панелі порівну, а не тулляться до одного краю */
    flex: 1 0 44px;
    font-weight: 700;
    font-size: 15px;
  }
  .pill button.on {
    background: var(--hv);
  }
  .pill button.sel {
    background: var(--hv);
  }
  .pill button.mdl {
    background: var(--mk);
    color: var(--onmk);
  }
  .pill button.wide {
    padding: 0 16px;
    font-weight: 600;
  }
  .vr {
    width: 1px;
    height: 22px;
    background: var(--bd);
    margin: 0 4px;
    flex: none;
  }
  .fl1 {
    display: none;
  }
</style>
