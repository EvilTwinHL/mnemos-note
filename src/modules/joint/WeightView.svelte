<script lang="ts">
  import { pill as thumb } from '../../ui/pill'
  // «Вага» (перенесено з WTrack): огляд, історія за періодами та графіки; окремо для кожної людини.
  // Власник може один раз перенести історію з WTrack (його файл «Експорт JSON»).
  import { WEIGHT_MAX, WEIGHT_MIN, type Item, type Names, type Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import type { MetricKey } from './ocr'
  import { isoOf } from './events'
  import { locale } from './prefs.svelte'
  import { celebrate } from './rainbow'
  import Sheet from './Sheet.svelte'
  import {
    BMI_BANDS, BMI_STOPS, bmiBand, csvOf, deadlineOf, goalDay, goalId, goalOf, heightOf, metricOf, parseNumber, periodsOf, rangeOf, ratePerWeek, readWTrack, statsOf, trendOf, weekdaysOf, weighId, weighsOf, weightForBmi,
    type Grouping, type Imported, type Metric, type Period, type Range, type Weigh,
  } from './weight'
  import WeightChart from './WeightChart.svelte'
  import { jt, type Word } from './words'
  import './joint.css'

  let {
    days,
    book,
    me,
    names,
    put,
    notify,
    download,
  }: {
    days: Record<string, Item[]>
    book: Item[]
    me: Who
    names: Names | null
    put: (day: string | null, item: Item, from?: string) => void
    notify: (m: string) => void
    download?: (blob: Blob, name: string) => void
  } = $props()

  const today = isoOf(new Date())
  // Вага починається з людини, з якою ділять планер (g), хто б не відкрив сторінку
  let who = $state<Who>('g')
  let view = $state<'over' | 'history' | 'charts'>('over')
  let range = $state<Range>(90)
  let grouping = $state<Grouping>('month')
  let opened = $state<string | null>(null)
  let metric = $state<Metric>('kg')

  const PEOPLE: Who[] = ['g', 'o']
  const nameOf = (w: Who) => (w === 'o' ? names?.o : names?.g) || (w === me ? jt('weightMine') : jt('weightOther'))
  const VIEWS: { v: 'over' | 'history' | 'charts'; word: Word }[] = [
    { v: 'over', word: 'overviewTab' },
    { v: 'history', word: 'historyTab' },
    { v: 'charts', word: 'chartsTab' },
  ]
  const RANGES: { v: Range; word: Word }[] = [
    { v: 7, word: 'rg7' },
    { v: 30, word: 'rg30' },
    { v: 90, word: 'rg90' },
    { v: 365, word: 'rg365' },
    { v: 0, word: 'rgAll' },
  ]
  const GROUPS: { v: Grouping; word: Word }[] = [
    { v: 'week', word: 'weekGroup' },
    { v: 'month', word: 'monthGroup' },
    { v: 'year', word: 'yearGroup' },
  ]
  const METRICS: { v: Metric; word: Word }[] = [
    { v: 'kg', word: 'weightWord' },
    { v: 'bmi', word: 'bmi' },
    { v: 'fat', word: 'fatPct' },
    { v: 'fatKg', word: 'fatKg' },
  ]
  const BAND_WORD: Record<string, Word> = { under: 'bmiUnder', normal: 'bmiNormal', over: 'bmiOver', obese: 'bmiObese' }
  const BAND_COLOR: Record<string, string> = { under: '#4c8dd6', normal: '#2fa866', over: '#d69a1f', obese: '#d9534f' }

  const list = $derived(weighsOf(days, who))
  const last = $derived(list[list.length - 1])
  const previous = $derived(list[list.length - 2])
  const goal = $derived(goalOf(book, who))
  const height = $derived(heightOf(list, goal))
  const span = $derived(rangeOf(list, range, today))
  const stats = $derived(statsOf(span.inside))
  const trend = $derived(trendOf(list))
  const rate = $derived(ratePerWeek(list))
  const eta = $derived(goal?.goal && last ? goalDay(trend[trend.length - 1], goal.goal, rate, today) : null)
  const due = $derived(goal?.goal && goal.on && last ? deadlineOf(last.kg, goal.goal, goal.on, today) : null)
  const bmi = $derived(last ? metricOf(last, 'bmi', height) : null)

  const n = (v: number, digits = 1) => v.toLocaleString(locale(), { minimumFractionDigits: 0, maximumFractionDigits: digits })
  const signed = (v: number, digits = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${n(Math.abs(v), digits)}`
  const dayLabel = (d: string, year = false) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })
  const weekday = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { weekday: 'short' })
  const unit = (m: Metric) => (m === 'kg' || m === 'fatKg' ? ` ${jt('kg')}` : m === 'fat' ? '%' : '')

  // ---------- Інші показники: останнє значення і зміна від попереднього ----------
  const others = $derived.by(() => {
    if (!last) return []
    return METRICS.filter((m) => m.v !== 'kg').flatMap((m) => {
      const now = metricOf(last, m.v, height)
      if (now === null) return []
      const before = [...list].slice(0, -1).reverse().find((w) => metricOf(w, m.v, height) !== null)
      return [{ ...m, now, before, delta: before ? now - metricOf(before, m.v, height)! : null }]
    })
  })

  // ---------- Графіки ----------
  const overPoints = $derived(span.line.map((w) => ({ day: w.day, v: w.kg })))
  const chartPoints = $derived(
    span.inside.flatMap((w) => {
      const v = metricOf(w, metric, height)
      return v === null ? [] : [{ day: w.day, v }]
    }),
  )
  const smooth = (points: { day: string; v: number }[]) => (points.length > 2 ? trendOf(points.map((p) => ({ day: p.day, kg: p.v, item: last!.item }))) : undefined)
  const healthy = $derived(metric === 'kg' && height ? { from: weightForBmi(18.5, height), to: weightForBmi(25, height) } : metric === 'bmi' ? { from: 18.5, to: 25 } : undefined)
  const byDay = $derived(weekdaysOf(chartPoints))
  const dayPeak = $derived(Math.max(0.01, ...byDay.map((v) => Math.abs(v ?? 0))))
  // Понеділок 2026-01-05: назви днів тижня мовою пристрою
  const weekdayNames = $derived(Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 5 + i).toLocaleDateString(locale(), { weekday: 'short' })))

  // ---------- Історія ----------
  const periods = $derived(periodsOf(list, grouping))
  const openKey = $derived(opened ?? periods[0]?.start ?? '')
  function periodName(p: Period): string {
    const d = new Date(`${p.start}T12:00:00`)
    if (grouping === 'year') return String(d.getFullYear())
    if (grouping === 'month') return d.toLocaleDateString(locale(), { month: 'long' })
    const end = new Date(d)
    end.setDate(end.getDate() + 6)
    return `${dayLabel(p.start)} – ${dayLabel(isoOf(end))}`
  }
  const deltaOf = (w: Weigh) => {
    const i = list.findIndex((x) => x.day === w.day)
    return i > 0 ? w.kg - list[i - 1].kg : null
  }
  const details = (w: Weigh) => {
    const b = metricOf(w, 'bmi', height)
    return [b ? `${jt('bmi')} ${n(b)}` : '', w.item.fat ? `${jt('fatPct').replace(', %', '')} ${n(w.item.fat)}%` : '', w.item.more ?? ''].filter(Boolean).join(' · ')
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
  let sure = $state<string | null>(null)
  const taken = $derived(sheet === 'weigh' && fDay !== from && list.some((w) => w.day === fDay))

  // ---------- Зі знімка екрана ваг ----------
  let progress = $state<number | null>(null)
  let shot = $state<{ url: string; message: Word; bad: boolean; suspect: MetricKey[]; time?: string } | null>(null)
  let reading = 0

  function dropShot() {
    reading++
    if (shot) URL.revokeObjectURL(shot.url)
    shot = null
    progress = null
  }
  async function readShot(file: Blob) {
    openWeigh()
    const mine = reading
    shot = { url: URL.createObjectURL(file), message: 'scanning', bad: false, suspect: [] }
    progress = 0
    try {
      const { scanScreenshot } = await import('./ocr')
      const result = await scanScreenshot(file, { heightCm: height, onProgress: (r) => mine === reading && (progress = r) })
      // Вікно вже закрили чи взяли інший знімок
      if (mine !== reading || !shot) return
      const v = result.values
      fKg = v.weight ? String(v.weight) : ''
      fFat = v.bodyFatPct ? String(v.bodyFatPct) : ''
      fFatKg = v.bodyFatKg ? String(v.bodyFatKg) : ''
      fBmi = v.bmi ? String(v.bmi) : ''
      let time: string | undefined
      if (result.measuredAt) {
        const at = new Date(result.measuredAt)
        fDay = isoOf(at)
        if (at.getHours() || at.getMinutes()) time = at.toTimeString().slice(0, 5)
      }
      const message: Word = !Object.keys(v).length ? 'scanFailed' : !v.weight ? 'scanPartial' : result.suspect.length ? 'scanCheck' : 'scanOk'
      shot = { ...shot, message, bad: message !== 'scanOk', suspect: result.suspect, time }
    } catch {
      if (mine === reading && shot) shot = { ...shot, message: 'scanFailed', bad: true }
    } finally {
      if (mine === reading) progress = null
    }
  }
  function pickShot(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (file) void readShot(file)
  }
  /** Знімок із буфера (Ctrl+V), коли відкрита «Вага» */
  function paste(e: ClipboardEvent) {
    if (sheet && sheet !== 'weigh') return
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
    if (!file) return
    e.preventDefault()
    void readShot(file)
  }
  const doubt = (k: MetricKey) => !!shot?.suspect.includes(k)
  function closeSheet() {
    dropShot()
    sheet = null
  }

  function openWeigh(w?: Weigh) {
    dropShot()
    from = w?.day ?? null
    fDay = w?.day ?? today
    fKg = w ? String(w.kg) : ''
    fFat = w?.item.fat ? String(w.item.fat) : ''
    fFatKg = w?.item.fatKg ? String(w.item.fatKg) : ''
    fBmi = w?.item.bmi ? String(w.item.bmi) : ''
    fNote = w?.item.more ?? ''
    sure = null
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
    const time = shot?.time ?? (from ? days[from]?.find((i) => i.id === weighId(who))?.time : undefined)
    if (from && from !== day) drop(from)
    if (!from) celebrate()
    put(day, make(day, { kg, fat, fatKg, bmi: b, note: fNote.trim(), time }))
    closeSheet()
  }

  /** Перший дотик питає, другий видаляє */
  function remove(day: string) {
    if (sure !== day) return (sure = day)
    drop(day)
    sure = null
    sheet = null
  }

  // ---------- Ціль і зріст ----------
  let gGoal = $state('')
  let gHeight = $state('')
  let gOn = $state('')
  function openGoal() {
    gGoal = goal?.goal ? String(goal.goal) : ''
    gHeight = goal?.height ? String(goal.height) : ''
    gOn = goal?.on ?? ''
    sheet = 'goal'
  }
  function writeGoal(target: number | undefined, cm: number | undefined, on: string | undefined) {
    const item: Item = { id: goalId(who), kind: 'wgoal', text: 'goal', who, by: me, created: goal?.created ?? Date.now(), t: Date.now() }
    if (target) item.goal = target
    if (cm) item.height = cm
    if (on) item.on = on
    put(null, item)
  }
  function saveGoal() {
    const target = gGoal.trim() ? parseNumber(gGoal, WEIGHT_MIN, WEIGHT_MAX) : undefined
    const cm = gHeight.trim() ? parseNumber(gHeight, 100, 250) : undefined
    if (target === null || cm === null) return notify(jt('badNumber'))
    writeGoal(target, cm, gOn || undefined)
    sheet = null
  }

  // ---------- Перенесення з WTrack і таблиця ----------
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
    const cm = goal?.height ?? found.height
    const on = goal?.on ?? found.goalDay
    if (target !== goal?.goal || cm !== goal?.height || on !== goal?.on) writeGoal(target, cm, on)
    found = null
    sheet = null
    notify(`${jt('imported')}: ${count}`)
    if (count) celebrate()
  }
  // Мітка на початку файлу, щоб Excel прочитав кирилицю
  const exportCsv = () => download?.(new Blob(['﻿', csvOf(list)], { type: 'text/csv;charset=utf-8' }), `weight-${who === 'o' ? 'owner' : 'partner'}-${today}.csv`)
</script>

{#snippet pill(v: number, suffix = '')}
  <span class="pill" class:up={v > 0.004} class:down={v < -0.004}>{v > 0.004 ? '▲' : v < -0.004 ? '▼' : ''} {signed(v)}{suffix}</span>
{/snippet}

{#snippet ranges()}
  <div use:thumb class="seg small" role="group" aria-label={jt('period')}>
    {#each RANGES as r (r.v)}<button class:on={range === r.v} onclick={() => (range = r.v)}>{jt(r.word)}</button>{/each}
  </div>
{/snippet}

<svelte:window onpaste={paste} />

<div class="jx wv">
  <div class="top">
    <div use:thumb class="seg" role="group" aria-label={jt('weightWho')}>
      {#each PEOPLE as p (p)}<button class:on={who === p} onclick={() => ((who = p), (opened = null))}>{nameOf(p)}</button>{/each}
    </div>
    <div class="adds">
      <button class="pr add" onclick={() => openWeigh()}><Icon name="plus" size={18} />{jt('addWeigh')}</button>
      <label class="btn shotbtn">📷 {jt('fromShot')}<input type="file" accept="image/*" onchange={pickShot} /></label>
    </div>
  </div>
  <div class="seg views" role="tablist">
    {#each VIEWS as v (v.v)}<button role="tab" aria-selected={view === v.v} class:on={view === v.v} onclick={() => (view = v.v)}>{jt(v.word)}</button>{/each}
  </div>

  {#if !last}
    <p class="hint">{jt('noWeigh')}</p>
  {:else if view === 'over'}
    <div class="hero">
      <section class="card">
        <h3>{jt('currentWeight')}</h3>
        <small>{dayLabel(last.day, true)}</small>
        <b class="big">{n(last.kg, 2)} <i>{jt('kg')}</i></b>
        {#if previous}<p class="since">{@render pill(last.kg - previous.kg, ` ${jt('kg')}`)} <span>{jt('sinceDay')} {dayLabel(previous.day)}</span></p>{/if}
        {#if bmi && height}
          {@const band = bmiBand(bmi)}
          {@const at = (v: number) => Math.max(0, Math.min(100, ((v - BMI_STOPS[0]) / (BMI_STOPS[4] - BMI_STOPS[0])) * 100))}
          <div class="bmi">
            <div class="bt"><span>{jt('bmi')} <b>{n(bmi)}</b></span><span style:color={BAND_COLOR[band]}>● {jt(BAND_WORD[band])}</span></div>
            <div class="track">
              {#each BMI_BANDS as b, i (b)}<span style:flex={BMI_STOPS[i + 1] - BMI_STOPS[i]} style:background={BAND_COLOR[b]} style:opacity={b === band ? 1 : 0.3}></span>{/each}
              <i style:left="{at(bmi)}%"></i>
            </div>
            <div class="marks">{#each BMI_STOPS.slice(1, -1) as s (s)}<span style:left="{at(s)}%">{n(weightForBmi(s, height))}</span>{/each}</div>
            <small>{jt('bmiLimits')}</small>
          </div>
        {/if}
      </section>

      <section class="card">
        <h3>{jt('goalWeight')}</h3>
        {#if goal?.goal}
          {@const left = goal.goal - last.kg}
          <b class="mid">{n(goal.goal)} <i>{jt('kg')}</i></b>
          <p class="status">{Math.abs(left) < 0.1 ? jt('goalReached') : `${jt(left < 0 ? 'toLose' : 'toGain')}: ${n(Math.abs(left), 2)} ${jt('kg')}`}</p>
          <dl>
            {#if goal.on && due}
              <div><dt>{jt('deadline')}</dt><dd>{dayLabel(goal.on, true)}</dd></div>
              <div><dt>{jt('daysLeft')}</dt><dd>{due.days}</dd></div>
              {#if due.perWeek !== null}<div><dt>{jt('needPerWeek')}</dt><dd>{n(due.perWeek, 2)} {jt('kg')}</dd></div>{/if}
            {/if}
            {#if rate !== null}<div><dt>{jt('rate')}</dt><dd>{signed(rate)} {jt('kg')}</dd></div>{/if}
            <div><dt>{jt('goalWhen')}</dt><dd>{eta ? dayLabel(eta, true) : '—'}</dd></div>
          </dl>
        {:else}
          <p class="hint">{jt('noGoal')}</p>
        {/if}
        <button class="btn" onclick={openGoal}><Icon name="pencil" size={16} />{jt('goalEdit')}</button>
      </section>
    </div>

    <section class="card">
      <h3>{jt('dynamics')}</h3>
      <small>{jt('colors')}</small>
      {@render ranges()}
      {#if stats}
        <div class="tiles four">
          <div class="tile" class:bad={(span.change ?? 0) > 0} class:good={(span.change ?? 0) < 0}>
            <small>{jt('changeWord')}</small>
            <b>{span.change !== null ? `${signed(span.change)} ${jt('kg')}` : '—'}</b>
            <small>{span.change !== null && span.reference ? `${n(span.reference.kg, 2)} → ${n(span.inside[span.inside.length - 1].kg, 2)}` : jt('onlyOne')}</small>
          </div>
          <div class="tile"><small>{jt('avgWeight')}</small><b>{n(stats.avg, 2)} {jt('kg')}</b><small>{jt('weighCount')}: {stats.count}</small></div>
          <div class="tile"><small>{jt('lowest')}</small><b>{n(stats.min.kg, 2)} {jt('kg')}</b><small>{dayLabel(stats.min.day)}</small></div>
          <div class="tile"><small>{jt('highest')}</small><b>{n(stats.max.kg, 2)} {jt('kg')}</b><small>{dayLabel(stats.max.day)}</small></div>
        </div>
        <WeightChart points={overPoints} trend={overPoints.length > 4 ? smooth(overPoints) : undefined} value={(v) => `${n(v, 2)} ${jt('kg')}`} axis={(v) => n(v)} date={dayLabel} />
      {:else}
        <p class="hint">{jt('emptyRange')}</p>
      {/if}
    </section>

    {#if others.length}
      <section class="card">
        <h3>{jt('otherMetrics')}</h3>
        <div class="tiles three">
          {#each others as m (m.v)}
            <div class="tile">
              <small>{jt(m.word)}</small>
              <b>{n(m.now)}{unit(m.v)}</b>
              {#if m.delta !== null && m.before}<small>{@render pill(m.delta)} {dayLabel(m.before.day)}</small>{/if}
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {:else if view === 'history'}
    <div use:thumb class="seg small narrow" role="group">
      {#each GROUPS as g (g.v)}<button class:on={grouping === g.v} onclick={() => ((grouping = g.v), (opened = null))}>{jt(g.word)}</button>{/each}
    </div>
    <small>{jt('changeHint')}</small>
    {#each periods as p, i (p.start)}
      {#if grouping !== 'year' && p.start.slice(0, 4) !== periods[i - 1]?.start.slice(0, 4)}<h2>{p.start.slice(0, 4)}</h2>{/if}
      {@const open = openKey === p.start}
      <div class="period" class:open>
        <button class="ph" aria-expanded={open} onclick={() => (opened = open ? '' : p.start)}>
          <span class="chev" aria-hidden="true">›</span>
          <span class="pn"><b>{periodName(p)}</b><small>{jt('weighCount')}: {p.entries.length}</small></span>
          <span class="avg"><b>{n(p.avg, 2)} {jt('kg')}</b><small>{jt('avgWeight')}</small></span>
          <span class="ch">{#if p.change !== null}{@render pill(p.change)}{:else}—{/if}</span>
        </button>
        {#if open}
          <ul>
            {#each p.entries as w (w.day)}
              {@const d = deltaOf(w)}
              <li>
                <span class="when"><b>{dayLabel(w.day)}</b><small>{weekday(w.day)}</small></span>
                <button class="what" onclick={() => openWeigh(w)}><b>{n(w.kg, 2)} {jt('kg')}</b><small>{details(w)}</small></button>
                {#if d !== null}{@render pill(d)}{/if}
                <button class="ic" aria-label={jt('edit')} onclick={() => openWeigh(w)}><Icon name="pencil" size={16} /></button>
                <button class="ic" class:sure={sure === w.day} aria-label={sure === w.day ? jt('sureDelete') : jt('remove')} title={sure === w.day ? jt('sureDelete') : jt('remove')} onclick={() => remove(w.day)}><Icon name="trash" size={16} /></button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/each}
    <div class="files">
      {#if download}<button class="lnk" onclick={exportCsv}>{jt('exportCsv')}</button>{/if}
    </div>
  {:else}
    {@render ranges()}
    <section class="card">
      <select bind:value={metric} aria-label={jt('metric')}>
        {#each METRICS as m (m.v)}<option value={m.v}>{jt(m.word)}</option>{/each}
      </select>
      {#if chartPoints.length > 1}
        <WeightChart points={chartPoints} trend={smooth(chartPoints)} goal={metric === 'kg' ? goal?.goal : undefined} band={healthy} height={280} value={(v) => `${n(v, 2)}${unit(metric)}`} axis={(v) => n(v)} date={dayLabel} />
        {#if metric === 'kg' && !height}<small>{jt('heightCm')}: {jt('goalEdit')}</small>{/if}
      {:else}
        <p class="hint">{jt('emptyRange')}</p>
      {/if}
    </section>
    {#if chartPoints.length > 1}
      <details class="card">
        <summary>{jt('byWeekdays')}</summary>
        <small>{jt('byWeekdaysHint')}</small>
        <ul class="week">
          {#each byDay as v, i (i)}
            <li>
              <span>{weekdayNames[i]}</span>
              <span class="bar">{#if v !== null}<i class:up={v > 0} style:width="{(Math.abs(v) / dayPeak) * 50}%" style:left={v > 0 ? '50%' : `${50 - (Math.abs(v) / dayPeak) * 50}%`}></i>{/if}</span>
              <b>{v === null ? '—' : signed(v)}</b>
            </li>
          {/each}
        </ul>
      </details>
      <details class="card">
        <summary>{jt('asTable')}</summary>
        <table>
          <tbody>
            {#each [...chartPoints].reverse().slice(0, 60) as p (p.day)}<tr><td>{dayLabel(p.day, true)}</td><td>{n(p.v, 2)}{unit(metric)}</td></tr>{/each}
          </tbody>
        </table>
      </details>
    {/if}
  {/if}

  {#if me === 'o' && (view === 'history' || !last)}
    <label class="lnk file">{jt('importWtrack')}<input type="file" accept=".json,application/json" onchange={pickFile} /></label>
  {/if}
</div>

{#if sheet === 'weigh'}
  <Sheet title={from ? jt('editWeigh') : jt('addWeigh')} close={closeSheet}>
    {#if shot}
      <div class="shot">
        <img src={shot.url} alt="" />
        <div>
          <p class:bad={shot.bad} aria-live="polite">{jt(shot.message)}</p>
          {#if progress !== null}<progress max="1" value={progress}></progress>{/if}
        </div>
      </div>
    {/if}
    <div class="wpair">
      <label class="wf" class:doubt={doubt('weight')}><span>{jt('weightKg')}</span><input inputmode="decimal" bind:value={fKg} placeholder="0,0" /></label>
      <label class="wf"><span>{jt('entryDay')}</span><input type="date" bind:value={fDay} max={today} /></label>
    </div>
    {#if taken}<p class="whint">{jt('weighTaken')}</p>{/if}
    <div class="wpair">
      <label class="wf" class:doubt={doubt('bodyFatPct')}><span>{jt('fatPct')}</span><input inputmode="decimal" bind:value={fFat} /></label>
      <label class="wf" class:doubt={doubt('bodyFatKg')}><span>{jt('fatKg')}</span><input inputmode="decimal" bind:value={fFatKg} /></label>
    </div>
    <label class="wf" class:doubt={doubt('bmi')}><span>{jt('bmi')}</span><input inputmode="decimal" bind:value={fBmi} /></label>
    <label class="wf"><span>{jt('weighNote')}</span><input bind:value={fNote} maxlength="200" /></label>
    {#snippet footer()}
      {#if from}<button class="btn" onclick={() => remove(from!)}>{sure === from ? jt('sureDelete') : jt('remove')}</button>{/if}
      <button class="pr" onclick={saveWeigh} disabled={progress !== null}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

{#if sheet === 'goal'}
  <Sheet title={`${jt('goalEdit')}: ${nameOf(who)}`} close={() => (sheet = null)}>
    <label class="wf"><span>{jt('goalWeight')} ({jt('kg')})</span><input inputmode="decimal" bind:value={gGoal} /></label>
    <label class="wf"><span>{jt('goalDate')}</span><input type="date" bind:value={gOn} /></label>
    <label class="wf"><span>{jt('heightCm')}</span><input inputmode="numeric" bind:value={gHeight} /></label>
    {#snippet footer()}<button class="pr" onclick={saveGoal}>{jt('save')}</button>{/snippet}
  </Sheet>
{/if}

{#if sheet === 'import' && found}
  <Sheet title={jt('importWtrack')} close={() => (sheet = null)}>
    <p>{jt('importFound')}: {found.weighs.length}. {jt('importNew')}: {fresh.length}.</p>
    <p class="whint">{jt('importFor')}: <b>{nameOf(who)}</b></p>
    {#snippet footer()}<button class="pr" onclick={runImport}>{jt('importGo')}</button>{/snippet}
  </Sheet>
{/if}

<style>
  .wv {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-variant-numeric: tabular-nums;
  }
  .top {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .adds {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .adds > * {
    flex: 1 1 200px;
  }
  .shotbtn {
    cursor: pointer;
    position: relative;
  }
  .shotbtn input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  .shot {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .shot img {
    width: 54px;
    height: 90px;
    object-fit: cover;
    object-position: top;
    border-radius: 8px;
    border: 1px solid var(--bd);
  }
  .shot > div {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
  }
  .shot p.bad {
    color: var(--dg);
  }
  .shot progress {
    width: 100%;
  }
  .wf.doubt input {
    border-color: var(--dg);
    border-width: 2px;
  }
  .add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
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
  .views {
    gap: 2px;
    border-bottom: 1px solid var(--bd);
  }
  .views button {
    border: 0;
    background: none;
    border-radius: 0;
    border-bottom: 2px solid transparent;
    color: var(--ink2);
    font-weight: 700;
  }
  .views button.on {
    background: none;
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    min-width: 0;
    padding: 14px;
    border-radius: 16px;
    border: 1px solid var(--bd);
    background: var(--fl);
  }
  details.card {
    display: block;
  }
  summary {
    cursor: pointer;
    font-weight: 700;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  h2 {
    margin: 4px 0 0;
    font-size: 18px;
  }
  small {
    color: var(--ink2);
    font-size: 12px;
  }
  p {
    margin: 0;
  }
  .big {
    font-size: 40px;
    line-height: 1.2;
  }
  .mid {
    font-size: 30px;
    line-height: 1.2;
  }
  i {
    font-style: normal;
  }
  .big i,
  .mid i {
    font-size: 15px;
    color: var(--ink2);
  }
  .since {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .pill {
    display: inline-block;
    white-space: nowrap;
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--fl2);
    font-size: 12px;
    font-weight: 700;
  }
  .pill.up,
  .tile.bad {
    background: rgba(217, 83, 79, 0.14);
  }
  .pill.up {
    color: var(--dg);
  }
  .pill.down,
  .tile.good {
    background: rgba(76, 190, 120, 0.18);
  }
  .pill.down {
    color: #1f9d55;
  }
  .bmi {
    border-top: 1px solid var(--bd);
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bt {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 13px;
  }
  .track {
    position: relative;
    display: flex;
    gap: 3px;
    height: 8px;
  }
  .track span {
    border-radius: 4px;
  }
  .track i {
    position: absolute;
    top: -3px;
    width: 14px;
    height: 14px;
    margin-left: -7px;
    border-radius: 7px;
    background: var(--ink);
    border: 2px solid var(--fl);
  }
  .marks {
    position: relative;
    height: 15px;
    font-size: 11px;
    color: var(--ink2);
  }
  .marks span {
    position: absolute;
    transform: translateX(-50%);
  }
  .status {
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--fl2);
    font-weight: 700;
    font-size: 14px;
  }
  dl {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }
  dt {
    color: var(--ink2);
  }
  dd {
    margin: 0;
    font-weight: 700;
    text-align: right;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .tiles.three {
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--bd);
  }
  .tile b {
    font-size: 18px;
  }
  .period {
    border: 1px solid var(--bd);
    border-radius: 14px;
    overflow: hidden;
    background: var(--fl);
  }
  .ph {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    text-align: left;
  }
  .chev {
    flex: none;
    width: 10px;
    color: var(--ink2);
    transition: transform 0.15s;
  }
  .open .chev {
    transform: rotate(90deg);
  }
  .pn,
  .avg,
  .when,
  .what {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .pn {
    flex: 1;
  }
  .pn b::first-letter {
    text-transform: uppercase;
  }
  .avg {
    align-items: flex-end;
  }
  .ch {
    flex: none;
    min-width: 72px;
    text-align: right;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .period li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px 6px 12px;
    border-top: 1px solid var(--bd);
    background: var(--fl2);
  }
  .when {
    width: 58px;
    flex: none;
    font-size: 13px;
  }
  .what {
    flex: 1;
    text-align: left;
    align-items: flex-start;
  }
  .what small {
    overflow-wrap: anywhere;
  }
  .ic {
    flex: none;
    width: 32px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    color: var(--ink2);
  }
  .ic.sure {
    background: var(--dg);
    color: #fff;
  }
  .card select {
    align-self: flex-start;
    width: min(260px, 100%);
    min-height: 40px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    color: var(--ink);
    font: inherit;
  }
  .week li {
    display: grid;
    grid-template-columns: 34px 1fr 52px;
    align-items: center;
    gap: 8px;
    padding: 3px 0;
    font-size: 13px;
  }
  .week b {
    text-align: right;
  }
  .bar {
    position: relative;
    height: 12px;
    background: linear-gradient(var(--bd), var(--bd)) center / 1px 100% no-repeat;
  }
  .bar i {
    position: absolute;
    top: 1px;
    height: 10px;
    border-radius: 3px;
    background: #2fa866;
  }
  .bar i.up {
    background: var(--dg);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 14px;
  }
  td {
    padding: 5px 0;
    border-bottom: 1px solid var(--bd);
  }
  td + td {
    text-align: right;
    font-weight: 700;
  }
  .files {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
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
  .wpair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    align-items: end;
  }
  .wf {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: var(--ink2);
    min-width: 0;
  }
  .whint {
    font-size: 13px;
    color: var(--ink2);
    margin: 0;
  }
  @container (min-width: 720px) {
    .hero {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1.2fr);
    }
    .tiles.four {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .top {
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
    }
    .top .seg {
      width: 320px;
    }
    .adds > * {
      flex: none;
    }
    .card .seg.small,
    .narrow,
    .wv > .seg.small,
    .views {
      width: min(480px, 100%);
    }
  }
  /* Мишка й широке вікно: щільніше */
  @media (pointer: fine) {
    @container (min-width: 720px) {
      .seg button {
        min-height: 32px;
        font-size: 13px;
      }
    }
  }
</style>
