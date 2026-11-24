<script lang="ts">
  import { tt } from '../core/i18n'
  import { linkGraph } from '../core/tools'
  import { openNote } from '../core/store.svelte'

  // Граф зв'язків: нотатки як точки, посилання [[Назва]] як лінії. Клік по точці відкриває нотатку.
  let isolated = $state(false)
  const graph = $derived(linkGraph(isolated))
  const nodeById = $derived(new Map(graph.nodes.map((n) => [n.id, n])))
  let hover = $state<string | null>(null)
</script>

<div class="bar">
  <span class="hint">{tt('{length} нотаток, {length2} зв\'язків. Зв\'язок створює запис [[Назва]] у тексті.', { length: graph.nodes.length, length2: graph.edges.length })}</span>
  <label class="chk"><input type="checkbox" bind:checked={isolated} /> {tt('Показати й окремі')}</label>
</div>
<div class="body">
  {#if !graph.nodes.length}
    <p class="empty">{tt('Зв\'язків поки немає. Напишіть у нотатці [[Назва іншої нотатки]], і вона з\'явиться тут.')}</p>
  {:else}
    <svg class="graph" viewBox="0 0 640 640" role="img" aria-label={tt('Граф зв\'язків між нотатками')}>
      {#each graph.edges as e (e.from + e.to)}
        {@const a = nodeById.get(e.from)}
        {@const b = nodeById.get(e.to)}
        {#if a && b}
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} class="ed" class:hot={hover === e.from || hover === e.to} />
        {/if}
      {/each}
      {#each graph.nodes as n (n.id)}
        <g
          class="nd"
          class:hot={hover === n.id}
          role="button"
          tabindex="0"
          aria-label={n.title}
          onclick={() => openNote(n.id)}
          onkeydown={(e) => e.key === 'Enter' && openNote(n.id)}
          onpointerenter={() => (hover = n.id)}
          onpointerleave={() => (hover = null)}
        >
          <circle cx={n.x} cy={n.y} r={6 + Math.min(n.links, 8) * 1.6} />
          <text x={n.x} y={n.y - 11 - Math.min(n.links, 8) * 1.6} text-anchor="middle">{n.title.length > 22 ? n.title.slice(0, 21) + '…' : n.title}</text>
        </g>
      {/each}
    </svg>
  {/if}
</div>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 20px 10px;
    flex: none;
  }
  .hint {
    flex: 1;
    font-size: 13px;
    color: var(--ink2);
  }
  .chk {
    font-size: 13px;
    display: flex;
    gap: 6px;
    align-items: center;
    white-space: nowrap;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 0 16px 16px;
  }
  .empty {
    padding: 24px;
    text-align: center;
    color: var(--ink2);
    font-size: 14px;
  }
  .graph {
    width: 100%;
    height: 100%;
    min-height: 420px;
    background: var(--fl2);
    border-radius: 16px;
  }
  .ed {
    stroke: var(--ink2);
    stroke-opacity: 0.35;
    stroke-width: 1.2;
  }
  .ed.hot {
    stroke-opacity: 0.9;
    stroke: var(--ink);
  }
  .nd {
    cursor: pointer;
    outline: none;
  }
  .nd circle {
    fill: var(--mk);
    stroke: var(--ink);
    stroke-width: 1.4;
  }
  .nd.hot circle {
    fill: var(--inv);
  }
  .nd text {
    font-size: 11px;
    fill: var(--ink);
    paint-order: stroke;
    stroke: var(--fl2);
    stroke-width: 3px;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .graph {
    border-radius: 8px;
  }
</style>