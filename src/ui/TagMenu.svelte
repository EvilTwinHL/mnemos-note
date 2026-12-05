<script lang="ts">
  import { tt, LOCALE } from '../core/i18n'
  import { onMount } from 'svelte'
  import { allTags, app, clearTagFilter, tagHue, togglePinTag, toggleTagFilter } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Усі теги списком: пошук, вибір кількох (нотатка має містити їх усі), закріплення на смужці.
  // На комп'ютері випадає над кнопкою, на телефоні стає нижньою панеллю.
  let { anchor }: { anchor: HTMLElement | undefined } = $props()
  const close = () => (app.tagMenu = false)
  let q = $state('')
  let input: HTMLInputElement | undefined = $state()
  onMount(() => {
    if (!app.phone) input?.focus()
  })

  const list = $derived.by(() => {
    const low = q.trim().toLowerCase().replace(/^#/, '')
    return allTags()
      .filter((t) => !low || t.tag.toLowerCase().includes(low))
      .sort((a, b) => Number(app.tags.includes(b.tag)) - Number(app.tags.includes(a.tag)) || Number(app.pinnedTags.includes(b.tag)) - Number(app.pinnedTags.includes(a.tag)) || a.tag.localeCompare(b.tag, LOCALE))
  })

  const pos = $derived.by(() => {
    const r = anchor?.getBoundingClientRect()
    if (!r || app.phone) return ''
    const left = Math.max(8, Math.min(r.left, innerWidth - 328))
    return `left:${left}px;bottom:${innerHeight - r.top + 8}px;`
  })
</script>

<svelte:window onkeydown={(e) => app.tagMenu && e.key === 'Escape' && close()} />

<button class="scrim sc" aria-label={tt('Закрити')} onclick={close}></button>
<div class="tm island" class:sheet={app.phone} style={pos} role="dialog" aria-label={tt('Теги')}>
  <div class="sr">
    <Icon name="search" size={16} />
    <input bind:this={input} bind:value={q} placeholder={tt('Знайти тег')} aria-label={tt('Знайти тег')} />
  </div>
  <div class="ls">
    {#each list as t (t.tag)}
      {@const on = app.tags.includes(t.tag)}
      {@const pin = app.pinnedTags.includes(t.tag)}
      <div class="r" class:on>
        <button class="nm" role="checkbox" aria-checked={on} onclick={() => toggleTagFilter(t.tag)}>
          <span class="ck" class:on>{#if on}<Icon name="tick" size={12} />{/if}</span>
          <i class="dt" style="background:{tagHue(t.tag) || 'var(--ink2)'}"></i>
          <span class="t">#{t.tag}</span>
          <span class="n">{t.count}</span>
        </button>
        <button class="pn" class:on={pin} aria-label={pin ? tt('Відкріпити #{tag}', { tag: t.tag }) : tt('Закріпити #{tag} на смужці', { tag: t.tag })} title={pin ? tt('Відкріпити зі смужки') : tt('Закріпити на смужці')} onclick={() => togglePinTag(t.tag)}><Icon name="pin" size={14} /></button>
      </div>
    {:else}
      <p class="none">{q ? tt('Такого тегу немає.') : tt('Тегів ще немає.')}</p>
    {/each}
  </div>
  <div class="ft">
    <button onclick={() => ((app.tagsOpen = true), close())}>{tt('Керувати тегами…')}</button>
    {#if app.tags.length}<button onclick={clearTagFilter}>{tt('Скинути ({length})', { length: app.tags.length })}</button>{/if}
  </div>
</div>

<style>
  .sc {
    background: transparent;
  }
  .tm {
    position: fixed;
    z-index: 62;
    width: 320px;
    max-height: min(420px, 70vh);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 18px;
  }
  .tm.sheet {
    left: 8px;
    right: 8px;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    width: auto;
    max-height: 70vh;
  }
  .sr {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 10px 10px 4px;
    padding: 0 12px;
    height: 36px;
    border-radius: 18px;
    background: var(--fl2);
    color: var(--ink2);
  }
  .sr input {
    flex: 1;
    min-width: 0;
    background: none;
    border: 0;
    outline: 0;
    color: var(--ink);
  }
  .ls {
    flex: 1;
    overflow-y: auto;
    padding: 4px 6px;
  }
  .r {
    display: flex;
    align-items: center;
    border-radius: 10px;
  }
  .r:hover {
    background: var(--fl2);
  }
  .nm {
    flex: 1;
    min-width: 0;
    height: 36px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    text-align: left;
  }
  .ck {
    width: 16px;
    height: 16px;
    border-radius: 5px;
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
  .dt {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex: none;
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    font-size: 12px;
    color: var(--ink2);
  }
  .pn {
    width: 30px;
    height: 30px;
    border-radius: 15px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    opacity: 0.45;
    flex: none;
  }
  .r:hover .pn,
  .pn.on {
    opacity: 1;
  }
  .pn.on {
    color: var(--ink);
    background: var(--hv);
  }
  .none {
    padding: 18px;
    text-align: center;
    color: var(--ink2);
    font-size: 13px;
  }
  .ft {
    display: flex;
    justify-content: space-between;
    padding: 8px 14px 10px;
    border-top: 1px solid var(--bd);
    font-size: 13px;
  }
  .ft button {
    color: var(--ink2);
  }
  .ft button:hover {
    color: var(--ink);
  }
</style>