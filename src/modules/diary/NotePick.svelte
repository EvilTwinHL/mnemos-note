<script lang="ts">
  import { tt } from '../../core/i18n'
  import { dlgx } from '../../ui/dlgclose'
  import { tick } from 'svelte'
  import { app, collectionPathLabel, createNote, noteTitle, searchNotes } from '../../core/store.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { diaryUi } from './ui.svelte'

  // Вибір нотатки для прикріплення до дня чи зв'язку з подією: пошук, стрілки, Enter; можна створити нову.
  const st = $derived(diaryUi.pick)
  const close = () => (diaryUi.pick = null)
  let q = $state('')
  let idx = $state(0)
  let input: HTMLInputElement | undefined = $state()
  $effect(() => {
    if (st) {
      q = ''
      void tick().then(() => input?.focus())
    }
  })

  const items = $derived(
    searchNotes(q)
      .filter((n) => n.deletedAt === null && !(n.meta?.diary && n.title.match(/^\d{4}-\d{2}-\d{2}/)))
      .sort((a, b) => b.updated - a.updated)
      .slice(0, 40),
  )
  const canCreate = $derived(!!q.trim() && !items.some((n) => n.title.trim().toLowerCase() === q.trim().toLowerCase()))
  const total = $derived(items.length + (canCreate ? 1 : 0))
  $effect(() => {
    void q
    idx = 0
  })

  function pick(i: number) {
    if (!st) return
    const cb = st.onPick
    if (i < items.length) cb(items[i].id)
    else cb(createNote({ title: q.trim() }).id)
    close()
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      idx = Math.min(idx + 1, total - 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      idx = Math.max(idx - 1, 0)
    } else if (e.key === 'Enter' && total) {
      e.preventDefault()
      pick(idx)
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }
</script>

{#if st}
  <button class="scrim top2" aria-label={tt('Закрити')} onclick={close}></button>
  <div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={st.title}>
    <div class="sr">
      <Icon name="search" size={16} />
      <input bind:this={input} bind:value={q} placeholder={st.title + tt(': почніть вводити назву')} aria-label={tt('Пошук нотатки')} onkeydown={onKey} />
    </div>
    <div class="ls" role="listbox">
      {#each items as n, i (n.id)}
        <button class="it" class:hl={i === idx} role="option" aria-selected={i === idx} onmouseenter={() => (idx = i)} onclick={() => pick(i)}>
          <Icon name="note" size={15} /><span class="nm">{noteTitle(n)}</span><small>{collectionPathLabel(n.collectionId)}</small>
        </button>
      {/each}
      {#if canCreate}
        <button class="it" class:hl={idx === items.length} onmouseenter={() => (idx = items.length)} onclick={() => pick(items.length)}>
          <Icon name="plus" size={15} /><span class="nm">{tt('Створити нотатку «{trim}»', { trim: q.trim() })}</span>
        </button>
      {/if}
      {#if !total}<p class="none">{tt('Нічого не знайдено')}</p>{/if}
    </div>
  </div>
{/if}

<style>
  .top2 {
    z-index: 63;
  }
  .box {
    position: fixed;
    z-index: 64;
    inset: 0;
    margin: auto;
    width: min(520px, calc(100vw - 24px));
    height: min(580px, calc(100% - 48px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .sr {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--bd);
    color: var(--ink2);
  }
  .sr input {
    flex: 1;
    min-width: 0;
    height: 30px;
    background: none;
    border: 0;
    outline: 0;
    font-size: 14px;
    color: var(--ink);
  }
  .ls {
    flex: 1;
    overflow-y: auto;
    padding: 4px;
  }
  .it {
    width: 100%;
    min-height: 32px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border-radius: 7px;
    text-align: left;
  }
  .it.hl {
    background: var(--hv);
  }
  .nm {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--ink2);
    font-size: 11px;
    white-space: nowrap;
  }
  .none {
    padding: 24px;
    text-align: center;
    color: var(--ink2);
  }
</style>
