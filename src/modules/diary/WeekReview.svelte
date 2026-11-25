<script lang="ts">
  import { tt, LOCALE } from '../../core/i18n'
  import { noteTitle } from '../../core/store.svelte'
  import { diaryEntries, isoDay } from './daily'
  import { dayMeta, parseIso } from './events'
  import { diaryOpts, MOODS } from './options.svelte'
  import { weekReview } from './review'

  let { from, open }: { from: Date; open: (noteId: string) => void } = $props()
  const data = $derived(weekReview(from))
  const days = $derived(Array.from({ length: 7 }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)))
  const metas = $derived(days.map((d) => dayMeta(diaryEntries().get(isoDay(d)))))
  const short = (iso: string) => new Intl.DateTimeFormat(LOCALE, { weekday: 'short' }).format(parseIso(iso))
  const showMood = $derived(diaryOpts.mood && metas.some((m) => m.mood))
</script>

<section class="rv" aria-label={tt('Огляд тижня')}>
  <h4>{tt('Огляд тижня')}</h4>
  {#if showMood || (diaryOpts.habits && diaryOpts.list.length)}
    <div class="trk">
      {#if showMood}
        <p>{tt('Настрій')}: {#each metas as m, i (i)}<span class="md" title={short(isoDay(days[i]))}>{m.mood ? MOODS[m.mood - 1] : '·'}</span>{/each}</p>
      {/if}
      {#if diaryOpts.habits}
        {#each diaryOpts.list as h (h.id)}
          <p>{h.name}: <b>{metas.filter((m) => m.habits?.includes(h.id)).length}</b> / 7</p>
        {/each}
      {/if}
    </div>
  {/if}
  <div class="cols">
    <div>
      <h5>{tt('Зроблено')} · {data.done.length}</h5>
      {#each data.done as x, i (i)}
        <button onclick={() => open(x.noteId)}><small>{short(x.iso)}</small><span class="done">{x.text}</span></button>
      {:else}<p class="none">{tt('Поки нічого')}</p>{/each}
    </div>
    <div>
      <h5>{tt('Не зроблено')} · {data.open.length}</h5>
      {#each data.open as x, i (i)}
        <button onclick={() => open(x.noteId)}><small>{short(x.iso)}</small><span>{x.text}</span></button>
      {:else}<p class="none">{tt('Усе виконано')}</p>{/each}
    </div>
    <div>
      <h5>{tt('Нові нотатки')} · {data.notes.length}</h5>
      {#each data.notes as n (n.id)}
        <button onclick={() => open(n.id)}><span>{noteTitle(n)}</span></button>
      {:else}<p class="none">{tt('Нових нотаток немає')}</p>{/each}
    </div>
  </div>
</section>

<style>
  .rv {
    flex: none;
    max-height: 42%;
    overflow-y: auto;
    margin-top: 10px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
  }
  :global(.phone) .rv {
    max-height: none;
    overflow: visible;
  }
  h4,
  h5 {
    margin: 0 0 6px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  .trk {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    margin-bottom: 10px;
    font-size: 13px;
  }
  .trk p {
    margin: 0;
  }
  .md {
    margin-left: 3px;
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 12px;
  }
  button {
    display: flex;
    gap: 6px;
    width: 100%;
    padding: 3px 0;
    text-align: left;
    font-size: 13px;
  }
  small {
    flex: none;
    width: 22px;
    color: var(--ink2);
  }
  .done {
    text-decoration: line-through;
    color: var(--ink2);
  }
  .none {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
</style>
