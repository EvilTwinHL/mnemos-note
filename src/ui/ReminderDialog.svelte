<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { dateTime } from '../core/format'
  import { ensureNotifyPermission, remindOf, setReminder } from '../core/reminders'
  import { app, notify } from '../core/store.svelte'
  import DateField from './DateField.svelte'
  import TimeField from './TimeField.svelte'

  // Нагадування про нотатку: швидкі варіанти або точна дата й час. Показується сповіщенням на пристрої, де відкрито застосунок.
  const note = $derived(app.notes.find((n) => n.id === app.remindFor))
  const current = $derived(note ? remindOf(note) : undefined)

  const pad = (n: number) => String(n).padStart(2, '0')
  const toLocal = (t: number) => {
    const d = new Date(t)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  const plus = (ms: number) => Date.now() + ms
  const at = (dayOffset: number, h: number) => {
    const d = new Date()
    d.setDate(d.getDate() + dayOffset)
    d.setHours(h, 0, 0, 0)
    return d.getTime()
  }

  const quick = $derived(
    [
      { label: tt('Через 1 годину'), t: plus(3_600_000) },
      { label: tt('Сьогодні о 18:00'), t: at(0, 18) },
      { label: tt('Завтра о 9:00'), t: at(1, 9) },
      { label: tt('Через тиждень'), t: at(7, 9) },
    ].filter((q) => q.t > Date.now() + 60_000),
  )

  let cDate = $state('')
  let cTime = $state('')
  $effect(() => {
    if (!cDate) {
      const l = toLocal(current && !current.fired ? current.at : Date.now() + 3_600_000)
      cDate = l.slice(0, 10)
      cTime = l.slice(11)
    }
  })
  const custom = $derived(cDate && cTime ? new Date(`${cDate}T${cTime}`).getTime() : NaN)

  const close = () => (app.remindFor = null)

  async function save(t: number) {
    if (!note) return
    if (t <= Date.now()) return notify(tt('Виберіть час у майбутньому'))
    const ok = await ensureNotifyPermission()
    setReminder(note.id, t)
    notify(ok ? tt('Нагадаю {dateTime}', { dateTime: dateTime(t) }) : tt('Нагадування збережено на {dateTime}. Системні сповіщення вимкнені, тож воно з\'явиться лише у застосунку', { dateTime: dateTime(t) }))
    close()
  }

  function clear() {
    if (note) setReminder(note.id, null)
    close()
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && app.remindFor && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Нагадування')}>
  <div class="hd">
    <h2>{tt('Нагадування')}</h2>
    <p>
      {#if current && !current.fired}{tt('Заплановано на {dateTime}.', { dateTime: dateTime(current.at) })}
      {:else if current?.fired}{tt('Останнє нагадування спрацювало {dateTime}.', { dateTime: dateTime(current.at) })}
      {:else}{tt('Нагадаємо про «{n}» сповіщенням.', { n: note?.title || tt('Без назви') })}{/if}
    </p>
  </div>
  <div class="sec col">
    <div class="quick">
      {#each quick as q (q.label)}
        <button class="ghost" onclick={() => save(q.t)}>{q.label}</button>
      {/each}
    </div>
    <label>
      <span>{tt('Свій час')}</span>
      <span class="dt"><DateField bind:value={cDate} label={tt('Дата нагадування')} /><TimeField bind:value={cTime} label={tt('Час нагадування')} /></span>
    </label>
    <button class="pr" onclick={() => save(custom)} disabled={Number.isNaN(custom)}>{tt('Зберегти')}</button>
  </div>
  <div class="ft">
    {#if current}<button class="ghost danger" onclick={clear}>{tt('Прибрати нагадування')}</button>{/if}
    <button class="ghost" onclick={close}>{tt('Закрити')}</button>
  </div>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
    display: flex;
    flex-direction: column;
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  .hd {
    padding: 22px 24px 8px;
  }
  h2 {
    font-size: 22px;
    line-height: 28px;
    font-weight: 700;
  }
  .hd p {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .sec {
    padding: 12px 24px;
    border-top: 1px solid var(--bd);
  }
  .sec.col {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
  }
  .ft {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 20px 18px;
  }
  .ghost,
  .pr {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost {
    border: 1px solid var(--cbd);
  }
  .ghost.danger {
    color: var(--dg);
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 17px;
  }
  :global(.desk) .ghost,
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
  .dt {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
</style>
