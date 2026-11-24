<script lang="ts">
  import { tt } from '../core/i18n'
  import { acceptWiki, ed } from '../core/editing.svelte'
  import Icon from './Icon.svelte'

  // Підказки після набору [[ : нотатки, на які можна послатися, і «Створити» для нової назви
  const w = $derived(ed.wiki)
  // Не виходимо за межі екрана
  const left = $derived(Math.max(8, Math.min(w.x, (typeof innerWidth === 'number' ? innerWidth : 800) - 280)))
  const flip = $derived(typeof innerHeight === 'number' && w.y + 220 > innerHeight)
</script>

<div class="ws pop" role="listbox" aria-label={tt('Нотатки для посилання')} style="left:{left}px;{flip ? `bottom:${innerHeight - w.y + 28}px` : `top:${w.y}px`}">
  {#each w.items as it, i (it.title + i)}
    <button
      class="it"
      class:on={i === w.index}
      role="option"
      aria-selected={i === w.index}
      onpointerdown={(e) => e.preventDefault()}
      onclick={() => acceptWiki(i)}
    >
      <Icon name={it.create ? 'plus' : 'note'} size={16} />
      <span>{it.create ? tt('Створити «{title}»', { title: it.title }) : it.title}</span>
    </button>
  {/each}
</div>

<style>
  .ws {
    position: fixed;
    z-index: 60;
    width: 268px;
    max-height: 240px;
    overflow-y: auto;
    padding: 4px;
    border-radius: 14px;
    background: var(--fl);
    border: 1px solid var(--bd);
    box-shadow: var(--sh2);
    font-family: var(--ui);
    font-size: 14px;
  }
  .it {
    width: 100%;
    min-height: 34px;
    padding: 0 10px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
  }
  .it span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .it.on,
  .it:hover {
    background: var(--hv);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .ws {
    border-radius: 7px;
  }
  :global(.desk) .it {
    min-height: 28px;
  }
</style>
