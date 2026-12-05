<script lang="ts">
  // Подія, як у щоденнику: перегляд, а звідти редагування. Тип, день, час, нагадування, повтор, місце, опис.
  import { untrack } from 'svelte'
  import { slide } from 'svelte/transition'
  import Icon from '../../ui/Icon.svelte'
  import { MORE_MAX, TEXT_MAX, type Item } from '../../core/joint'
  import { HUES } from '../../core/hues'
  import { applyPreset, presetOf, type Repeat, type RepeatPreset } from '../diary/repeat'
  import EmojiPick from './EmojiPick.svelte'
  import { zoneLabel, type Zone } from './cities.svelte'
  import { deviceZone, occurrenceOn, parseIso, type Occurrence } from './events'
  import { locale, prefs } from './prefs.svelte'
  import Sheet from './Sheet.svelte'
  import TimeSelect from './TimeSelect.svelte'
  import { jt, type Word } from './words'

  let {
    item,
    day,
    isNew,
    at,
    zones,
    save,
    remove,
    close,
  }: {
    item: Item
    /** День, у якому подію записано */
    day: string
    isNew: boolean
    /** Повтор, на який натиснули: його день і час очима того, хто дивиться */
    at?: Occurrence
    /** Пояси, за якими можна вказати час */
    zones: Zone[]
    save: (item: Item, day: string) => void
    remove: () => void
    close: () => void
  } = $props()

  let ev = $state<Item>(untrack(() => ({ ...item, weekdays: item.weekdays ? [...item.weekdays] : undefined })))
  let date = $state(untrack(() => day))
  let editing = $state(untrack(() => isNew))
  let allDay = $state(untrack(() => !isNew && !item.time))
  let mode = $state<RepeatPreset>(untrack(() => presetOf(item)))
  let endMode = $state<'never' | 'until' | 'count'>(untrack(() => (item.until ? 'until' : item.count ? 'count' : 'never')))
  let sure = $state(false)
  /** Рідко потрібні поля сховані, доки в них порожньо */
  let extra = $state(untrack(() => !!(item.alt || item.place || item.more || item.color)))
  /** Пояс, у якому вказано час */
  const tz = $derived(ev.tz ?? deviceZone())
  const choices = $derived(zones.some((z) => z.tz === tz) ? zones : [...zones, { tz, label: zoneLabel(tz, zones) }])
  /** Те, що бачить цей пристрій, і те саме за поясом події */
  const seen = $derived(occurrenceOn($state.snapshot(ev), day, at?.own ?? date))
  const foreign = $derived(!!ev.time && !!ev.tz && ev.tz !== deviceZone() && seen.time !== ev.time)

  const TYPES: { key: Item['etype']; word: Word; color: string }[] = [
    { key: undefined, word: 'kEvent', color: '#5E8FD6' },
    { key: 'reminder', word: 'kReminder', color: '#E0792E' },
    { key: 'task', word: 'kTask', color: '#3E9B6B' },
    { key: 'birthday', word: 'kBirthday', color: '#DE6FA6' },
  ]
  const REMIND: [number | undefined, Word][] = [[undefined, 'rNone'], [0, 'rStart'], [5, 'r5'], [15, 'r15'], [30, 'r30'], [60, 'r60'], [120, 'r120'], [1440, 'r1440']]
  const PRESETS: [RepeatPreset, Word][] = [['none', 'pNone'], ['daily', 'pDaily'], ['weekdays', 'pWeekdays'], ['weekly', 'pWeekly'], ['biweekly', 'pBiweekly'], ['monthly', 'pMonthly'], ['yearly', 'pYearly'], ['custom', 'pCustom']]
  const UNITS: [Repeat, Word][] = [['daily', 'days'], ['weekly', 'weeks'], ['monthly', 'months'], ['yearly', 'years']]
  const weekdays = $derived(Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' })))

  const typeColor = (t: Item['etype']) => TYPES.find((x) => x.key === t)!.color
  const color = $derived(ev.color ?? typeColor(ev.etype))

  function setType(t: Item['etype']) {
    ev.etype = t
    if (t === 'birthday') {
      allDay = true
      ev.emoji ??= '🎂'
      if (mode === 'none') setMode('yearly')
    }
  }
  function setMode(p: RepeatPreset) {
    mode = p
    applyPreset(ev, p)
    if (p === 'none') endMode = 'never'
  }
  function toggleDay(d: number) {
    const set = new Set(ev.weekdays ?? [])
    if (set.has(d)) set.delete(d)
    else set.add(d)
    ev.weekdays = set.size ? [...set].sort() : undefined
  }
  function setEnd(m: typeof endMode) {
    endMode = m
    if (m !== 'until') ev.until = undefined
    if (m !== 'count') ev.count = undefined
    else ev.count ??= 10
  }

  function submit() {
    if (!ev.text.trim() || !date) return
    const out: Item = { ...$state.snapshot(ev), text: ev.text.trim() }
    if (allDay) out.time = out.end = out.tz = undefined
    else {
      out.time ??= '09:00'
      out.tz = tz
      if (out.end && out.end <= out.time) out.end = undefined
    }
    save(out, date)
  }

  const dateLong = $derived(parseIso(seen.iso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
  const repeatLine = $derived.by(() => {
    if (!ev.repeat) return ''
    const p = presetOf(ev)
    let s = jt(PRESETS.find((x) => x[0] === p)![1])
    if (p === 'custom') s = `${jt('every')} ${ev.every ?? 1} ${jt(UNITS.find((u) => u[0] === ev.repeat)![1])}`
    if (ev.weekdays?.length && p !== 'weekdays') s += `: ${ev.weekdays.map((d) => weekdays[d]).join(', ')}`
    if (ev.until) s += ` · ${jt('untilDate')} ${parseIso(ev.until).toLocaleDateString(locale())}`
    else if (ev.count) s += ` · ${ev.count} × `
    return s
  })

  /** День повтору, на який натиснули (за поясом події) */
  const ownDay = $derived(at?.own ?? day)
  const skipped = $derived(!!ev.skip?.includes(ownDay))
  /** Скасувати лише цей день: інші повтори лишаються */
  function toggleSkip() {
    const set = new Set(ev.skip ?? [])
    if (set.has(ownDay)) set.delete(ownDay)
    else set.add(ownDay)
    ev.skip = set.size ? [...set].sort() : undefined
    save($state.snapshot(ev), date)
  }

  function toggleDone() {
    ev.done = !ev.done
    save($state.snapshot(ev), date)
  }
</script>

<Sheet title={jt(TYPES.find((t) => t.key === ev.etype)!.word)} {close}>
  {#if !editing}
    <div class="view">
      <i class="stripe" style:background={color}></i>
      <div>
        <b class:struck={ev.done || skipped}>{ev.emoji ?? ''} {ev.text}</b>
        {#if skipped}<span class="hint">{jt('cancelledToday')}</span>{/if}
        {#if ev.alt}<span class="alt">{ev.alt}</span>{/if}
        <span>{dateLong}</span>
        <span>{seen.time ? (seen.end ? `${seen.time}–${seen.end}` : seen.time) : jt('allDay')}</span>
        {#if foreign}<span class="hint">{zoneLabel(ev.tz!, zones)}: {ev.end ? `${ev.time}–${ev.end}` : ev.time}</span>{/if}
        {#if ev.remind !== undefined}<span>🔔 {jt(REMIND.find((r) => r[0] === ev.remind)?.[1] ?? 'remind')}</span>{/if}
        {#if repeatLine}<span>↻ {repeatLine}</span>{/if}
        {#if ev.place}<span>📍 {ev.place}</span>{/if}
        {#if ev.more}<p>{ev.more}</p>{/if}
      </div>
    </div>
    {#if ev.etype === 'task'}
      <label class="ck"><input type="checkbox" checked={!!ev.done} onchange={toggleDone} />{jt('done')}</label>
    {/if}
  {:else}
    <div class="chips" role="radiogroup" aria-label={jt('type')}>
      {#each TYPES as t (t.word)}<button type="button" class="btn" class:on={ev.etype === t.key} role="radio" aria-checked={ev.etype === t.key} onclick={() => setType(t.key)}>{jt(t.word)}</button>{/each}
    </div>
    <div class="line head">
      <EmojiPick value={ev.emoji ?? ''} onchange={(v) => (ev.emoji = v || undefined)} />
      <input class="grow" bind:value={ev.text} maxlength={TEXT_MAX} placeholder={jt('title')} aria-label={jt('title')} />
    </div>
    <div class="line">
      <label class="lbl grow">{jt('day')}<input type="date" bind:value={date} /></label>
      <label class="ck"><input type="checkbox" bind:checked={allDay} />{jt('allDay')}</label>
    </div>
    {#if !allDay}
      <div class="two">
        <div class="lbl">{jt('start')}<TimeSelect label={jt('start')} value={ev.time ?? '09:00'} onchange={(v) => (ev.time = v || undefined)} /></div>
        <div class="lbl">{jt('end')}<TimeSelect label={jt('end')} value={ev.end ?? ''} onchange={(v) => (ev.end = v || undefined)} /></div>
      </div>
      {#if choices.length > 1}
        <div class="lbl">{jt('zone')}
          <div class="chips" role="radiogroup" aria-label={jt('zone')}>
            {#each choices as z (z.tz)}<button type="button" class="btn" class:on={tz === z.tz} role="radio" aria-checked={tz === z.tz} onclick={() => (ev.tz = z.tz)}>{z.label}</button>{/each}
          </div>
          {#if foreign}<span class="hint">{jt('me')}: {seen.time}</span>{/if}
        </div>
      {/if}
    {/if}
    <div class="two">
      <label class="lbl">{jt('remind')}
        <select value={String(ev.remind ?? '')} onchange={(e) => (ev.remind = e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value))}>
          {#each REMIND as [v, w] (w)}<option value={String(v ?? '')}>{jt(w)}</option>{/each}
        </select>
      </label>
      <label class="lbl">{jt('repeat')}
        <select value={mode} onchange={(e) => setMode(e.currentTarget.value as RepeatPreset)}>
          {#each PRESETS as [v, w] (v)}<option value={v}>{jt(w)}</option>{/each}
        </select>
      </label>
    </div>
    {#if prefs.guest && ev.remind !== undefined}<p class="hint">{jt('remindNote')}</p>{/if}
    {#if mode === 'custom'}
      <div class="two">
        <label class="lbl">{jt('every')}<input type="number" min="1" max="99" value={ev.every ?? 1} oninput={(e) => (ev.every = e.currentTarget.valueAsNumber > 1 ? Math.min(99, Math.floor(e.currentTarget.valueAsNumber)) : undefined)} /></label>
        <label class="lbl">&nbsp;
          <select value={ev.repeat ?? 'weekly'} onchange={(e) => ((ev.repeat = e.currentTarget.value as Repeat), ev.repeat !== 'weekly' && (ev.weekdays = undefined))}>
            {#each UNITS as [v, w] (v)}<option value={v}>{jt(w)}</option>{/each}
          </select>
        </label>
      </div>
      {#if (ev.repeat ?? 'weekly') === 'weekly'}
        <div class="lbl">{jt('onDays')}
          <div class="chips">
            {#each weekdays as d, i (i)}<button type="button" class="btn" class:on={ev.weekdays?.includes(i)} onclick={() => toggleDay(i)}>{d}</button>{/each}
          </div>
        </div>
      {/if}
    {/if}
    {#if mode !== 'none'}
      <div class="two">
        <label class="lbl">{jt('ends')}
          <select value={endMode} onchange={(e) => setEnd(e.currentTarget.value as typeof endMode)}>
            <option value="never">{jt('never')}</option>
            <option value="until">{jt('untilDate')}</option>
            <option value="count">{jt('afterCount')}</option>
          </select>
        </label>
        {#if endMode === 'until'}
          <label class="lbl">{jt('untilDate')}<input type="date" value={ev.until ?? ''} oninput={(e) => (ev.until = e.currentTarget.value || undefined)} /></label>
        {:else if endMode === 'count'}
          <label class="lbl">{jt('times')}<input type="number" min="2" max="999" value={ev.count ?? 10} oninput={(e) => (ev.count = Math.max(2, Math.floor(e.currentTarget.valueAsNumber) || 2))} /></label>
        {/if}
      </div>
    {/if}
    <button type="button" class="more-b" class:open={extra} aria-expanded={extra} onclick={() => (extra = !extra)}><Icon name="chev-r" size={16} />{jt('extras')}</button>
    {#if extra}
      <div class="extras" transition:slide={{ duration: 220 }}>
        <input class="alt" value={ev.alt ?? ''} oninput={(e) => (ev.alt = e.currentTarget.value || undefined)} maxlength={TEXT_MAX} placeholder={jt('second')} aria-label={jt('second')} />
        <label class="lbl">{jt('place')}<input value={ev.place ?? ''} maxlength="200" oninput={(e) => (ev.place = e.currentTarget.value || undefined)} /></label>
        <label class="lbl">{jt('desc')}<textarea rows="3" maxlength={MORE_MAX} value={ev.more ?? ''} oninput={(e) => (ev.more = e.currentTarget.value || undefined)}></textarea></label>
        <div class="lbl">{jt('color')}
          <div class="chips">
            {#each HUES as h (h.light)}<button type="button" class="sw" class:on={color.toLowerCase() === h.light.toLowerCase()} style:background={h.light} aria-label={h.name} onclick={() => (ev.color = h.light)}></button>{/each}
          </div>
        </div>
      </div>
    {/if}
  {/if}

  {#snippet footer()}
    {#if !isNew}
      <button class="btn danger left" onclick={() => (sure ? remove() : (sure = true))}>{sure ? jt('delSure') : jt('del')}</button>
    {/if}
    {#if editing}
      <button class="btn" onclick={close}>{jt('cancel')}</button>
      <button class="pr" disabled={!ev.text.trim() || !date} onclick={submit}>{isNew ? jt('add') : jt('save')}</button>
    {:else}
      <button class="btn" onclick={toggleSkip}>{skipped ? jt('restoreToday') : jt('cancelToday')}</button>
      <button class="btn" onclick={close}>{jt('close')}</button>
      <button class="pr" onclick={() => (editing = true)}>{jt('edit')}</button>
    {/if}
  {/snippet}
</Sheet>

<style>
  .head {
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .more-b {
    display: flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    padding: 4px 0;
    color: var(--accent);
    font-weight: 600;
    font-size: 14px;
  }
  .more-b :global(.i) {
    transition: transform var(--slow) var(--spring);
  }
  .more-b.open :global(.i) {
    transform: rotate(90deg);
  }
  .extras {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    align-items: end;
  }
  .view {
    display: flex;
    gap: 12px;
  }
  .view > div {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .view b {
    font-size: 18px;
  }
  .view p {
    margin: 4px 0 0;
    padding-left: 10px;
    border-left: 3px solid var(--cbd);
    white-space: pre-wrap;
  }
  .struck {
    text-decoration: line-through;
  }
  .stripe {
    width: 5px;
    border-radius: 3px;
    flex: none;
  }
  .ck {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    flex: none;
    font-size: 15px;
  }
  .ck input {
    width: 22px;
    height: 22px;
    accent-color: var(--inv);
  }
  .sw {
    width: 30px;
    height: 30px;
    border-radius: 15px;
    border: 3px solid transparent;
  }
  .sw.on {
    border-color: var(--ink);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
  .left {
    margin-right: auto;
  }
</style>
