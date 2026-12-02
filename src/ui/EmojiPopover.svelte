<script lang="ts">
  import { tt } from '../core/i18n'
  import { ed, insertText } from '../core/editing.svelte'
  import { loadEmoji, type EmojiGroup } from '../core/iconset.svelte'
  import { app } from '../core/store.svelte'
  import { dlgx } from './dlgclose'
  import Icon from './Icon.svelte'

  // Вікно емодзі для вставки в текст: повний набір, пошук за назвою, нещодавні
  let groups = $state<EmojiGroup[]>([])
  let tab = $state(-1)
  let q = $state('')
  let recent = $state<string[]>(load())
  let input: HTMLInputElement | undefined = $state()

  function load(): string[] {
    try {
      const v = JSON.parse(localStorage.getItem('mynote.emoji') ?? '[]')
      return Array.isArray(v) ? v.slice(0, 32) : []
    } catch {
      return []
    }
  }

  $effect(() => {
    if (!app.emojiOpen) return
    void loadEmoji().then((g) => (groups = g))
    if (tab === -1 && !recent.length) tab = 0
    // На телефоні фокус у пошуку одразу відкривав би клавіатуру, поки нічого ще не шукали
    if (matchMedia('(pointer: fine)').matches) queueMicrotask(() => input?.focus())
  })

  const low = $derived(q.trim().toLowerCase())
  const found = $derived(low ? groups.flatMap((g) => g.items.filter(([e, k]) => k.includes(low) || e === low)).map(([e]) => e) : [])
  const items = $derived(low ? found : tab === -1 ? recent : (groups[tab]?.items.map(([e]) => e) ?? []))

  function pick(e: string) {
    recent = [e, ...recent.filter((x) => x !== e)].slice(0, 32)
    try {
      localStorage.setItem('mynote.emoji', JSON.stringify(recent))
    } catch {
      /* ігноруємо */
    }
    if (ed.editor) insertText(e)
  }
  const close = () => {
    app.emojiOpen = false
    q = ''
  }
</script>

<svelte:window onkeydown={(e) => app.emojiOpen && e.key === 'Escape' && close()} />

{#if app.emojiOpen}
  <button class="scrim" aria-label={tt('Закрити смайли')} onclick={close}></button>
  <div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Смайли')}>
    <div class="sr">
      <Icon name="search" size={18} />
      <input bind:this={input} bind:value={q} placeholder={tt('Пошук емодзі: усмішка, серце, їжа…')} aria-label={tt('Пошук емодзі')} />
    </div>
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={tab === -1 && !low} class:on={tab === -1 && !low} onclick={() => ((tab = -1), (q = ''))}>{tt('Нещодавні')}</button>
      {#each groups as g, i (g.name)}
        <button role="tab" aria-selected={tab === i && !low} class:on={tab === i && !low} onclick={() => ((tab = i), (q = ''))}>{g.name}</button>
      {/each}
    </div>
    <div class="grid">
      {#each items as e (e)}
        <button class="cell" onclick={() => pick(e)} aria-label={tt('Емодзі {e}', { e })}>{e}</button>
      {:else}
        <p>{low ? tt('Нічого не знайдено') : groups.length ? tt('Тут з’являться емодзі, якими ви користувалися.') : tt('Завантаження…')}</p>
      {/each}
    </div>
  </div>
{/if}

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
    gap: 8px;
    margin: 12px 56px 8px 12px;
    padding: 0 10px !important;
    height: 36px;
    border-radius: 8px;
    background: var(--fl2);
    flex: none;
  }
  .sr input {
    flex: 1;
    min-width: 0;
    height: 100%;
    background: none;
    border: 0;
    outline: none;
    font-size: 14px;
  }
  .tabs {
    display: flex;
    gap: 4px;
    padding: 0 12px 8px;
    overflow-x: auto;
    border-bottom: 1px solid var(--bd);
    flex: none;
  }
  .tabs button {
    flex: none;
    height: 30px;
    padding: 0 12px;
    border-radius: 8px;
    font-size: 13px;
    color: var(--ink2);
  }
  .tabs button.on {
    background: var(--inv);
    color: var(--oninv);
    font-weight: 500;
  }
  .grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
    grid-auto-rows: 48px;
    gap: 2px;
    overflow-y: auto;
    padding: 10px 12px 14px;
    align-content: start;
  }
  .cell {
    border-radius: 10px;
    font-size: 28px;
    line-height: 1;
    font-family: 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;
  }
  .cell:hover {
    background: var(--hv);
  }
  p {
    grid-column: 1 / -1;
    padding: 14px 8px;
    text-align: center;
    color: var(--ink2);
    font-size: 13px;
  }
</style>
