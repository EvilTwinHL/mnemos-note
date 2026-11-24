<script lang="ts">
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import { ed, selectedText } from '../core/editing.svelte'
  import { clearFind, findState, replaceAll, replaceCurrent, setFind, stepFind } from '../core/find'
  import { notify } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Пошук і заміна в відкритій нотатці: збіги підсвічені в тексті, Enter переходить далі
  let query = $state('')
  let replacement = $state('')
  let caseSensitive = $state(false)
  let count = $state(0)
  let current = $state(0)
  let input = $state<HTMLInputElement>()
  let replaceInput = $state<HTMLInputElement>()

  function readState() {
    const s = findState(ed.editor)
    count = s.matches.length
    current = s.current
  }

  function reveal() {
    const e = ed.editor
    const s = findState(e)
    const m = s.matches[s.current]
    const box = document.querySelector<HTMLElement>('.eb')
    if (!e || !m || !box) return
    try {
      const c = e.view.coordsAtPos(m.from)
      const r = box.getBoundingClientRect()
      // Збіг показуємо в середині видимої області, під панеллю пошуку
      if (c.top < r.top + 70 || c.bottom > r.bottom - 60) box.scrollTop += c.top - (r.top + r.height * 0.4)
    } catch {
      /* позиція ще не готова */
    }
  }

  function search() {
    const e = ed.editor
    if (!e) return
    setFind(e, query, caseSensitive)
    readState()
    reveal()
  }

  function step(dir: 1 | -1) {
    const e = ed.editor
    if (!e || !count) return
    stepFind(e, dir)
    readState()
    reveal()
  }

  function replaceOne() {
    const e = ed.editor
    if (!e) return
    replaceCurrent(e, replacement)
    readState()
    reveal()
  }

  function replaceEvery() {
    const e = ed.editor
    if (!e || !count) return
    const n = replaceAll(e, replacement)
    readState()
    notify(tt('Замінено: {n}', { n }))
  }

  function close() {
    const e = ed.editor
    if (e) {
      clearFind(e)
      e.commands.focus()
    }
    ed.findOpen = false
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (e.currentTarget === replaceInput) replaceOne()
      else step(e.shiftKey ? -1 : 1)
    }
  }

  onMount(() => {
    const sel = selectedText().trim()
    if (sel && !sel.includes('\n')) query = sel
    queueMicrotask(() => {
      input?.focus()
      input?.select()
      if (query) search()
    })
    // Текст змінюється (правка чи заміна): рахунок збігів оновлюється сам
    const handler = () => readState()
    ed.editor?.on('transaction', handler)
    return () => ed.editor?.off('transaction', handler)
  })
</script>

<div class="fb" role="search" aria-label={tt('Пошук у нотатці')}>
  <div class="row">
    <Icon name="search" size={18} />
    <input
      bind:this={input}
      bind:value={query}
      placeholder={tt('Знайти в нотатці')}
      aria-label={tt('Що шукати')}
      autocomplete="off"
      spellcheck="false"
      oninput={search}
      onkeydown={onKey}
    />
    <span class="cnt" aria-live="polite">{query ? (count ? tt('{n} з {count}', { n: current + 1, count }) : tt('Немає')) : ''}</span>
    <button class="b" class:on={caseSensitive} aria-label={tt('Враховувати регістр')} onclick={() => ((caseSensitive = !caseSensitive), search())}>Aa</button>
    <button class="b" aria-label={tt('Попередній збіг')} disabled={!count} onclick={() => step(-1)}><Icon name="chev-u" size={16} /></button>
    <button class="b" aria-label={tt('Наступний збіг')} disabled={!count} onclick={() => step(1)}><Icon name="chev-d" size={16} /></button>
    <button class="b" class:on={ed.findReplace} aria-label={tt('Показати заміну')} onclick={() => (ed.findReplace = !ed.findReplace)}><Icon name="pencil" size={16} /></button>
    <button class="b" aria-label={tt('Закрити пошук')} onclick={close}><Icon name="close" size={16} /></button>
  </div>
  {#if ed.findReplace}
    <div class="row">
      <Icon name="restore" size={18} />
      <input bind:this={replaceInput} bind:value={replacement} placeholder={tt('Замінити на')} aria-label={tt('Чим замінити')} autocomplete="off" spellcheck="false" onkeydown={onKey} />
      <button class="t" disabled={!count} onclick={replaceOne}>{tt('Замінити')}</button>
      <button class="t" disabled={!count} onclick={replaceEvery}>{tt('Усі')}</button>
    </div>
  {/if}
</div>

<style>
  .fb {
    position: sticky;
    top: 0;
    z-index: 5;
    margin: 0 0 10px;
    padding: 6px 8px;
    border-radius: 16px;
    background: var(--fl);
    border: 1px solid var(--bd);
    box-shadow: var(--sh);
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-family: var(--ui);
    font-size: 14px;
    line-height: 20px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ink2);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 34px;
    border: 0;
    outline: none;
    background: none;
    color: var(--ink);
    font-size: 15px;
  }
  .cnt {
    font-size: 12px;
    color: var(--ink2);
    white-space: nowrap;
    min-width: 40px;
    text-align: right;
  }
  .b {
    min-width: 30px;
    height: 30px;
    border-radius: 15px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 600;
    color: var(--ink2);
  }
  .b:hover:not(:disabled) {
    background: var(--hv);
  }
  .b.on {
    background: var(--inv);
    color: var(--oninv);
  }
  .t {
    height: 30px;
    padding: 0 12px;
    border-radius: 15px;
    border: 1px solid var(--bd);
    font-size: 13px;
    font-weight: 600;
    color: var(--ink);
  }
  .t:hover:not(:disabled) {
    background: var(--hv);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .fb {
    border-radius: 8px;
  }
  :global(.desk) input {
    height: 28px;
    font-size: 13.5px;
  }
</style>
