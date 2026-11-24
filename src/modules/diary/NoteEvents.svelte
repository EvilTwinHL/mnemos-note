<script lang="ts">
  import { tt, LOCALE } from '../../core/i18n'
  import { hueFor } from '../../core/hues'
  import { app } from '../../core/store.svelte'
  import type { Note } from '../../core/types'
  import { eventsForNote, eventsOn, parseIso, type Occ } from './events'
  import { colorOfEvent, groups } from './groups'
  import { viewEvent } from './ui.svelte'

  // Події над текстом нотатки: на сторінці дня це події цього дня (від ранку до вечора), в іншій нотатці це події, зроблені з неї
  // або пов'язані з нею. Дрібний шрифт; клік відкриває вікно події (там кнопка «Редагувати»).
  let { note }: { note: Note } = $props()
  const isPage = $derived(!!note.meta?.diary)
  const list = $derived.by((): Occ[] => {
    if (isPage) {
      const m = /^(\d{4}-\d{2}-\d{2})/.exec(note.title)
      return m ? eventsOn(parseIso(m[1])) : []
    }
    return eventsForNote(note.id)
  })
  const glist = $derived(groups())
  const shortDate = (iso: string) => new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }).format(parseIso(iso))
</script>

{#if list.length}
  <div class="ne" role="group" aria-label={tt('Події')}>
    <span class="hd">{tt('Події')}</span>
    {#each list as o (o.ev.id + o.iso)}
      {@const e = o.ev}
      <button class="nr" class:done={e.done} style="--c:{hueFor(colorOfEvent(e, glist), app.dark)}" onclick={() => viewEvent(o.noteId, e, o.sourceIso)}>
        <i class="bar"></i>
        {#if !isPage}<b class="dt">{shortDate(o.iso)}</b>{/if}
        <b class="tm">{e.start ?? tt('весь день')}</b>
        {#if e.emoji}<span class="em">{e.emoji}</span>{/if}
        <span class="tx">{e.title}</span>
        {#if e.place}<small>{e.place}</small>{/if}
        {#if e.repeat}<small>↻</small>{/if}
        {#if e.remind !== undefined}<small>🔔</small>{/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .ne {
    margin: 0 0 10px;
    padding: 4px;
    border-radius: 8px;
    background: var(--fl);
    border: 1px solid var(--bd);
    font-size: 12px;
    line-height: 16px;
  }
  .hd {
    display: block;
    padding: 2px 8px 2px;
    font-size: 10.5px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  .nr {
    position: relative;
    width: 100%;
    min-height: 24px;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 2px 8px 2px 12px;
    border-radius: 6px;
    text-align: left;
    min-width: 0;
  }
  .nr:hover {
    background: var(--hv);
  }
  .bar {
    position: absolute;
    left: 3px;
    top: 4px;
    bottom: 4px;
    width: 3px;
    border-radius: 2px;
    background: var(--c);
  }
  .tm,
  .dt {
    font-weight: 500;
    color: var(--ink2);
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .em {
    flex: none;
    font-family: 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;
  }
  .tx {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--ink2);
    font-size: 11px;
    flex: none;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nr.done .tx {
    text-decoration: line-through;
    opacity: 0.55;
  }
</style>
