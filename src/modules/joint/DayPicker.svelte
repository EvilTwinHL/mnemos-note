<script lang="ts">
  // Вибір дня або кількох днів дотиком по календарю: для «Перенести» й «Копіювати»
  import { untrack } from 'svelte'
  import Icon from '../../ui/Icon.svelte'
  import { addDays, isoOf, parseIso } from './events'
  import { locale } from './prefs.svelte'
  import { jt } from './words'

  let {
    value,
    from,
    multi = false,
    max = 60,
    onchange,
  }: {
    value: string[]
    /** День, звідки переносять чи копіюють: його вибрати не можна */
    from: string
    multi?: boolean
    max?: number
    onchange: (days: string[]) => void
  } = $props()

  const today = isoOf(new Date())
  let month = $state(untrack(() => parseIso(value[0] ?? from)))
  const title = $derived(month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))
  const weekdays = $derived(Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' })))
  const grid = $derived.by(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const start = addDays(first, -((first.getDay() + 6) % 7))
    const used = Math.ceil((((first.getDay() + 6) % 7) + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7) * 7
    return Array.from({ length: used }, (_, i) => {
      const d = addDays(start, i)
      return { key: isoOf(d), num: d.getDate(), other: d.getMonth() !== month.getMonth(), free: d.getDay() === 0 || d.getDay() === 6 }
    })
  })
  const turn = (n: number) => (month = new Date(month.getFullYear(), month.getMonth() + n, 1))

  /** Швидкий вибір поза календарем теж показує потрібний місяць */
  let shownFor = untrack(() => value[0])
  $effect(() => {
    const first = value[0]
    if (first && first !== shownFor) untrack(() => (month = parseIso(first)))
    shownFor = first
  })

  function tap(key: string) {
    if (!multi) return onchange([key])
    if (value.includes(key)) onchange(value.filter((d) => d !== key))
    else if (value.length < max) onchange([...value, key].sort())
  }
</script>

<div class="dp">
  <div class="nav">
    <button type="button" class="arrow" aria-label={jt('prevMonth')} onclick={() => turn(-1)}><Icon name="chev-l" size={18} /></button>
    <b aria-live="polite">{title}</b>
    <button type="button" class="arrow" aria-label={jt('nextMonth')} onclick={() => turn(1)}><Icon name="chev-r" size={18} /></button>
  </div>
  <div class="grid">
    {#each weekdays as w, i (i)}<span class="wd">{w}</span>{/each}
    {#each grid as c (c.key)}
      <button type="button" class="day" class:other={c.other} class:free={c.free} class:today={c.key === today} class:from={c.key === from} class:sel={value.includes(c.key)} disabled={c.key === from} aria-label={parseIso(c.key).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })} aria-pressed={value.includes(c.key)} onclick={() => tap(c.key)}>{c.num}</button>
    {/each}
  </div>
</div>

<style>
  .dp {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .nav {
    display: flex;
    align-items: center;
  }
  .nav b {
    flex: 1;
    text-align: center;
    font-size: 15px;
    font-weight: 600;
  }
  .nav b::first-letter {
    text-transform: uppercase;
  }
  .arrow {
    width: 40px;
    height: 36px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .arrow:hover {
    background: var(--hv);
    color: var(--ink);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 2px;
    justify-items: center;
  }
  .wd {
    font-size: 11px;
    color: var(--ink2);
    padding: 2px 0 4px;
  }
  .day {
    width: 40px;
    height: 40px;
    max-width: 100%;
    border-radius: 50%;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    transition:
      background-color var(--fast) var(--ease),
      color var(--fast) var(--ease),
      transform var(--slow) var(--spring);
  }
  .day:hover:not(:disabled) {
    background: var(--hv);
  }
  .day:active:not(:disabled) {
    transform: scale(0.9);
  }
  .free {
    color: var(--ink2);
  }
  .other {
    opacity: 0.4;
  }
  .today {
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }
  .from {
    opacity: 1;
    background: var(--fl2);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .day.sel,
  .day.sel:hover {
    background: var(--accent);
    color: var(--oninv);
    opacity: 1;
    font-weight: 600;
  }
</style>
