<script lang="ts">
  import { onMount } from 'svelte'
  import { LOCALE, tt } from '../core/i18n'
  import { fetchUsage, type ServerUsage } from '../core/sync.svelte'

  // Скільки місця займає профіль на сервері та які ліміти. Старий сервер цього не вміє: тоді блок не показується
  let usage = $state<ServerUsage | null>(null)
  onMount(async () => {
    const res = await fetchUsage().catch(() => null)
    usage = res?.used ? res : null
  })

  const size = (b: number) =>
    b < 1000 ? `${b} B` : b < 1_000_000 ? `${Math.round(b / 1000)} KB` : `${(b / 1_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`
  const of = (used: number, limit: number) => (limit ? tt('{a} з {b}', { a: size(used), b: size(limit) }) : tt('{a}, без обмеження', { a: size(used) }))

  const total = $derived(usage ? usage.used.notes + usage.used.images + usage.used.audio + usage.used.files + usage.used.encrypted : 0)
  /** Загальний ліміт: заданий сервером або сума лімітів за видами, коли обмежені всі */
  const totalLimit = $derived.by(() => {
    const l = usage?.limits
    if (!usage || !l) return 0
    return usage.limitBytes || (l.notes && l.images && l.files && l.audio ? l.notes + l.images + l.files + l.audio : 0)
  })
  const rows = $derived.by(() => {
    if (!usage) return []
    const { used, limits } = usage
    const list = [
      { name: tt('Нотатки й теки'), used: used.notes, limit: limits.notes },
      { name: tt('Картинки'), used: used.images, limit: limits.images },
      { name: tt('Прикріплені файли'), used: used.files, limit: limits.files },
      { name: tt('Аудіозаписи'), used: used.audio, limit: limits.audio },
    ]
    if (used.encrypted) list.push({ name: tt('Зашифровані файли'), used: used.encrypted, limit: 0 })
    return list
  })
</script>

{#snippet bar(name: string, used: number, limit: number)}
  <div class="row">
    <span>{name}</span>
    <span class="v">{of(used, limit)}</span>
  </div>
  {#if limit}
    {@const part = Math.min(1, used / limit)}
    <div class="meter" class:full={part >= 0.9} role="meter" aria-label={name} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(part * 100)}>
      <i style="width:{used ? Math.max(1, part * 100) : 0}%"></i>
    </div>
  {/if}
{/snippet}

{#if usage}
  <div class="grp">
    <span class="lb">{tt('Місце на сервері')}</span>
    <div class="total">{@render bar(tt('Усього'), total, totalLimit)}</div>
    {#each rows as r (r.name)}{@render bar(r.name, r.used, r.limit)}{/each}
    <div class="row">
      <span>{tt('Кількість нотаток')}</span>
      <span class="v">{usage.limits.count ? tt('{n} з {m}', { n: usage.used.count, m: usage.limits.count }) : usage.used.count}</span>
    </div>
    {#if usage.database}
      <span class="lb db">{tt('Уся база сервера')}</span>
      {@render bar(tt('Зайнято'), usage.database.size, usage.database.limit)}
      <p class="hint">{tt('Це всі профілі разом, з історією версій і службовими даними. Бачить лише адміністратор.')}</p>
    {/if}
  </div>
{/if}

<style>
  .grp {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .lb {
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .db {
    margin-top: 10px;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 13px;
  }
  .v {
    color: var(--ink2);
    text-align: right;
  }
  .total {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 600;
  }
  .meter {
    height: 6px;
    border-radius: 3px;
    background: var(--fl2);
    overflow: hidden;
    flex: none;
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--inv);
  }
  .meter.full i {
    background: var(--dg);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
</style>
