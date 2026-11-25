<script lang="ts">
  import { tt } from '../../core/i18n'
  import Icon from '../../ui/Icon.svelte'
  import { diaryEntries, isoDay, openDailyNote } from './daily'
  import { dayMeta, setMood, toggleHabit } from './events'
  import { diaryOpts, MOODS } from './options.svelte'

  // Блок «Мій день»: настрій і звички вибраного дня (лише те, що ввімкнено в налаштуваннях)
  let { day }: { day: Date } = $props()
  const meta = $derived(dayMeta(diaryEntries().get(isoDay(day))))
  const labels = [tt('Дуже погано'), tt('Погано'), tt('Так собі'), tt('Добре'), tt('Чудово')]
</script>

<div class="sc trk">
  <h4>{tt('Мій день')}</h4>
  {#if diaryOpts.mood}
    <div class="moods" role="group" aria-label={tt('Настрій')}>
      {#each MOODS as m, i (m)}
        <button class:on={meta.mood === i + 1} aria-pressed={meta.mood === i + 1} aria-label={labels[i]} title={labels[i]} onclick={() => setMood(openDailyNote(day), meta.mood === i + 1 ? undefined : i + 1)}>{m}</button>
      {/each}
    </div>
  {/if}
  {#if diaryOpts.habits}
    {#each diaryOpts.list as h (h.id)}
      {@const on = meta.habits?.includes(h.id) ?? false}
      <button class="hb" class:on aria-pressed={on} onclick={() => toggleHabit(openDailyNote(day), h.id)}>
        <span class="cb">{#if on}<Icon name="tick" size={11} />{/if}</span>{h.name}
      </button>
    {:else}
      <p class="hint">{tt('Додайте звички в налаштуваннях щоденника.')}</p>
    {/each}
  {/if}
</div>

<style>
  .trk {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 12px;
  }
  h4 {
    margin: 0 0 4px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  .moods {
    display: flex;
    gap: 6px;
  }
  .moods button {
    flex: 1;
    max-width: 48px;
    height: 36px;
    border-radius: 10px;
    font-size: 20px;
    border: 1px solid var(--bd);
    filter: grayscale(0.8);
    opacity: 0.7;
  }
  .moods button.on {
    filter: none;
    opacity: 1;
    background: var(--mk);
  }
  .hb {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 30px;
    font-size: 13px;
    text-align: left;
  }
  .cb {
    width: 16px;
    height: 16px;
    flex: none;
    border-radius: 5px;
    border: 1px solid var(--ink2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .hb.on .cb {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
</style>
