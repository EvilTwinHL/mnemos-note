<script lang="ts">
  import { onMount } from 'svelte'
  import { LOCALE, tt } from '../core/i18n'
  import { fetchUsage, type ServerUsage } from '../core/sync.svelte'

  // Скільки місця займає профіль на сервері синхронізації. Старий сервер цього не вміє: тоді блок не показується
  let usage = $state<ServerUsage | null>(null)
  onMount(async () => {
    usage = await fetchUsage().catch(() => null)
  })

  const size = (b: number) =>
    b < 1000 ? `${b} B` : b < 1_000_000 ? `${Math.round(b / 1000)} KB` : `${(b / 1_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`

  const total = $derived(usage ? usage.notes + usage.images + usage.audio + usage.attached + usage.encrypted + usage.shared : 0)
  const rows = $derived(
    usage
      ? [
          [tt('Нотатки й теки'), usage.notes],
          [tt('Картинки'), usage.images],
          [tt('Аудіозаписи'), usage.audio],
          [tt('Прикріплені файли'), usage.attached],
          [tt('Зашифровані файли'), usage.encrypted],
          [tt('Копії для посилань'), usage.shared],
        ].filter(([, b]) => Number(b) > 0)
      : [],
  )
  const part = $derived(usage?.limitBytes ? Math.min(1, total / usage.limitBytes) : 0)
</script>

{#if usage}
  <div class="grp">
    <span class="lb">{tt('Місце на сервері')}</span>
    <p class="sum">
      <b>{usage.limitBytes ? tt('Зайнято {a} з {b}', { a: size(total), b: size(usage.limitBytes) }) : tt('Зайнято {a}, без обмеження', { a: size(total) })}</b>
      <span>{usage.limitNotes ? tt('нотаток: {n} з {m}', { n: usage.count, m: usage.limitNotes }) : tt('нотаток: {n}', { n: usage.count })}</span>
    </p>
    {#if usage.limitBytes}
      <div class="meter" class:full={part >= 0.9} role="meter" aria-label={tt('Місце на сервері')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(part * 100)}>
        <i style="width:{Math.max(1, part * 100)}%"></i>
      </div>
    {/if}
    <ul>
      {#each rows as [name, b] (name)}<li><span>{name}</span><span>{size(Number(b))}</span></li>{/each}
    </ul>
  </div>
{/if}

<style>
  .grp {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .lb {
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .sum {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    font-size: 14px;
  }
  .sum span {
    color: var(--ink2);
  }
  .meter {
    height: 8px;
    border-radius: 4px;
    background: var(--fl2);
    overflow: hidden;
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--inv);
  }
  .meter.full i {
    background: var(--dg);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 13px;
  }
  li {
    display: flex;
    justify-content: space-between;
    padding: 3px 0;
    color: var(--ink2);
  }
</style>
