<script lang="ts">
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import {
    copyAsMarkdown,
    copyAsPlain,
    copySelection,
    cutSelection,
    ed,
    pasteClipboard,
    selectedMarkdown,
  } from '../core/editing.svelte'
  import { fragmentToNote, safely } from '../core/menus'
  import { app } from '../core/store.svelte'
  import { exportText, type ExportFormat } from '../core/transfer'
  import Icon from './Icon.svelte'

  // Бульбашка біля виділеного тексту на телефоні: вирізати, копіювати, вставити, зберегти ›
  let show = $state(false)
  let x = $state(0)
  let y = $state(0)
  let page = $state<'main' | 'copy' | 'save'>('main')
  let box = $state<HTMLDivElement>()
  let anchor = $state<HTMLDivElement>()

  function update() {
    const editor = ed.editor
    if (!app.phone || !editor || !editor.isFocused || editor.state.selection.empty || !anchor) {
      show = false
      page = 'main'
      return
    }
    const c = editor.view.coordsAtPos(editor.state.selection.to)
    const a = anchor.getBoundingClientRect()
    const w = box?.offsetWidth ?? 280
    y = c.bottom - a.top + 8
    x = Math.max(0, Math.min(c.left - a.left - w / 2, a.width - w))
    show = true
  }

  onMount(() => {
    document.addEventListener('selectionchange', update)
    return () => document.removeEventListener('selectionchange', update)
  })

  const keep = (e: Event) => e.preventDefault()

  function collapse() {
    const editor = ed.editor
    if (editor) editor.commands.setTextSelection(editor.state.selection.to)
    show = false
    page = 'main'
  }

  async function act(fn: () => void | Promise<void>) {
    await safely(fn)
    collapse()
  }

  const save = (fmt: ExportFormat) => act(() => exportText(selectedMarkdown(), fmt))
</script>

<div class="anchor" bind:this={anchor}>
{#if show}
  <div class="bb pop" bind:this={box} style="left:{x}px;top:{y}px" role="toolbar" aria-label={tt('Дії з виділеним текстом')}>
    {#if page === 'main'}
      <button class="bi" aria-label={tt('Вирізати')} onpointerdown={keep} onclick={() => act(cutSelection)}><Icon name="cut" size={20} /></button>
      <button class="bi" aria-label={tt('Копіювати')} onpointerdown={keep} onclick={() => act(copySelection)}><Icon name="copy" size={20} /></button>
      <button class="bi" aria-label={tt('Вставити')} onpointerdown={keep} onclick={() => act(pasteClipboard)}><Icon name="paste" size={20} /></button>
      <span class="sep"></span>
      <button class="bi t" aria-label={tt('Копіювати як…')} onpointerdown={keep} onclick={() => (page = 'copy')}>{tt('Як…')}</button>
      <button class="bi ac" aria-label={tt('Експортувати як…')} onpointerdown={keep} onclick={() => (page = 'save')}>
        <Icon name="save" size={20} /><Icon name="chev-r" size={14} />
      </button>
    {:else if page === 'copy'}
      <button class="bi" aria-label={tt('Назад')} onpointerdown={keep} onclick={() => (page = 'main')}><Icon name="chev-l" size={20} /></button>
      <span class="sep"></span>
      <button class="bi t" onpointerdown={keep} onclick={() => act(copyAsPlain)}>{tt('Без форматування')}</button>
      <button class="bi t ac" onpointerdown={keep} onclick={() => act(copyAsMarkdown)}>Markdown</button>
    {:else}
      <button class="bi" aria-label={tt('Назад')} onpointerdown={keep} onclick={() => (page = 'main')}><Icon name="chev-l" size={20} /></button>
      <span class="sep"></span>
      <button class="bi t" onpointerdown={keep} onclick={() => act(fragmentToNote)}>{tt('Нотатка')}</button>
      <button class="bi t" onpointerdown={keep} onclick={() => save('txt')}>.txt</button>
      <button class="bi t" onpointerdown={keep} onclick={() => save('md')}>.md</button>
      <button class="bi t ac" onpointerdown={keep} onclick={() => save('docx')}>.docx</button>
    {/if}
  </div>
{/if}
</div>

<style>
  .anchor {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .bb {
    pointer-events: auto;
    position: absolute;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 2px;
    height: 52px;
    padding: 4px;
    background: var(--inv);
    color: var(--oninv);
    border-radius: 26px;
    box-shadow: var(--sh);
    width: max-content;
  }
  .bi {
    height: 44px;
    min-width: 44px;
    padding: 0 12px;
    border-radius: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }
  .bi.ac {
    background: var(--mk);
    color: var(--onmk);
  }
  .sep {
    width: 1px;
    height: 20px;
    background: currentColor;
    opacity: 0.25;
    flex: none;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .bb {
    height: 38px;
    border-radius: 10px;
  }
  :global(.desk) .bi {
    height: 30px;
    border-radius: 8px;
  }
</style>
