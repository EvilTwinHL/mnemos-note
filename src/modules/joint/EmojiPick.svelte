<script lang="ts">
  // Смайл перед рядком: той самий набір, що й у значку нотатки
  import { loadEmoji, type EmojiGroup } from '../../core/iconset.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { jt } from './words'

  let { value, onchange }: { value: string; onchange: (v: string) => void } = $props()

  let open = $state(false)
  let groups = $state.raw<EmojiGroup[]>([])
  let tab = $state(0)
  let q = $state('')

  const QUICK = ['🛒', '🍳', '🧹', '🛁', '👜', '🧺', '🍽️', '☕', '💊', '📞', '🎁', '❤️']
  const low = $derived(q.trim().toLowerCase())
  const items = $derived(low ? groups.flatMap((g) => g.items.filter(([e, k]) => k.includes(low) || e === low)).map(([e]) => e) : (groups[tab]?.items.map(([e]) => e) ?? []))

  async function toggle() {
    open = !open
    if (open && !groups.length) groups = await loadEmoji()
  }
  function pick(e: string) {
    onchange(e)
    open = false
  }
</script>

<button type="button" class="btn sqr face" aria-label={jt('emoji')} aria-expanded={open} onclick={toggle}>
  {#if value}<span>{value}</span>{:else}<Icon name="smile" size={20} />{/if}
</button>

{#if open}
  <div class="panel">
    <input bind:value={q} placeholder={jt('search')} aria-label={jt('search')} />
    <div class="chips">
      {#if value}<button type="button" class="btn" onclick={() => pick('')}>{jt('noEmoji')}</button>{/if}
      {#each QUICK as e (e)}<button type="button" class="cell" onclick={() => pick(e)}>{e}</button>{/each}
    </div>
    {#if !low}
      <div class="tabs">
        {#each groups as g, i (g.name)}<button type="button" class:on={tab === i} title={g.name} aria-label={g.name} onclick={() => (tab = i)}>{g.items[0]?.[0]}</button>{/each}
      </div>
    {/if}
    <div class="grid">
      {#each items as e (e)}<button type="button" class="cell" onclick={() => pick(e)}>{e}</button>{/each}
    </div>
  </div>
{/if}

<style>
  .face span {
    font-size: 22px;
    line-height: 1;
  }
  .panel {
    order: 9;
    flex-basis: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
    border: 1px solid var(--bd);
    border-radius: 14px;
    padding: 8px;
  }
  .tabs {
    display: flex;
    gap: 2px;
    overflow-x: auto;
  }
  .tabs button {
    flex: none;
    width: 36px;
    height: 32px;
    border-radius: 8px;
    font-size: 18px;
  }
  .tabs button.on {
    background: var(--hv);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
    max-height: 190px;
    overflow-y: auto;
  }
  .cell {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    font-size: 24px;
    line-height: 1;
  }
  .cell:hover {
    background: var(--hv);
  }
</style>
