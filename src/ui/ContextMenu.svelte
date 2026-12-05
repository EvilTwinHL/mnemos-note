<script lang="ts">
  import { tt } from '../core/i18n'
  import { tick, untrack } from 'svelte'
  import { hueFor } from '../core/hues'
  import { app, closeMenu, type MenuItem } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  const spec = $derived(app.menu)
  let stack = $state<MenuItem[][]>([])
  let el = $state<HTMLDivElement>()
  let pos = $state({ left: 0, top: 0, ready: false })
  // Висота видимої області (на iPhone 100vh більша за неї, тому довге меню виходило за екран і не гортувалось)
  let maxH = $state(0)
  const viewH = () => window.visualViewport?.height ?? window.innerHeight

  const items = $derived(stack.length ? stack[stack.length - 1] : (spec?.items ?? []))

  // Нове меню починається з першої сторінки (untrack: цей ефект не має слухати власні записи)
  $effect(() => {
    spec
    untrack(() => {
      stack = []
      pos.ready = false
    })
  })

  // Після кожної зміни вмісту ставимо меню біля якоря й тримаємо в межах вікна
  $effect(() => {
    items
    if (!spec || !el) return
    const s = spec
    maxH = Math.floor(viewH()) - 16
    tick().then(() => {
      if (!el) return
      const w = el.offsetWidth
      const h = el.offsetHeight
      let left = s.align === 'right' ? s.x - w : s.x
      let top = s.up ? s.y - h : s.y
      left = Math.max(8, Math.min(left, window.innerWidth - w - 8))
      top = Math.max(8, Math.min(top, viewH() - h - 8))
      pos.left = left
      pos.top = top
      pos.ready = true
    })
  })

  async function run(it: MenuItem) {
    if (it.children) {
      stack = [...stack, it.children]
      return
    }
    closeMenu()
    await it.run?.()
  }
</script>

<svelte:window onkeydown={(e) => app.menu && e.key === 'Escape' && closeMenu()} />

{#if spec}
  <button
    class="back"
    aria-label={tt('Закрити меню')}
    onclick={closeMenu}
    oncontextmenu={(e) => {
      e.preventDefault()
      closeMenu()
    }}
  ></button>
  <div
    class="menu"
    class:show={pos.ready}
    class:up={spec.up}
    role="menu"
    bind:this={el}
    style="left:{pos.left}px;top:{pos.top}px;visibility:{pos.ready ? 'visible' : 'hidden'};{maxH > 0 ? `max-height:${maxH}px` : ''}"
  >
    {#if stack.length}
      <button class="it" onclick={() => (stack = stack.slice(0, -1))}>
        <Icon name="chev-l" size={18} /><span>{tt('Назад')}</span>
      </button>
      <div class="cs"></div>
    {/if}
    {#each items as it, i (i)}
      {#if it.sep}
        <div class="cs"></div>
      {:else if it.head}
        <div class="gl">{it.label}</div>
      {:else if it.swatches}
        <div class="sw">
          {#each it.swatches as hex (hex)}
            <button
              class="s"
              class:cur={it.current?.toLowerCase() === hex.toLowerCase()}
              style="background:{hueFor(hex, app.dark)}"
              aria-label={tt('Колір {hex}', { hex })}
              onclick={() => {
                it.onSwatch?.(hex)
                closeMenu()
              }}
            ></button>
          {/each}
        </div>
      {:else}
        <button class="it" class:danger={it.danger} role="menuitem" onclick={() => run(it)}>
          {#if it.icon}<Icon name={it.icon} size={18} />{/if}
          <span>{it.label}</span>
          {#if it.tag}<i class="tag-mod">{it.tag}</i>{/if}
          {#if it.kbd}<kbd>{it.kbd}</kbd>{/if}
          {#if it.checked !== undefined}<span class="ck" class:on={it.checked} aria-hidden="true">{#if it.checked}<Icon name="tick" size={14} />{/if}</span>{/if}
          {#if it.children}<Icon name="chev-r" size={14} />{/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .back {
    position: fixed;
    inset: 0;
    z-index: 59;
    background: transparent;
    cursor: default;
  }
  .menu {
    position: fixed;
    z-index: 60;
    min-width: 248px;
    max-width: calc(100vw - 16px);
    background: color-mix(in srgb, var(--bar) 68%, transparent);
    -webkit-backdrop-filter: blur(9px) saturate(1.8);
    backdrop-filter: blur(9px) saturate(1.8);
    border: 1px solid color-mix(in srgb, var(--bd) 55%, transparent);
    border-radius: 16px;
    transform-origin: top center;
    box-shadow: var(--sh3);
    padding: 6px;
    max-height: calc(100dvh - 16px);
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-y;
    /* Після довгого дотику палець лежить на меню: текст пунктів не має виділятися */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .menu.up {
    transform-origin: bottom center;
  }
  /* Рух починається лише тоді, коли меню вже стоїть на місці */
  .menu.show {
    animation: menu-in 340ms var(--spring);
  }
  @keyframes menu-in {
    from {
      opacity: 0;
      transform: scale(0.82);
    }
  }
  .it {
    width: 100%;
    min-height: 36px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 10px;
    font-size: 14px;
    line-height: 20px;
    text-align: left;
  }
  /* Позначка (.ck) не є підписом і не має розтягуватись на всю вільну ширину */
  .it span:not(.ck) {
    flex: 1;
    white-space: nowrap;
  }
  .it:hover,
  .it:focus-visible {
    background: var(--hv);
  }
  .it.danger {
    color: var(--dg);
  }
  .ck {
    margin-left: auto;
    width: 20px;
    height: 20px;
    border-radius: 10px;
    border: 1.5px solid var(--ink2);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .ck.on {
    background: var(--inv);
    border-color: var(--inv);
    color: var(--oninv);
  }
  kbd {
    font: 400 12px var(--ui);
    color: var(--ink2);
  }
  .cs {
    height: 1px;
    background: var(--bd);
    margin: 4px 6px;
  }
  .gl {
    padding: 6px 10px 2px;
    font-size: 12px;
    line-height: 16px;
    font-weight: 600;
    color: var(--ink2);
  }
  .sw {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    padding: 8px 10px;
  }
  .s {
    width: 28px;
    height: 28px;
    border-radius: 14px;
    border: 2px solid transparent;
  }
  .s.cur {
    border-color: var(--ink);
    box-shadow: 0 0 0 2px var(--fl) inset;
  }
  :global(.phone) .it {
    min-height: 44px;
    font-size: 15px;
  }

  /* Комп'ютер: компактне меню, як у Claude */
  :global(.desk) .menu {
    min-width: 220px;
    border-radius: 10px;
    padding: 4px;
  }
  :global(.desk) .it {
    min-height: 28px;
    border-radius: 6px;
    gap: 10px;
    padding: 0 8px;
    font-size: 13px;
    line-height: 18px;
  }
  :global(.desk) .it :global(.i) {
    width: 16px;
    height: 16px;
  }
  :global(.desk) .gl {
    padding: 5px 8px 1px;
    font-size: 11px;
  }
  :global(.desk) .ck {
    width: 16px;
    height: 16px;
    border-radius: 5px;
  }
  :global(.desk) .cs {
    margin: 3px 4px;
  }
  :global(.desk) .s {
    width: 20px;
    height: 20px;
    border-radius: 10px;
  }
  :global(.desk) .sw {
    gap: 8px;
    padding: 6px 8px;
  }</style>
