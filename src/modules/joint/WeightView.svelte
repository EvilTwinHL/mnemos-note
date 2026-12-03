<script lang="ts">
  // «Вага»: зважування кожної людини, графік зі згладженою лінією, ціль із прогнозом, історія.
  // Власник може один раз перенести історію з WTrack (його файл «Експорт JSON»).
  import { WEIGHT_MAX, WEIGHT_MIN, type Item, type Names, type Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import { isoOf } from './events'
  import { locale } from './prefs.svelte'
  import Sheet from './Sheet.svelte'
  import { bmiOf, goalDay, goalId, goalOf, parseNumber, rangeOf, ratePerWeek, readWTrack, trendOf, weighId, weighsOf, type Imported, type Range, type Weigh } from './weight'
  import { jt, type Word } from './words'
  import './joint.css'

  let {
    days,
    book,
    me,
    names,
    put,
    notify,
  }: {
    days: Record<string, Item[]>
    book: Item[]
    me: Who
    names: Names | null
    put: (day: string | null, item: Item, from?: string) => void
    notify: (m: string) => void
  } = $props()

  const today = isoOf(new Date())
  // svelte-ignore state_referenced_locally
  let who = $state<Who>(me)
  let range = $state<Range>(90)
  let all = $state(false)

  const PEOPLE: Who[] = ['o', 'g']
  const nameOf = (w: Who) => (w === 'o' ? names?.o : names?.g) || (w === me ? jt('weightMine') : jt('weightOther'))
  const RANGES: { v: Range; word: Word }[] = [
    { v: 7, word: 'rg7' },
    { v: 30, word: 'rg30' },
    { v: 90, word: 'rg90' },
    { v: 365, word: 'rg365' },
    { v: 0, word: 'rgAll' },
  ]

  const list = $derived(weighsOf(days, who))
  const last = $derived(list[list.length - 1])
  const goal = $derived(goalOf(book, who))
  const view = $derived(rangeOf(list, range, today))
  const rate = $derived(ratePerWeek(list))
  const trend = $derived(trendOf(list))
  const eta = $derived(goal?.goal && last ? goalDay(trend[trend.length - 1], goal.goal, rate, today) : null)
  const bmi = $derived(last ? (last.item.bmi ?? bmiOf(last.kg, goal?.height)) : null)

  const n = (v: number, digits = 1) => v.toLocaleString(locale(), { minimumFractionDigits: 0, maximumFractionDigits: digits })
  const signed = (v: number, digits = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${n(Math.abs(v), digits)}`
  const dayLabel = (d: string, year = false) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })

  // ---------- Графік ----------
  const W = 320
  const H = 170
  const chart = $derived.by(() => {
    const pts = view.inside
    if (pts.length < 2) return null
    const from = list.length - pts.length
    const line = trend.slice(from)
    const values = [...pts.map((p) => p.kg), ...line]
    // Лінію цілі показуємо, лише коли вона поруч: інакше вона сплющує графік
    const spread = Math.max(...values) - Math.min(...values)
    const near = goal?.goal !== undefined && goal.goal >= Math.min(...values) - spread - 3 && goal.goal <= Math.max(...values) + spread + 3
    if (near) values.push(goal!.goal!)
    const lo = Math.min(...values) - 0.5
    const hi = Math.max(...values) + 0.5
    const t = (d: string) => Date.parse(`${d}T00:00:00Z`)
    const x0 = t(pts[0].day)
    const span = t(pts[pts.length - 1].day) - x0 || 1
    const x = (d: string) => 34 + ((t(d) - x0) / span) * (W - 42)
    const y = (v: number) => 8 + ((hi - v) / (hi - lo)) * (H - 28)
    return {
      dots: pts.map((p) => ({ x: x(p.day), y: y(p.kg), day: p.day })),
      path: pts.map((p, i) => `${x(p.day).toFixed(1)},${y(line[i]).toFixed(1)}`).join(' '),
      ticks: [hi - 0.5, (hi + lo) / 2, lo + 0.5].map((v) => ({ v, y: y(v) })),
      goal: near ? y(goal!.goal!) : null,
      first: pts[0].day,
      last: pts[pts.length - 1].day,
    }
  })

  const history = $derived([...list].reverse())
  const delta = (w: Weigh) => {
    const i = list.indexOf(w)
    return i > 0 ? w.kg - list[i - 1].kg : null
  }

  // ---------- Запис ----------
  let sheet = $state<'weigh' | 'goal' | 'import' | null>(null)
  let from = $state<string | null>(null)
  let fDay = $state(today)
  let fKg = $state('')
  let fFat = $state('')
  let fFatKg = $state('')
  let fBmi = $state('')
  let fNote = $state('')
  const taken = $derived(sheet === 'weigh' && fDay !== from && list.some((w) => w.day === fDay))

  function openWeigh(w?: Weigh) {
    from = w?.day ?? null
    fDay = w?.day ?? today
    fKg = w ? String(w.kg) : ''
    fFat = w?.item.fat ? String(w.item.fat) : ''
    fFatKg = w?.item.fatKg ? String(w.item.fatKg) : ''
    fBmi = w?.item.bmi ? String(w.item.bmi) : ''
    fNote = w?.item.more ?? ''
    sheet = 'weigh'
  }

  function make(day: string, v: { kg: number; fat?: number; fatKg?: number; bmi?: number; note?: string; time?: string }): Item {
    const old = days[day]?.find((i) => i.id === weighId(who))
    const item: Item = { id: weighId(who), kind: 'weigh', text: String(v.kg), who, kg: v.kg, by: old?.by ?? me, created: old?.created ?? Date.now(), t: Date.now() }
    if (v.fat) item.fat = v.fat
    if (v.fatKg) item.fatKg = v.fatKg
    if (v.bmi) item.bmi = v.bmi
    if (v.note) item.more = v.note
    if (v.time) item.time = v.time
    return item
  }

  const drop = (day: string) => {
    const old = days[day]?.find((i) => i.id === weighId(who))
    if (old) put(day, { ...old, del: true, t: Date.now() })
  }

  function saveWeigh() {
    const kg = parseNumber(fKg, WEIGHT_MIN, WEIGHT_MAX)
    const opt = (t: string, min: number, max: number) => (t.trim() ? parseNumber(t, min, max) : undefined)
    const fat = opt(fFat, 1, 80)
    const fatKg = opt(fFatKg, 0.5, 200)
    const b = opt(fBmi, 8, 90)
    if (kg === null || fat === null || fatKg === null || b === null) return notify(jt('badNumber'))
    const day = fDay || today
    if (from && from !== day) drop(from)
    put(day, make(day, { kg, fat, fatKg, bmi: b, note: fNote.trim() }))
    sheet = null
  }

  function removeWeigh() {
    if (from) drop(from)
    sheet = null
  }

  // ---------- Ціль і зріст ----------
  let gGoal = $state('')
  let gHeight = $state('')
  function openGoal() {
    gGoal = goal?.goal ? String(goal.goal) : ''
    gHeight = goal?.height ? String(goal.height) : ''
    sheet = 'goal'
  }
  function writeGoal(target: number | undefined, height: number | undefined) {
    const item: Item = { id: goalId(who), kind: 'wgoal', text: 'goal', who, by: me, created: goal?.created ?? Date.now(), t: Date.now() }
    if (target) item.goal = target
    if (height) item.height = height
    put(null, item)
  }
  function saveGoal() {
    const target = gGoal.trim() ? parseNumber(gGoal, WEIGHT_MIN, WEIGHT_MAX) : undefined
    const height = gHeight.trim() ? parseNumber(gHeight, 100, 250) : undefined
    if (target === null || height === null) return notify(jt('badNumber'))
    writeGoal(target, height)
    sheet = null
  }

  // ---------- Перенесення з WTrack ----------
  let found = $state.raw<Imported | null>(null)
  async function pickFile(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!file) return
    found = file.size < 20_000_000 ? readWTrack(await file.text()) : null
    if (!found?.weighs.length) {
      found = null
      return notify(jt('importBad'))
    }
    sheet = 'import'
  }
  // Дні, де зважування вже є, не перезаписуються
  const fresh = $derived(found ? found.weighs.filter((w) => !list.some((x) => x.day === w.day)) : [])
  function runImport() {
    if (!found) return
    const count = fresh.length
    for (const w of fresh) put(w.day, make(w.day, w))
    const target = goal?.goal ?? found.goal
    const height = goal?.height ?? found.height
    if (target !== goal?.goal || height !== goal?.height) writeGoal(target, height)
    found = null
    sheet = null
    notify(`${jt('imported')}: ${count}`)
  }
</script>

<div class="jx wv">
  <div class="seg" role="group" aria-label={jt('weightWho')}>
    {#each PEOPLE as p (p)}<button class:on={who === p} onclick={() => ((who = p), (all = false))}>{nameOf(p)}</button>{/each}
  </div>

  <div class="cols">
    <div class="half">
      <div class="now">
        <small>{last ? dayLabel(last.day, true) : jt('noWeigh')}</small>
        <b>{last ? `${n(last.kg, 2)} ${jt('kg')}` : '—'}</b>
        {#if view.change !== null}<span class:up={view.change > 0} class:down={view.change < 0}>{view.change > 0 ? '▲' : view.change < 0 ? '▼' : ''} {signed(view.change)} {jt('kg')}</span>{/if}
      </div>

      <div class="seg small" role="group" aria-label={jt('period')}>
        {#each RANGES as r (r.v)}<button class:on={range === r.v} onclick={() => (range = r.v)}>{jt(r.word)}</button>{/each}
      </div>

      {#if chart}
        <svg viewBox="0 0 {W} {H}" role="img" aria-label={jt('weightTab')}>
          {#each chart.ticks as t (t.y)}
            <line class="grid" x1="34" x2={W - 8} y1={t.y} y2={t.y} />
            <text x="28" y={t.y} text-anchor="end" dy="0.35em">{n(t.v)}</text>
          {/each}
          {#if chart.goal !== null}<line class="goal" x1="34" x2={W - 8} y1={chart.goal} y2={chart.goal} />{/if}
          <polyline class="trend" points={chart.path} />
          {#each chart.dots as d (d.day)}<circle cx={d.x} cy={d.y} r="2.4" />{/each}
          <text x="34" y={H - 4}>{dayLabel(chart.first)}</text>
          <text x={W - 8} y={H - 4} text-anchor="end">{dayLabel(chart.last)}</text>
        </svg>
      {/if}

      <dl class="sum">
        {#if rate !== null}<div><dt>{jt('rate')}</dt><dd>{signed(rate, 2)} {jt('kg')}</dd></div>{/if}
        <div><dt>{jt('goalWeight')}</dt><dd>{goal?.goal ? `${n(goal.goal)} ${jt('kg')}` : '—'}</dd></div>
        {#if goal?.goal && last}
          <div><dt>{jt('toGoal')}</dt><dd>{n(Math.abs(last.kg - goal.goal))} {jt('kg')}</dd></div>
          <div><dt>{jt('goalWhen')}</dt><dd>{eta ? dayLabel(eta, true) : '—'}</dd></div>
        {/if}
        {#if bmi}<div><dt>{jt('bmi')}</dt><dd>{n(bmi)}</dd></div>{/if}
        {#if last?.item.fat}<div><dt>{jt('fatPct')}</dt><dd>{n(last.item.fat)}%{last.item.fatKg ? ` · ${n(last.item.fatKg)} ${jt('kg')}` : ''}</dd></div>{/if}
      </dl>
      <button class="btn" onclick={openGoal}><Icon name="pencil" size={16} />{jt('goalEdit')}</button>
    </div>

    <div class="half">
      <button class="pr" onclick={() => openWeigh()}><Icon name="plus" size={18} />{jt('addWeigh')}</button>
      <ul>
        {#each all ? history : history.slice(0, 14) as w (w.day)}
          {@const d = delta(w)}
          <li>
            <button class="row" onclick={() => openWeigh(w)}>
              <span class="when">{dayLabel(w.day, true)}{#if w.item.more}<small>{w.item.more}</small>{/if}</span>
              {#if d !== null && Math.abs(d) >= 0.005}<small class:up={d > 0} class:down={d < 0}>{d > 0 ? '▲' : '▼'} {signed(d, 2)}</small>{/if}
              <b>{n(w.kg, 2)}</b>
            </button>
          </li>
        {/each}
      </ul>
      {#if history.length > 14}<button class="lnk" onclick={() => (all = !all)}>{all ? jt('hideAll') : jt('showAll')} ({history.length})</button>{/if}
      {#if me === 'o'}
        <label class="lnk file">{jt('importWtrack')}<input type="file" accept=".json,application/json" onchange={pickFile} /></label>
      {/if}
    </div>
  </div>
</div>

{#if sheet === 'weigh'}
  <Sheet title={from ? jt('editWeigh') : jt('addWeigh')} close={() => (sheet = null)}>
    <div class="pair">
      <label class="f"><span>{jt('weightKg')}</span><input inputmode="decimal" bind:value={fKg} placeholder="0,0" /></label>
      <label class="f"><span>{jt('entryDay')}</span><input type="date" bind:value={fDay} max={today} /></label>
    </div>
    {#if taken}<p class="hint">{jt('weighTaken')}</p>{/if}
    <div class="pair">
      <label class="f"><span>{jt('fatPct')}</span><input inputmode="decimal" bind:value={fFat} /></label>
      <label class="f"><span>{jt('fatKg')}</span><input inputmode="decimal" bind:value={fFatKg} /></label>
    </div>
    <label class="f"><span>{jt('bmi')}</span><input inputmode="decimal" bind:value={fBmi} /></label>
    <label class="f"><span>{jt('weighNote')}</span><input bind:value={fNote} maxlength="200" /></label>
    {#snippet footer()}
      {#if from}<button class="btn" onclick={removeWeigh}>{jt('remove')}</button>{/if}
      <button class="pr" onclick={saveWeigh}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

{#if sheet === 'goal'}
  <Sheet title={`${jt('goalEdit')}: ${nameOf(who)}`} close={() => (sheet = null)}>
    <label class="f"><span>{jt('goalWeight')} ({jt('kg')})</span><input inputmode="decimal" bind:value={gGoal} /></label>
    <label class="f"><span>{jt('heightCm')}</span><input inputmode="numeric" bind:value={gHeight} /></label>
    {#snippet footer()}<button class="pr" onclick={saveGoal}>{jt('save')}</button>{/snippet}
  </Sheet>
{/if}

{#if sheet === 'import' && found}
  <Sheet title={jt('importWtrack')} close={() => (sheet = null)}>
    <p>{jt('importFound')}: {found.weighs.length}. {jt('importNew')}: {fresh.length}.</p>
    <p class="hint">{jt('importFor')}: <b>{nameOf(who)}</b></p>
    {#snippet footer()}<button class="pr" onclick={runImport}>{jt('importGo')}</button>{/snippet}
  </Sheet>
{/if}

<style>
  .wv,
  .cols {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .half {
    display: contents;
  }
  .seg {
    display: flex;
    gap: 6px;
  }
  .seg button {
    flex: 1;
    min-width: 0;
    min-height: 40px;
    padding: 0 8px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
  }
  .seg.small button {
    min-height: 34px;
    padding: 0 2px;
    font-size: 13px;
  }
  .seg button.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .now {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 14px;
    border-radius: 16px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  .now b {
    line-height: 1.25;
    font-size: 34px;
    font-variant-numeric: tabular-nums;
  }
  small {
    color: var(--ink2);
    font-size: 12px;
  }
  .up {
    color: var(--dg);
  }
  .down {
    color: #1f9d55;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  svg .grid {
    stroke: var(--bd);
    stroke-width: 0.6;
  }
  svg .goal {
    stroke: #1f9d55;
    stroke-width: 1;
    stroke-dasharray: 4 3;
  }
  svg .trend {
    fill: none;
    stroke: #4c8dd6;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  svg circle {
    fill: var(--ink2);
  }
  svg text {
    font-size: 9px;
    fill: var(--ink2);
  }
  .sum {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .sum div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }
  .sum dt {
    color: var(--ink2);
  }
  .sum dd {
    margin: 0;
    font-weight: 700;
    text-align: right;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 8px 12px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    text-align: left;
    font-variant-numeric: tabular-nums;
  }
  .when {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .when small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row small.up {
    color: var(--dg);
  }
  .row small.down {
    color: #1f9d55;
  }
  .lnk {
    align-self: flex-start;
    padding: 4px 0;
    font-size: 13px;
    color: var(--ink2);
    text-decoration: underline;
    cursor: pointer;
  }
  .file input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    align-items: end;
  }
  .f {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: var(--ink2);
    min-width: 0;
  }
  .hint {
    font-size: 13px;
    color: var(--ink2);
    margin: 0;
  }
  /* Широке вікно з мишкою: підсумки й графік ліворуч, зважування праворуч */
  @media (pointer: fine) {
    @container (min-width: 720px) {
      .wv > .seg {
        width: min(320px, 100%);
      }
      .seg button {
        min-height: 32px;
        font-size: 13px;
      }
      .cols {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 24px;
        align-items: start;
      }
      .half {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
      }
      .row {
        min-height: 40px;
        padding: 5px 10px;
      }
      .half > .btn,
      .half > .pr {
        align-self: flex-start;
      }
    }
  }
</style>
