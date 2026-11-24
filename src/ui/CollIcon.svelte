<script lang="ts">
  import { ensureLucide, lucideIcons, lucideName } from '../core/iconset.svelte'
  import type { Collection } from '../core/types'
  import Icon from './Icon.svelte'

  /** Значок теки: свій (емодзі чи Lucide, у кольорі теки) або звичайна папка / розумна папка */
  let { col, size = 20, gap = false }: { col: { icon?: string; smart?: string }; size?: number; gap?: boolean } = $props()

  const ln = $derived(lucideName(col.icon))
  $effect(() => {
    if (ln) void ensureLucide()
  })
  const node = $derived(ln ? (lucideIcons()?.[ln] ?? null) : null)
</script>

{#if col.icon && !ln}
  <span class="em" style="font-size:{Math.round(size * 0.86)}px;width:{size}px;height:{size}px;{gap ? 'margin-right:8px;' : ''}">{col.icon}</span>
{:else if ln}
  <svg class="lu" style={gap ? 'margin-right:8px' : undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {#if node}{#each node as [tag, attrs], i (i)}<svelte:element this={tag} {...attrs} />{/each}{/if}
  </svg>
{:else}
  <Icon name={col.smart !== undefined ? 'search' : 'folder'} {size} />
{/if}

<style>
  .em {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    flex: none;
    font-family: 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;
  }
  .lu {
    flex: none;
  }
</style>
