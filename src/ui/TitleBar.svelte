<script lang="ts">
  import { tt } from '../core/i18n'
  import Logo from './Logo.svelte'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { onMount } from 'svelte'
  import { windowsVersion } from '../core/version'

  // Тонка смуга вікна Windows-застосунку: перетягування, згорнути, розгорнути, закрити.
  // Системну смугу вимкнено в tauri.conf.json, тому її малюємо самі в стилі дизайну.
  const win = getCurrentWindow()
  let maximized = $state(false)
  let version = $state<string | null>(null)

  onMount(() => {
    windowsVersion().then((v) => (version = v))
    win.isMaximized().then((m) => (maximized = m))
    let off: (() => void) | undefined
    win.onResized(async () => (maximized = await win.isMaximized())).then((u) => (off = u))
    return () => off?.()
  })
</script>

<header class="ttl" data-tauri-drag-region>
  <span class="lgw" data-tauri-drag-region><Logo size={16} /></span>
  <span class="name" data-tauri-drag-region>Mnemos Note{#if version}<span class="ver" data-tauri-drag-region>&nbsp;v{version}</span>{/if}</span>
  <span class="sp" data-tauri-drag-region></span>
  <div class="wc">
    <button aria-label={tt('Згорнути')} onclick={() => win.minimize()}>
      <svg class="i" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M5 12h14" /></svg>
    </button>
    <button aria-label={maximized ? tt('Відновити розмір') : tt('Розгорнути')} onclick={() => win.toggleMaximize()}>
      <svg class="i" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
        {#if maximized}
          <rect x="7.5" y="3.5" width="12" height="12" rx="2" /><path d="M16.5 15.5v2a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2" />
        {:else}
          <rect x="5.5" y="5.5" width="13" height="13" rx="2" />
        {/if}
      </svg>
    </button>
    <button class="close" aria-label={tt('Закрити')} onclick={() => win.close()}>
      <svg class="i" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </div>
</header>

<style>
  .ttl {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 28px;
    display: flex;
    align-items: center;
    padding-left: 14px;
    gap: 8px;
    font-size: 12px;
    color: var(--ink2);
    user-select: none;
    z-index: 30;
  }
  .lgw {
    display: flex;
    flex: none;
  }
  .lgw :global(svg) {
    pointer-events: none;
  }
  .ver {
    opacity: 0.7;
  }
  .sp {
    flex: 1;
    height: 100%;
  }
  .wc {
    display: flex;
    height: 28px;
  }
  .wc button {
    width: 46px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink);
  }
  .wc button:hover {
    background: var(--hv);
  }
  .wc .close:hover {
    background: var(--dg);
    color: var(--bg);
  }
  .i {
    stroke-width: 1.4;
  }
</style>
