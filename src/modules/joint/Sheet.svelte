<script lang="ts">
  // Вікно поверх сторінки «Спільних»: на телефоні знизу, на комп'ютері посередині.
  import type { Snippet } from 'svelte'
  import Icon from '../../ui/Icon.svelte'
  import { jt } from './words'
  import './joint.css'

  let { title, close, children, footer }: { title: string; close: () => void; children: Snippet; footer?: Snippet } = $props()

  // Вікно інструмента обрізає все, що виходить за нього, тому переносимось у корінь сторінки
  function portal(node: HTMLElement) {
    document.body.appendChild(node)
    node.focus()
    return { destroy: () => node.remove() }
  }

  function onkeydown(e: KeyboardEvent) {
    // Esc закриває лише це вікно, а не весь інструмент під ним
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  }
</script>

<div class="jx back" use:portal tabindex="-1" role="presentation" {onkeydown}>
  <button class="shade" aria-label={jt('close')} onclick={close}></button>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
    <header>
      <h2>{title}</h2>
      <button class="btn sqr" aria-label={jt('close')} onclick={close}><Icon name="close" size={18} /></button>
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</div>

<style>
  .back {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    outline: none;
    color: var(--ink);
  }
  .shade {
    position: absolute;
    inset: 0;
    background: var(--scr);
    -webkit-backdrop-filter: blur(5px);
    backdrop-filter: blur(5px);
    animation: fade var(--slow, 280ms) var(--ease, ease-out);
  }
  .sheet {
    position: relative;
    width: min(560px, 100%);
    max-height: 92dvh;
    display: flex;
    flex-direction: column;
    background: color-mix(in srgb, var(--bar) 72%, transparent);
    -webkit-backdrop-filter: blur(16px) saturate(1.8);
    backdrop-filter: blur(16px) saturate(1.8);
    border: 1px solid color-mix(in srgb, var(--bd) 55%, transparent);
    border-radius: 22px 22px 0 0;
    box-shadow: var(--sh2);
    padding-bottom: env(safe-area-inset-bottom, 0px);
    /* На телефоні вікно виїжджає знизу */
    animation: up var(--slow, 280ms) var(--ease, ease-out);
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @keyframes up {
    from {
      transform: translateY(48px);
      opacity: 0;
    }
  }
  @keyframes center {
    from {
      transform: translateY(10px) scale(0.97);
      opacity: 0;
    }
  }
  @media (min-width: 640px) {
    .back {
      align-items: center;
    }
    .sheet {
      border-radius: 18px;
      animation: center var(--slow, 280ms) var(--spring, ease-out);
    }
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 14px 8px 18px;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }
  .body {
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 4px 18px 14px;
  }
  /* Поля не стискаються, коли вікно переповнене: прокручується тіло вікна */
  .body > :global(*) {
    flex: none;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 18px 14px;
    border-top: 1px solid var(--bd);
  }
</style>
