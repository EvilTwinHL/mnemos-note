<script lang="ts">
  import { tt, LOCALE } from '../core/i18n'
  import { allTags, app, clearTagFilter, tagHue, toggleTagFilter } from '../core/store.svelte'
  import Icon from './Icon.svelte'
  import TagMenu from './TagMenu.svelte'

  // Смужка тегів під списком: вибрані фільтри (з ×) і закріплені теги в один-два рядки, без прокрутки.
  // Решта тегів у списку за кнопкою «Теги». Поки нічого не закріплено, показуються 6 найчастіших.
  const all = $derived(allTags())
  const quick = $derived.by(() => {
    const names = new Set(all.map((t) => t.tag))
    const base = app.pinnedTags.length
      ? app.pinnedTags.filter((t) => names.has(t))
      : [...all].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, LOCALE)).slice(0, 6).map((t) => t.tag)
    return base.filter((t) => !app.tags.includes(t))
  })
  const count = (tag: string) => all.find((t) => t.tag === tag)?.count ?? 0
  let btn: HTMLButtonElement | undefined = $state()
</script>

<div class="ts" role="group" aria-label={tt('Теги')}>
  <button bind:this={btn} class="all" class:on={app.tagMenu} aria-label={tt('Усі теги')} title={tt('Усі теги')} aria-expanded={app.tagMenu} onclick={() => (app.tagMenu = !app.tagMenu)}>
    <Icon name="tagicon" size={16} />
  </button>
  <div class="cl">
    {#each app.tags as t (t)}
      <button class="c on" style="--tc:{tagHue(t)}" title={tt('Прибрати з фільтра')} onclick={() => toggleTagFilter(t)}>#{t}<Icon name="close" size={12} /></button>
    {/each}
    {#each quick as t (t)}
      <button class="c" style="--tc:{tagHue(t)}" onclick={() => toggleTagFilter(t)}>#{t}<i>{count(t)}</i></button>
    {/each}
    {#if app.tags.length > 1}<button class="rs" onclick={clearTagFilter}>{tt('Скинути')}</button>{/if}
    {#if !app.tags.length && !quick.length}<span class="none">{tt('Тегів ще немає. Додайте їх до нотатки кнопкою «+ тег».')}</span>{/if}
  </div>
</div>
{#if app.tagMenu}<TagMenu anchor={btn} />{/if}

<style>
  .ts {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    /* Та сама висота, що в низу бічної панелі (лінія, «Архів» і «Кошик», профіль і її відступ 12px):
       лінії стоять на одному рівні, скільки б рядків тегів не було (уміщаються два) */
    box-sizing: border-box;
    height: 87px;
    padding: 12px 8px 12px 6px;
    border-top: 1px solid var(--bd);
    flex: none;
    min-width: 0;
  }
  .all {
    width: 28px;
    height: 28px;
    border-radius: 17px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--fl2);
  }
  .all:hover,
  .all.on {
    background: var(--hv);
  }
  .cl {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
    max-height: 62px;
    overflow: hidden;
    align-content: flex-start;
  }
  .c {
    height: 28px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--bd);
    font-size: 12px;
    white-space: nowrap;
    max-width: 100%;
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .c i {
    font-style: normal;
    color: var(--ink2);
  }
  .c[style*='--tc:#'],
  .c[style*='--tc:rgb'] {
    background: color-mix(in srgb, var(--tc) 18%, transparent);
    border-color: color-mix(in srgb, var(--tc) 55%, transparent);
  }
  .c:hover {
    background: var(--hv);
  }
  .c.on,
  .c.on[style] {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .rs {
    height: 28px;
    padding: 0 8px;
    font-size: 12px;
    color: var(--ink2);
  }
  .rs:hover {
    color: var(--ink);
  }
  .none {
    font-size: 12px;
    color: var(--ink2);
    line-height: 16px;
    padding-top: 7px;
  }
</style>