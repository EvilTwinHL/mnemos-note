<script lang="ts">
  import { tick } from 'svelte'
  import { asks, type AskRequest } from '../core/ask.svelte'
  import { tt } from '../core/i18n'

  const req = $derived(asks.list[0])
  let value = $state('')
  let input = $state<HTMLInputElement>()
  let okBtn = $state<HTMLButtonElement>()
  let cancelBtn = $state<HTMLButtonElement>()
  let box = $state<HTMLElement>()
  let before: HTMLElement | null = null

  // Перше речення стає заголовком, решта поясненням
  const parts = $derived.by(() => {
    const m = /^([\s\S]*?(?:\?|(?=\n)))\s*([\s\S]*)$/.exec(req?.message ?? '')
    return m && m[2] ? { title: m[1], body: m[2] } : { title: req?.message ?? '', body: '' }
  })
  const okText = $derived(req?.ok ?? (req?.kind === 'confirm' ? tt('Так') : req?.kind === 'prompt' ? tt('Готово') : tt('Зрозуміло')))

  let shown: AskRequest | undefined
  $effect(() => {
    const r = req
    if (r === shown) return
    if (!shown && r) before = document.activeElement as HTMLElement | null
    shown = r
    if (!r) {
      before?.focus?.()
      return
    }
    value = r.value ?? ''
    void tick().then(() => {
      if (r.kind === 'prompt') input?.select()
      else (r.danger || r.kind === 'choice' ? cancelBtn : okBtn)?.focus()
    })
  })

  function finish(accepted: boolean, choice: string | null = null) {
    const r = asks.list.shift()
    if (!r) return
    r.resolve(r.kind === 'prompt' ? (accepted ? value : null) : r.kind === 'choice' ? choice : accepted)
  }

  // Перехоплення на фазі занурення: клавіші не мають дійти до вікна, що лежить під цим
  $effect(() => {
    if (!req) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        finish(false)
      } else if (e.key === 'Tab') {
        const items = [...(box?.querySelectorAll<HTMLElement>('input, button') ?? [])]
        const i = items.indexOf(document.activeElement as HTMLElement)
        e.preventDefault()
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
      } else if (!box?.contains(e.target as Node)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      } else e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
</script>

{#if req}
  <div class="back">
    <button class="veil" tabindex="-1" aria-label={tt('Скасувати')} onclick={() => finish(false)}></button>
    <div class="ask" role="alertdialog" aria-modal="true" aria-label={parts.title} bind:this={box}>
    <form onsubmit={(e) => (e.preventDefault(), finish(true))}>
      <h2>{parts.title}</h2>
      {#if parts.body}<p>{parts.body}</p>{/if}
      {#if req.kind === 'prompt'}
        <input bind:this={input} bind:value aria-label={parts.title} autocomplete="off" />
      {/if}
      <div class="row" class:col={req.kind === 'choice'}>
        {#if req.kind === 'choice'}
          {#each req.choices ?? [] as c (c.value)}
            <button type="button" class="go" class:danger={c.danger} onclick={() => finish(true, c.value)}>{c.label}</button>
          {/each}
        {/if}
        {#if req.kind !== 'alert'}
          <button type="button" class="ghost" bind:this={cancelBtn} onclick={() => finish(false)}>{tt('Скасувати')}</button>
        {/if}
        {#if req.kind !== 'choice'}
          <button type="submit" class="go" class:danger={req.danger} bind:this={okBtn}>{okText}</button>
        {/if}
      </div>
    </form>
    </div>
  </div>
{/if}

<style>
  .back {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    place-items: center;
    padding: 16px;
  }
  .veil {
    position: absolute;
    inset: 0;
    background: var(--scr);
    cursor: default;
  }
  .ask {
    position: relative;
    width: min(420px, 100%);
    max-height: 100%;
    overflow-y: auto;
    padding: 20px 22px 18px;
    border-radius: 18px;
    border: 1px solid var(--bd);
    background: var(--bg);
    color: var(--ink);
    box-shadow: var(--sh2);
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  h2 {
    margin: 0;
    font-size: 17px;
    line-height: 23px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
    font-size: 13.5px;
    line-height: 19px;
    color: var(--ink2);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  input {
    height: 44px;
    border-radius: 12px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 0 12px;
    font-size: 15px;
    outline: none;
  }
  input:focus {
    border-color: var(--ink2);
  }
  .row {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 6px;
  }
  /* Кілька варіантів: кнопки стовпчиком, «Скасувати» внизу */
  .row.col {
    flex-direction: column;
  }
  .row.col .ghost {
    order: 1;
  }
  .ghost,
  .go {
    flex: none;
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost {
    border: 1px solid var(--cbd);
  }
  .go {
    background: var(--inv);
    color: var(--oninv);
  }
  .go.danger {
    background: var(--dg);
    color: var(--bg);
  }
  :global(.phone) .back {
    place-items: end center;
    padding-bottom: max(12px, env(safe-area-inset-bottom));
  }
  :global(.desk) input {
    height: 32px;
    border-radius: 8px;
    font-size: 13.5px;
  }
  :global(.desk) .ghost,
  :global(.desk) .go {
    height: 30px;
    border-radius: 8px;
    font-size: 13px;
  }
</style>
