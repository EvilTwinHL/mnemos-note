<script lang="ts">
  import { onMount, tick } from 'svelte'

  // Підказка з назвою кнопки при наведенні мишки. Працює для всіх кнопок із aria-label, title чи data-tip,
  // тож нові кнопки отримують її без додаткового коду. На дотик підказки не потрібні.
  let text = $state('')
  let x = $state(0)
  let y = $state(0)
  let below = $state(true)
  let shown = $state(false)
  let box = $state<HTMLDivElement>()

  let timer: ReturnType<typeof setTimeout> | undefined
  let current: HTMLElement | null = null

  function labelOf(el: HTMLElement): string {
    // Власний title замінюємо на data-tip, щоб не було двох підказок одразу (наша й системна)
    const title = el.getAttribute('title')
    if (title) {
      el.dataset.tip = title
      el.removeAttribute('title')
    }
    const tip = el.dataset.tip
    if (tip) return tip
    const aria = el.getAttribute('aria-label')
    if (!aria) return ''
    // Кнопка з видимим підписом (наприклад «Модулі») у підказці не потребує
    const visible = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    return visible && visible.toLowerCase().includes(aria.toLowerCase().slice(0, 4)) ? '' : aria
  }

  function hide() {
    clearTimeout(timer)
    shown = false
    current = null
  }

  function place(el: HTMLElement) {
    const r = el.getBoundingClientRect()
    const w = box?.offsetWidth ?? 120
    const h = box?.offsetHeight ?? 30
    below = r.bottom + h + 14 < window.innerHeight
    y = below ? r.bottom + 8 : r.top - h - 8
    x = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))
  }

  onMount(() => {
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('button, [role="button"], [data-tip], [title]')
      if (!el || el === current) return
      hide()
      const t = labelOf(el)
      if (!t) return
      current = el
      timer = setTimeout(async () => {
        if (!el.isConnected || current !== el) return
        text = t
        shown = true
        // Спершу малюємо, щоб знати розмір, потім ставимо на місце
        await tick()
        place(el)
      }, 450)
    }
    const out = (e: PointerEvent) => {
      if (current && !current.contains(e.relatedTarget as Node | null)) hide()
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
      clearTimeout(timer)
    }
  })
</script>

{#if shown}
  <div class="tip" role="tooltip" bind:this={box} style="left:{x}px;top:{y}px">{text}</div>
{/if}

<style>
  .tip {
    position: fixed;
    z-index: 90;
    max-width: 260px;
    padding: 6px 10px;
    border-radius: 10px;
    background: var(--inv);
    color: var(--oninv);
    font-size: 12px;
    line-height: 16px;
    font-weight: 500;
    box-shadow: var(--sh2);
    pointer-events: none;
    white-space: nowrap;
    animation: tipin 120ms ease-out;
  }
  @keyframes tipin {
    from {
      opacity: 0;
      transform: translateY(2px);
    }
  }
</style>
