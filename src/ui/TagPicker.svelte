<script lang="ts">
  import { tt, LOCALE } from '../core/i18n'
  import { onMount } from 'svelte'
  import { allTags, app, createTag, tagHue, toggleNoteTag } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Вибір тегів для нотатки: усі наявні теги списком (клік додає чи прибирає), пошук і створення нового одним Enter.
  const noteId = $derived(app.tagPicker)
  const note = $derived(app.notes.find((n) => n.id === noteId))
  const close = () => (app.tagPicker = null)
  let q = $state('')
  let idx = $state(0)
  let input: HTMLInputElement | undefined = $state()
  onMount(() => input?.focus())

  const clean = $derived(q.trim().replace(/^#/, '').replace(/[,\s]+/g, '-'))
  const list = $derived.by(() => {
    const low = clean.toLowerCase()
    return allTags()
      .filter((t) => !low || t.tag.toLowerCase().includes(low))
      .sort((a, b) => Number(note?.tags.includes(b.tag)) - Number(note?.tags.includes(a.tag)) || b.count - a.count || a.tag.localeCompare(b.tag, LOCALE))
  })
  const canCreate = $derived(!!clean && !list.some((t) => t.tag.toLowerCase() === clean.toLowerCase()))
  const total = $derived(list.length + (canCreate ? 1 : 0))
  $effect(() => {
    void q
    idx = 0
  })

  function pick(i: number) {
    if (!noteId) return
    if (i < list.length) toggleNoteTag(noteId, list[i].tag)
    else {
      const tag = createTag(clean)
      if (tag) toggleNoteTag(noteId, tag)
    }
    q = ''
    input?.focus()
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      idx = Math.min(idx + 1, total - 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      idx = Math.max(idx - 1, 0)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (total) pick(idx)
      else close()
    } else if (e.key === 'Escape') close()
  }
</script>

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" role="dialog" aria-modal="true" aria-label={tt('Теги нотатки')}>
  <div class="sr">
    <Icon name="tagicon" size={20} />
    <input bind:this={input} bind:value={q} placeholder={tt('Знайти тег або створити новий')} aria-label={tt('Тег')} onkeydown={onKey} />
    <button class="ok" onclick={close}>{tt('Готово')}</button>
  </div>
  <div class="ls" role="listbox" aria-label={tt('Теги')} aria-multiselectable="true">
    {#each list as t, i (t.tag)}
      {@const on = !!note?.tags.includes(t.tag)}
      <button class="it" class:hl={i === idx} role="option" aria-selected={on} onmouseenter={() => (idx = i)} onclick={() => pick(i)}>
        <i class="dt" style="background:{tagHue(t.tag) || 'var(--ink2)'}"></i>
        <span class="nm">#{t.tag}</span>
        <span class="n">{t.count}</span>
        <span class="ck">{#if on}<Icon name="tick" size={16} />{/if}</span>
      </button>
    {/each}
    {#if canCreate}
      <button class="it" class:hl={idx === list.length} role="option" aria-selected="false" onmouseenter={() => (idx = list.length)} onclick={() => pick(list.length)}>
        <Icon name="plus" size={16} /><span class="nm">{tt('Створити тег «{clean}»', { clean })}</span>
      </button>
    {/if}
    {#if !total}<p class="none">{tt('Тегів ще немає. Наберіть назву й натисніть Enter.')}</p>{/if}
  </div>
  <p class="ft">{tt('Клік додає чи прибирає тег · ↑↓ вибір · Enter застосувати · Esc закрити')}</p>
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
    padding: 12px 12px 10px 18px;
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
    font-size: 15px;
    color: var(--ink);
  }
  .ok {
    height: 32px;
    padding: 0 14px;
    border-radius: 16px;
    background: var(--inv);
    color: var(--oninv);
    font-weight: 600;
    font-size: 13px;
  }
  .ls {
    flex: 1;
    overflow-y: auto;
    padding: 6px;
  }
  .it {
    width: 100%;
    min-height: 38px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 12px;
    border-radius: 12px;
    text-align: left;
  }
  .it.hl {
    background: var(--hv);
  }
  .dt {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex: none;
  }
  .nm {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    font-size: 12px;
    color: var(--ink2);
  }
  .ck {
    width: 18px;
    display: flex;
    justify-content: center;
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
    font-size: 13.5px;
  }
  :global(.desk) .ok {
    height: 28px;
    border-radius: 8px;
  }
  :global(.desk) .it {
    min-height: 30px;
    border-radius: 8px;
  }
</style>