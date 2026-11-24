<script lang="ts">
  import { tt } from '../core/i18n'
  import { allTags, app, clearTagFilter, showTag, tagHue } from '../core/store.svelte'
  import { buildTagTree, type TagNode } from '../core/search'
  import Icon from './Icon.svelte'
  import TagTree from './TagTree.svelte'

  // Теги деревом: #проєкт/назва лежить усередині #проєкт. Клік показує нотатки з цим тегом (і вкладеними).
  let { nodes = undefined, depth = 0 }: { nodes?: TagNode[]; depth?: number } = $props()

  const list = $derived(nodes ?? buildTagTree(allTags()))
  let closed = $state<Record<string, boolean>>({})
</script>

{#each list as n (n.path)}
  <div class="tg" style="padding-left:{depth * 14}px">
    <button class="cv" aria-label={closed[n.path] ? tt('Розгорнути') : tt('Згорнути')} disabled={!n.children.length} onclick={() => (closed[n.path] = !closed[n.path])}>
      {#if n.children.length}<Icon name={closed[n.path] ? 'chev-r' : 'chev-d'} size={14} />{/if}
    </button>
    <button class="nm" class:on={app.tags.includes(n.path)} onclick={() => (app.tags.includes(n.path) ? clearTagFilter() : showTag(n.path))}>
      <span class="h" style="color:{tagHue(n.path) || 'inherit'}">#</span><span class="t">{n.name}</span><span class="n2">{n.count}</span>
    </button>
  </div>
  {#if n.children.length && !closed[n.path]}
    <TagTree nodes={n.children} depth={depth + 1} />
  {/if}
{/each}

<style>
  .tg {
    display: flex;
    align-items: center;
    min-width: 0;
  }
  .cv {
    width: 22px;
    height: 30px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .nm {
    flex: 1;
    min-width: 0;
    height: var(--rh, 30px);
    border-radius: 10px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    text-align: left;
  }
  .nm:hover {
    background: var(--hv);
  }
  .nm.on {
    background: var(--inv);
    color: var(--oninv);
  }
  .h {
    color: var(--ink2);
    flex: none;
  }
  .nm.on .h {
    color: inherit;
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
  }
  .n2 {
    font-size: 12px;
    color: var(--ink2);
    flex: none;
  }
  .nm.on .n2 {
    color: inherit;
  }
</style>
