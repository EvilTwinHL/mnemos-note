<script lang="ts">
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import { ed } from '../core/editing.svelte'
  import { app, collectionPathLabel, createNote, notify, searchNotes, noteTitle } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Вибір нотатки для посилання [[Назва]]: пошук за назвою й текстом, свіжі зверху, стрілки й Enter.
  // Якщо в тексті виділено слово, воно стає початковим запитом і буде замінене посиланням.
  const close = () => (app.linkPicker = false)
  const sel = ed.editor && !ed.editor.state.selection.empty ? ed.editor.state.doc.textBetween(ed.editor.state.selection.from, ed.editor.state.selection.to, ' ').trim() : ''
  let q = $state(sel.slice(0, 80))
  let idx = $state(0)
  let input: HTMLInputElement | undefined = $state()
  onMount(() => {
    input?.focus()
    input?.select()
  })

  const items = $derived.by(() => {
    const low = q.trim().toLowerCase()
    const list = searchNotes(q).filter((n) => n.title.trim() && n.id !== app.selectedId)
    const rank = (n: (typeof list)[number]) => {
      const t = n.title.toLowerCase()
      return !low ? 0 : t === low ? 3 : t.startsWith(low) ? 2 : t.includes(low) ? 1 : 0
    }
    return list.sort((a, b) => rank(b) - rank(a) || b.updated - a.updated).slice(0, 40)
  })
  const canCreate = $derived(!!q.trim() && !items.some((n) => n.title.trim().toLowerCase() === q.trim().toLowerCase()))
  const total = $derived(items.length + (canCreate ? 1 : 0))
  $effect(() => {
    void q
    idx = 0
  })

  function pick(i: number) {
    const e = ed.editor
    let title: string
    if (i < items.length) title = items[i].title.trim()
    else {
      title = q.trim()
      const cur = app.notes.find((n) => n.id === app.selectedId)
      createNote({ title, collectionId: cur?.collectionId })
    }
    close()
    if (!e) return notify(tt('Відкрийте нотатку, щоб вставити посилання'))
    e.chain().focus().insertContent(`[[${title}]]`).run()
  }

  function onKey(ev: KeyboardEvent) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      idx = Math.min(idx + 1, total - 1)
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      idx = Math.max(idx - 1, 0)
    } else if (ev.key === 'Enter' && total) {
      ev.preventDefault()
      pick(idx)
    } else if (ev.key === 'Escape') close()
  }
  const snippet = (t: string) => t.replace(/[#>*`~|\[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90)
</script>

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" role="dialog" aria-modal="true" aria-label={tt('Посилання на нотатку')}>
  <div class="sr">
    <Icon name="linknote" size={20} />
    <input bind:this={input} bind:value={q} placeholder={tt('Знайти нотатку для посилання')} aria-label={tt('Пошук нотатки')} onkeydown={onKey} />
    <button class="x cbtn" aria-label={tt('Закрити')} onclick={close}><Icon name="close" size={18} /></button>
  </div>
  <div class="ls" role="listbox" aria-label={tt('Нотатки')}>
    {#each items as n, i (n.id)}
      <button class="it" class:on={i === idx} role="option" aria-selected={i === idx} onmouseenter={() => (idx = i)} onclick={() => pick(i)}>
        <b>{noteTitle(n)}</b>
        <small>{collectionPathLabel(n.collectionId)}{snippet(n.text) ? ' · ' + snippet(n.text) : ''}</small>
      </button>
    {/each}
    {#if canCreate}
      <button class="it" class:on={idx === items.length} role="option" aria-selected={idx === items.length} onmouseenter={() => (idx = items.length)} onclick={() => pick(items.length)}>
        <b><Icon name="plus" size={14} /> {tt('Створити нотатку «{trim}»', { trim: q.trim() })}</b>
        <small>{tt('і вставити посилання на неї')}</small>
      </button>
    {/if}
    {#if !total}<p class="none">{tt('Нотаток із назвою не знайдено. Дайте нотатці назву, щоб на неї можна було посилатися.')}</p>{/if}
  </div>
  <p class="ft">{tt('↑↓ вибір · Enter вставити · Esc закрити')}</p>
</div>

<style>
  .box {
    position: fixed;
    z-index: 61;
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
    gap: 10px;
    padding: 14px 14px 10px 18px;
    border-bottom: 1px solid var(--bd);
    color: var(--ink2);
  }
  .sr input {
    flex: 1;
    min-width: 0;
    height: 36px;
    background: none;
    border: 0;
    outline: 0;
    font-size: 16px;
    color: var(--ink);
  }
  .x {
    width: 32px;
    height: 32px;
    border-radius: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .x:hover {
    background: var(--hv);
  }
  .ls {
    flex: 1;
    overflow-y: auto;
    padding: 6px;
  }
  .it {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 1px;
    text-align: left;
    padding: 8px 12px;
    border-radius: 12px;
  }
  .it.on {
    background: var(--hv);
  }
  .it b {
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .it small {
    color: var(--ink2);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .none {
    padding: 24px;
    text-align: center;
    color: var(--ink2);
    font-size: 14px;
  }
  .ft {
    margin: 0;
    padding: 8px 18px;
    font-size: 12px;
    color: var(--ink2);
    border-top: 1px solid var(--bd);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .sr input {
    height: 28px;
    font-size: 14px;
  }
  :global(.desk) .x {
    height: 28px;
    width: 28px;
    border-radius: 8px;
  }
  :global(.desk) .it {
    border-radius: 8px;
  }
</style>