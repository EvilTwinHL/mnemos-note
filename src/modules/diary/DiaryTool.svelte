<script lang="ts">
  import { pill } from '../../ui/pill'
  import { tt, LOCALE } from '../../core/i18n'
  import { untrack } from 'svelte'
  import { hueFor } from '../../core/hues'
  import { app, menuAt, noteTitle, notify, openNote, peekNote, updateNote } from '../../core/store.svelte'
  import { confirmBox } from '../../core/ask.svelte'
  import { safely } from '../../core/menus'
  import { exportText } from '../../core/transfer'
  import EditorBody from '../../ui/EditorBody.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { diaryEntries, isoDay, openDailyNote } from './daily'
  import { addEvent, attachNote, dayMeta, detachNote, eventsInRange, eventsOn, monthBook, moveEvent, parseIso, parseQuick, pastYears, toggleDone, upcoming, type DiaryEvent, type Occ } from './events'
  import { colorOfEvent, groups, seedGroups } from './groups'
  import { external, refreshAll } from './external.svelte'
  import { diaryUi, setDiaryView, viewEvent, type DiaryView } from './ui.svelte'
  import DayTracker from './DayTracker.svelte'
  import WeekReview from './WeekReview.svelte'
  import { diaryOpts } from './options.svelte'
  import { addDays, diffDays } from './repeat'
  import { offerSetup } from './setup'
  import { sync } from '../../core/sync.svelte'
  import { ensureHeader } from './header'
  import { weatherState } from './weather.svelte'

  // Щоденник: сторінка на кожен день і календар подій. Три вигляди: День (вузька панель, запис дня поруч),
  // Тиждень і Місяць (на всю ширину, подієві позначки кольорами). Нотатки дня, події й прикріплені нотатки
  // лежать у самій нотатці дня, нічого зайвого щоденник не збирає з інших нотаток.
  let { close }: { close: () => void } = $props()

  const today = new Date()
  const atMidnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  let day = $state(atMidnight(today))
  const view = $derived(diaryUi.view)
  const setView = (v: DiaryView) => setDiaryView(v)

  const addD = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  const monday = (d: Date) => addD(d, -((d.getDay() + 6) % 7))
  // Місяць, який показано в календарі. У вигляді «День» стрілки гортають саме його, вибраний день не змінюється,
  // доки ви не оберете інший мишкою чи дотиком. Коли день змінився іншим способом, місяць іде за ним.
  let cursor = $state(new Date(today.getFullYear(), today.getMonth(), 1))
  $effect(() => {
    cursor = new Date(day.getFullYear(), day.getMonth(), 1)
  })
  const monthStart = $derived(cursor)
  const gridFrom = $derived(monday(monthStart))
  const gridTo = $derived(addD(gridFrom, 41))
  const weekFrom = $derived(monday(day))
  const weekDays = $derived(Array.from({ length: 7 }, (_, i) => addD(weekFrom, i)))
  const gridDays = $derived(Array.from({ length: 42 }, (_, i) => addD(gridFrom, i)))

  const entries = $derived(diaryEntries())
  const evMap = $derived(eventsInRange(gridFrom, addD(gridTo, 0)))
  const weekMap = $derived(eventsInRange(weekFrom, addD(weekFrom, 6)))
  const iso = $derived(isoDay(day))
  const entry = $derived(entries.get(iso))
  const isToday = $derived(iso === isoDay(today))
  // Події вибраного дня беремо окремо: календар може показувати інший місяць
  const occs = $derived(eventsOn(day))
  const attached = $derived(dayMeta(entry).attached.map((id) => app.notes.find((n) => n.id === id && n.deletedAt === null)).filter((n) => !!n))

  const fmt = (o: Intl.DateTimeFormatOptions, d: Date) => new Intl.DateTimeFormat(LOCALE, o).format(d)
  const dayLabel = $derived(fmt({ weekday: 'long', day: 'numeric', month: 'long' }, day))
  const title = $derived(
    view === 'day'
      ? fmt({ month: 'long', year: 'numeric' }, cursor)
      : view === 'week'
        ? `${weekFrom.getDate()} ${weekFrom.getMonth() === addD(weekFrom, 6).getMonth() ? '' : fmt({ month: 'short' }, weekFrom) + ' '}– ${addD(weekFrom, 6).getDate()} ${fmt({ month: 'long', year: 'numeric' }, addD(weekFrom, 6))}`
        : fmt({ month: 'long', year: 'numeric' }, day),
  )
  const onThisMonth = $derived(cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth())

  function step(dir: number) {
    if (view === 'day') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1)
    else if (view === 'week') day = addD(day, dir * 7)
    else day = new Date(day.getFullYear(), day.getMonth() + dir, Math.min(day.getDate(), new Date(day.getFullYear(), day.getMonth() + dir + 1, 0).getDate()))
  }
  const goToday = () => {
    day = atMidnight(today)
    cursor = new Date(today.getFullYear(), today.getMonth(), 1)
  }
  // Команда «Щоденник: сьогодні» з палітри повертає календар на сьогодні
  let seenTick = diaryUi.todayTick
  $effect(() => {
    if (diaryUi.todayTick !== seenTick) {
      seenTick = diaryUi.todayTick
      goToday()
    }
  })
  const goDay = (d: Date) => {
    day = atMidnight(d)
    setView('day')
  }

  // На комп'ютері місяць і тиждень займають усю ширину, редактор поруч ховається
  $effect(() => {
    app.toolWide = view !== 'day' && !app.phone
    return () => {
      app.toolWide = false
    }
  })

  // День: запис відкривається в редакторі поруч (на телефоні редактор не підміняємо без запиту)
  $effect(() => {
    const id = view === 'day' ? (entry?.id ?? null) : undefined
    untrack(() => {
      if (app.phone || id === undefined) return
      if (id) peekNote(id)
      else app.selectedId = null
    })
  })

  // Телефон: тіло запису дня видно просто під розкладом (прокрутка вниз), без окремого переходу
  const inlineBody = $derived(app.phone && view === 'day' && !!entry)
  $effect(() => {
    const id = inlineBody ? entry?.id : null
    if (!id) return
    untrack(() => {
      app.selectedId = id
    })
  })

  // Час, курс і погода відкритої сторінки дня. Із синхронізацією чекаємо на неї, щоб не правити застарілу копію
  $effect(() => {
    const id = view === 'day' ? entry?.id : undefined
    const d = day
    const ready = !sync.configured || sync.last > 0
    void weatherState.tick
    untrack(() => {
      if (id && ready) void ensureHeader(id, d)
    })
  })

  // Перше відкриття щоденника: пропонуємо налаштувати (календарі, свята, додаткові можливості)
  $effect(() => {
    if (app.ready) untrack(offerSetup)
  })

  // ----- події -----
  const glist = $derived(groups())
  const colorOf = (e: DiaryEvent) => hueFor(colorOfEvent(e, glist), app.dark)
  // Стартові групи подій (Робота, Дім, Особисте) створюються один раз
  $effect(() => {
    if (app.ready) seedGroups()
  })
  const timeText = (e: DiaryEvent) => (e.start ? (e.end ? `${e.start}–${e.end}` : e.start) : '')
  function newEvent(d: Date, init: Partial<DiaryEvent> = {}) {
    diaryUi.event = { ev: { id: '', title: '', kind: 'event', ...init }, iso: isoDay(d), isNew: true }
  }
  function openEvent(o: Occ) {
    // Подія зовнішнього календаря: лише перегляд
    if (o.ext) diaryUi.event = { noteId: '', ev: JSON.parse(JSON.stringify(o.ev)), iso: o.iso, isNew: false, view: true, ext: o.ext }
    else viewEvent(o.noteId, o.ev, o.sourceIso)
  }
  let quick = $state('')
  function quickAdd() {
    const p = parseQuick(quick)
    if (!p) return
    addEvent(day, { title: p.title, start: p.start, end: p.end, emoji: p.emoji })
    quick = ''
  }
  function openLinked(id: string) {
    if (app.phone) return openNote(id)
    if (view !== 'day') setView('day')
    peekNote(id)
  }

  // ----- прикріплені нотатки -----
  function attachPick() {
    diaryUi.pick = {
      title: tt('Прикріпити до дня'),
      onPick: (id) => {
        attachNote(day, id)
        notify(tt('Нотатку прикріплено до дня'))
      },
    }
  }

  // ----- сторінка дня -----
  function ensureEntry(): string {
    return entry?.id ?? openDailyNote(day)
  }
  function openEntry() {
    peekNote(ensureEntry())
  }

  // Невиконані пункти ( - [ ] ) із записів за останні 14 днів до вибраного дня
  const TASK = /^(\s*[-*+]\s)\[ \]\s+(\S.*)$/
  const pending = $derived.by(() => {
    const out: { id: string; iso: string; text: string }[] = []
    for (const [d, n] of entries) {
      if (d >= iso || (new Date(iso).getTime() - new Date(d).getTime()) / 864e5 > 14) continue
      for (const line of n.text.split('\n')) {
        const m = TASK.exec(line)
        if (m) out.push({ id: n.id, iso: d, text: m[2].trim() })
      }
    }
    return out.sort((a, b) => b.iso.localeCompare(a.iso))
  })

  /** Переносить усі невиконані пункти в запис вибраного дня; зі старих записів їх прибирає */
  function carryOver() {
    if (!pending.length) return
    const targetId = ensureEntry()
    const moved: string[] = []
    const byNote = new Map<string, Set<string>>()
    for (const p of pending) {
      if (!byNote.has(p.id)) byNote.set(p.id, new Set())
      byNote.get(p.id)!.add(p.text)
    }
    for (const [id, texts] of byNote) {
      const src = app.notes.find((n) => n.id === id)
      if (!src) continue
      const keep = src.text.split('\n').filter((line) => {
        const m = TASK.exec(line)
        if (m && texts.has(m[2].trim())) {
          moved.push(`- [ ] ${m[2].trim()}`)
          return false
        }
        return true
      })
      updateNote(id, { text: keep.join('\n') })
    }
    const tgt = app.notes.find((n) => n.id === targetId)
    if (tgt && moved.length) {
      const sep = tgt.text.endsWith('\n') || !tgt.text ? '' : '\n'
      updateNote(targetId, { text: tt('{text}{sep}\n## Перенесено\n\n{join}\n', { text: tgt.text, sep, join: moved.join('\n') }) })
      notify(tt('Перенесено справ: {length}', { length: moved.length }))
    }
  }

  // ----- минулі роки й найближчі події -----
  const past = $derived(pastYears(day))
  // Події вибраного дня вже в «Розкладі», тож тут лише інші дні
  // Лише найближчі дні (за налаштуванням, типово 2: сьогодні й завтра)
  const soon = $derived(upcoming(today, diaryUi.soonDays - 1, 30).filter((o) => o.iso !== iso).slice(0, 8))
  const shortDate = (iso: string) => new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }).format(parseIso(iso))
  /** Позначки дня в мінікалендарі: по одній на пару «колір групи + на час/на весь день» */
  const marks = (list: Occ[]) => {
    const m = new Map<string, { c: string; all: boolean }>()
    for (const o of list) {
      const c = colorOf(o.ev)
      const all = !o.ev.start
      m.set(c + all, { c, all })
    }
    return [...m.values()].slice(0, 4)
  }
  const snippet = (n: { text: string }) => n.text.replace(/^[*_>#\s]+/gm, '').split('\n').find((l) => l.trim())?.slice(0, 90) ?? ''

  // ----- перетягування події на інший день -----
  function dragStart(e: DragEvent, o: Occ) {
    e.dataTransfer?.setData('text/plain', JSON.stringify({ n: o.noteId, id: o.ev.id, iso: o.iso, from: o.sourceIso }))
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  }
  async function dropOn(e: DragEvent, d: Date) {
    e.preventDefault()
    try {
      const { n, id, iso: taken, from } = JSON.parse(e.dataTransfer?.getData('text/plain') ?? '{}') as { n?: string; id?: string; iso?: string; from?: string }
      const note = app.notes.find((x) => x.id === n)
      const ev = dayMeta(note).events.find((x) => x.id === id)
      if (!note || !ev) return
      if (!ev.repeat || !taken || !from) return void moveEvent(note.id, ev, d)
      // Повторювана подія: зсуваємо всю серію на стільки днів, на скільки перетягнули, а не починаємо її з нового дня
      const delta = diffDays(parseIso(taken), d)
      if (!delta || !(await confirmBox(tt('Це повторювана подія. Перенести всю серію на {n} дн.?', { n: delta > 0 ? `+${delta}` : delta }), { ok: tt('Перенести') }))) return
      const moved = { ...ev }
      if (moved.weekdays?.length) moved.weekdays = moved.weekdays.map((w) => (((w + delta) % 7) + 7) % 7).sort()
      if (moved.until) moved.until = isoDay(addDays(parseIso(moved.until), delta))
      moveEvent(note.id, moved, addDays(parseIso(from), delta))
    } catch {
      /* чуже перетягування */
    }
  }

  // ----- експорт місяця -----
  function exportMonth(el: Element) {
    const y = day.getFullYear()
    const m = day.getMonth()
    const name = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(day)
    const go = (fmt: 'md' | 'docx' | 'txt') => safely(() => exportText(monthBook(y, m), fmt, tt('Щоденник, {name}', { name })))
    menuAt(el, [
      { head: true, label: tt('Книга місяця: {name}', { name }) },
      { label: 'Markdown (.md)', icon: 'save', run: () => go('md') },
      { label: 'Word (.docx)', icon: 'save', run: () => go('docx') },
      { label: tt('Текст (.txt)'), icon: 'save', run: () => go('txt') },
    ], { align: 'right' })
  }

  const weekdays = [tt('Пн'), tt('Вт'), tt('Ср'), tt('Чт'), tt('Пт'), tt('Сб'), tt('Нд')]
  const sameMonth = (d: Date) => d.getMonth() === cursor.getMonth()
</script>

{#snippet sym(e: DiaryEvent, size = 14)}
  {#if e.emoji}<span class="em" style="font-size:{size}px">{e.emoji}</span>
  {:else if e.kind === 'reminder'}<span class="ic" style="color:{colorOf(e)}"><Icon name="bell" size={size} /></span>
  {:else if e.kind === 'task'}<span class="ic" style="color:{colorOf(e)}"><Icon name={e.done ? 'tick' : 'check'} size={size} /></span>
  {:else if e.kind === 'birthday'}<span class="em" style="font-size:{size}px">🎂</span>
  {:else}<i class="dt" style="background:{colorOf(e)}"></i>{/if}
{/snippet}

{#snippet chip(o: Occ)}
  {@const e = o.ev}
  <button class="chip" class:all={!e.start} class:done={e.done} draggable={!o.ext} ondragstart={(ev) => !o.ext && dragStart(ev, o)} style="--c:{colorOf(e)}" title={`${timeText(e)} ${e.title}`.trim()} onclick={(ev) => (ev.stopPropagation(), openEvent(o))}>
    {@render sym(e, 12)}
    {#if e.start}<b class="tm">{e.start}</b>{/if}
    <span class="tx">{e.title}</span>
    {#if e.repeat}<span class="rp" aria-label={tt('Повторюється')}>↻</span>{/if}
  </button>
{/snippet}

<div class="dy" class:wide={view !== 'day'} class:rvon={view === 'week' && diaryOpts.review}>
  <div class="tb">
    <div use:pill class="seg" role="tablist" aria-label={tt('Вигляд')}>
      <button role="tab" aria-selected={view === 'day'} class:on={view === 'day'} onclick={() => setView('day')}>{tt('День')}</button>
      <button role="tab" aria-selected={view === 'week'} class:on={view === 'week'} onclick={() => setView('week')}>{tt('Тиждень')}</button>
      <button role="tab" aria-selected={view === 'month'} class:on={view === 'month'} onclick={() => setView('month')}>{tt('Місяць')}</button>
    </div>
    <div class="nav">
      <button class="nv" aria-label={tt('Назад')} onclick={() => step(-1)}><Icon name="chev-l" size={16} /></button>
      <b class="ttl">{title}</b>
      <button class="nv" aria-label={tt('Вперед')} onclick={() => step(1)}><Icon name="chev-r" size={16} /></button>
      <button class="td" disabled={view === 'day' ? isToday && onThisMonth : false} onclick={goToday}>{tt('Сьогодні')}</button>
      {#if view === 'month'}<button class="td" title={tt('Книга місяця: усі дні одним файлом')} onclick={(e) => exportMonth(e.currentTarget)}>{tt('Експорт')}</button>{/if}
      {#if external.subs.some((s) => s.enabled)}<button class="td" disabled={external.busy} title={tt('Підтягнути події з Apple та інших підключених календарів')} onclick={() => refreshAll()}>{external.busy ? tt('Оновлюю…') : tt('↻ Оновити')}</button>{/if}
      <button class="add" onclick={() => newEvent(day)}><Icon name="plus" size={14} />{tt('Подія')}</button>
    </div>
  </div>
  {#if view === 'month'}
    <div class="mg">
      {#each weekdays as d (d)}<span class="dw">{d}</span>{/each}
      {#each gridDays as c (isoDay(c))}
        {@const k = isoDay(c)}
        {@const list = evMap.get(k) ?? []}
        {@const att = dayMeta(entries.get(k)).attached.length}
        <div class="cell" ondragover={(e) => e.preventDefault()} ondrop={(e) => dropOn(e, c)} class:out={!sameMonth(c)} class:today={k === isoDay(today)} class:sel={k === iso} role="button" tabindex="0" aria-label={c.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })} onclick={() => goDay(c)} onkeydown={(e) => e.key === 'Enter' && goDay(c)} ondblclick={() => newEvent(c)}>
          <div class="cn"><span class="num">{c.getDate()}</span>{#if entries.has(k)}<i class="has" title={tt('Є запис дня')}></i>{/if}{#if att}<small class="att">📎{att}</small>{/if}</div>
          <div class="cl">
            {#each list.slice(0, 3) as o (o.ev.id + o.iso)}{@render chip(o)}{/each}
            {#if list.length > 3}<span class="more">{tt('+{n} ще', { n: list.length - 3 })}</span>{/if}
          </div>
        </div>
      {/each}
    </div>
  {:else if view === 'week'}
    <div class="wk">
      {#each weekDays as c, i (isoDay(c))}
        {@const k = isoDay(c)}
        {@const list = weekMap.get(k) ?? []}
        {@const att = dayMeta(entries.get(k)).attached}
        <div class="wc" role="group" ondragover={(e) => e.preventDefault()} ondrop={(e) => dropOn(e, c)} class:today={k === isoDay(today)} class:sel={k === iso}>
          <button class="wh" onclick={() => goDay(c)}><span>{weekdays[i]}</span><b>{c.getDate()}</b></button>
          <div class="wl">
            {#each list as o (o.ev.id + o.iso)}
              {@const e = o.ev}
              {@const ln = e.noteId ? app.notes.find((n) => n.id === e.noteId) : undefined}
              <div class="wcard" role="group" draggable={!o.ext} ondragstart={(ev) => !o.ext && dragStart(ev, o)} class:all={!e.start} class:done={e.done} style="--c:{colorOf(e)}">
                <button class="wb" onclick={() => openEvent(o)}>
                  <span class="wt">{@render sym(e, 13)}{#if e.start}<b>{timeText(e)}</b>{:else}<small>{tt('весь день')}</small>{/if}{#if e.repeat}<span class="rp">↻</span>{/if}</span>
                  <span class="wn">{e.title}</span>
                  {#if e.place}<small class="pl">{e.place}</small>{/if}
                </button>
                {#if ln && ln.id !== o.noteId}<button class="lk" onclick={() => openLinked(ln.id)}><Icon name="linknote" size={12} />{noteTitle(ln)}</button>{/if}
              </div>
            {/each}
            {#each att as id (id)}
              {@const n = app.notes.find((x) => x.id === id && x.deletedAt === null)}
              {#if n}<button class="lk plain" onclick={() => openLinked(n.id)}><Icon name="clip" size={12} />{noteTitle(n)}</button>{/if}
            {/each}
          </div>
          <button class="wa" aria-label={tt('Додати подію')} onclick={() => newEvent(c)}><Icon name="plus" size={13} /></button>
        </div>
      {/each}
    </div>
    {#if diaryOpts.review}<WeekReview from={weekFrom} open={openLinked} />{/if}
  {:else}
    <div class="dayv">
      <div class="mini">
        <div class="cal">
          {#each weekdays as d (d)}<span class="dw">{d}</span>{/each}
          {#each gridDays as c (isoDay(c))}
            {@const k = isoDay(c)}
            {@const list = evMap.get(k) ?? []}
            <button class="md" class:out={!sameMonth(c)} class:sel={k === iso} class:today={k === isoDay(today)} aria-label={c.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })} onclick={() => (day = atMidnight(c))}>
              <span>{c.getDate()}</span>
              <i class="dots">{#each marks(list) as m (m.c + m.all)}<em class:all={m.all} style="background:{m.c}"></em>{/each}</i>
            </button>
          {/each}
        </div>
      </div>

      <p class="lgd"><em></em> {tt('на час')} <em class="all"></em> {tt('на весь день · колір = група')}</p>

      <div class="sc">
        <h4>{tt('Розклад ·')} <span class="dl">{dayLabel}</span>{#if !isToday}<button class="back" onclick={goToday}>{tt('↩ Сьогодні')}</button>{/if}</h4>
        <div class="qa">
          <input bind:value={quick} placeholder={tt('14:00 обід у ресторані')} aria-label={tt('Нова подія')} onkeydown={(e) => e.key === 'Enter' && quickAdd()} />
          <button class="qb" aria-label={tt('Подія з параметрами')} title={tt('З параметрами')} onclick={() => newEvent(day, parseQuick(quick) ?? {})}><Icon name="sliders" size={14} /></button>
        </div>
        {#each occs as o (o.ev.id + o.iso)}
          {@const e = o.ev}
          {@const ln = e.noteId ? app.notes.find((n) => n.id === e.noteId && n.deletedAt === null) : undefined}
          <div class="er" class:done={e.done} style="--c:{colorOf(e)}">
            <i class="bar"></i>
            {#if e.kind === 'task'}
              <button class="cb" class:on={e.done} aria-label={tt('Виконано')} onclick={() => toggleDone(o.noteId, e)}>{#if e.done}<Icon name="tick" size={11} />{/if}</button>
            {/if}
            <button class="eb" onclick={() => openEvent(o)}>
              <span class="e1">
                {#if e.kind !== 'task'}{@render sym(e, 14)}{/if}
                <span class="et">{e.title}</span>
                {#if e.repeat}<span class="rp">↻</span>{/if}
                {#if e.remind !== undefined}<span class="ic2"><Icon name="bell" size={11} /></span>{/if}
              </span>
              <small class="e2">{e.start ? timeText(e) : tt('весь день')}{e.place ? ` · ${e.place}` : ''}{o.ext ? ` · ${o.ext.name}` : ''}</small>
            </button>
            {#if ln && ln.id !== o.noteId}<button class="lk" title={tt('Відкрити «{noteTitle}»', { noteTitle: noteTitle(ln) })} onclick={() => openLinked(ln.id)}><Icon name="linknote" size={13} />{noteTitle(ln)}</button>{/if}
          </div>
        {:else}
          <p class="empty">{tt('На цей день подій немає.')}</p>
        {/each}
      </div>

      {#if diaryOpts.mood || diaryOpts.habits}<DayTracker {day} />{/if}

      <div class="sc">
        <h4>{tt('Прикріплені нотатки{n}', { n: attached.length ? ` · ${attached.length}` : '' })}</h4>
        {#each attached as n (n.id)}
          <div class="row">
            <button class="rbtn" onclick={() => openLinked(n.id)}><Icon name="note" size={14} /><span class="tx">{noteTitle(n)}</span></button>
            {#if entry}<button class="rm" aria-label={tt('Відкріпити')} onclick={() => detachNote(entry.id, n.id)}><Icon name="close" size={12} /></button>{/if}
          </div>
        {/each}
        <button class="ghost" onclick={attachPick}><Icon name="clip" size={14} />{tt('Прикріпити нотатку…')}</button>
      </div>

      <div class="sc">
        <h4>{tt('Найближчі події')} <span class="dl">· {diaryUi.soonDays === 1 ? tt('сьогодні') : diaryUi.soonDays === 2 ? tt('сьогодні й завтра') : tt('{soonDays} днів', { soonDays: diaryUi.soonDays })}</span></h4>
        {#each soon as o (o.ev.id + o.iso)}
          <button class="row pr" onclick={() => (day = atMidnight(parseIso(o.iso)))}>
            <b class="ud">{shortDate(o.iso)}</b>{@render sym(o.ev, 13)}<span class="tx">{o.ev.title}</span><small>{o.ev.start ?? ''}</small>
          </button>
        {:else}
          <p class="empty">{tt('Інших подій на цей час немає.')}</p>
        {/each}
      </div>

      {#if past.length}
        <div class="sc">
          <h4>{tt('Цей день у минулому')}</h4>
          {#each past as p (p.note.id)}
            <button class="row pr" onclick={() => peekNote(p.note.id)}><b class="yr">{p.year}</b><span class="tx">{snippet(p.note) || tt('Без тексту')}</span></button>
          {/each}
        </div>
      {/if}

      {#if pending.length}
        <div class="sc">
          <h4>{tt('Невиконане з попередніх днів · {length}', { length: pending.length })}</h4>
          {#each pending.slice(0, 6) as p (p.id + p.text)}
            <button class="row pr" onclick={() => peekNote(p.id)}><span class="ck"></span><span class="tx">{p.text}</span><small>{p.iso.slice(5)}</small></button>
          {/each}
          {#if pending.length > 6}<p class="more2">{tt('і ще {n}', { n: pending.length - 6 })}</p>{/if}
          <button class="ghost" onclick={carryOver}>{tt('Перенести всі на цей день')}</button>
        </div>
      {/if}

      <div class="sc">
        {#if entry}
          <button class="cta" onclick={openEntry}><Icon name="book" size={16} />{app.phone ? tt('Відкрити сторінку на весь екран') : tt('Запис дня відкрито поруч')}</button>
          {#if inlineBody}<div class="pbody"><EditorBody /></div>{/if}
        {:else}
          <button class="cta mk" onclick={openEntry}><Icon name="plus" size={16} />{tt('Створити запис дня')}</button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  /* Тіло запису дня під розкладом: власна прокрутка всередині блоку */
  .pbody {
    position: relative;
    height: 420px;
    margin-top: 10px;
    border-radius: 14px;
    border: 1px solid var(--bd);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .dy {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 4px 14px 10px;
    overflow: hidden;
  }
  /* Смуга прокрутки виходить у правий відступ вікна, щоб не лежати поверх кнопок і полів */
  .dayv {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding-bottom: 8px;
    margin-right: -12px;
    padding-right: 12px;
  }
  /* верхня смуга: вигляд і навігація */
  .tb {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 8px;
    flex: none;
  }
  .dy.wide .tb {
    flex-direction: row;
    align-items: center;
    gap: 12px;
  }
  /* Телефон: у тиждень і місяць смуга вигляду й навігація не вміщуються в один рядок */
  @media (max-width: 900px) {
    .dy.wide .tb {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }
    .dy.wide .nav {
      flex-wrap: wrap;
      row-gap: 6px;
    }
  }
  .seg {
    display: flex;
    background: var(--fl2);
    border-radius: 8px;
    padding: 2px;
    gap: 2px;
    flex: none;
  }
  .seg button {
    flex: 1;
    height: 26px;
    padding: 0 12px;
    border-radius: 6px;
    font-size: 12.5px;
    color: var(--ink2);
  }
  .seg button.on {
    background: var(--fl);
    color: var(--ink);
    font-weight: 500;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  }
  .nav {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }
  .ttl {
    flex: 1;
    min-width: 0;
    text-align: center;
    font-size: 14px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Лише перша літера: інакше «2026 р.» стає «2026 Р.» */
  .ttl::first-letter {
    text-transform: uppercase;
  }
  /* Вузька панель дня: назва місяця зі стрілками окремим рядком, кнопки під ними */
  .dy:not(.wide) .nav {
    flex-wrap: wrap;
    row-gap: 6px;
  }
  .dy:not(.wide) .ttl {
    flex: 0 0 calc(100% - 56px);
  }
  .dy:not(.wide) .ttl + .nv ~ .td:first-of-type {
    margin-left: 0;
  }
  .dy:not(.wide) .add {
    margin-left: auto;
  }
  .dy.wide .ttl {
    flex: none;
    text-align: left;
    margin: 0 8px;
    font-size: 16px;
  }
  .nv {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    flex: none;
  }
  .nv:hover {
    background: var(--hv);
  }
  .td {
    background: var(--cbtn);
  }
  .td,
  .add {
    height: 26px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    font-size: 12.5px;
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .td {
    margin-left: 4px;
  }
  .dy.wide .td {
    margin-left: 0;
  }
  .td:disabled {
    opacity: 0.4;
  }
  .td:hover:not(:disabled),
  .add:hover {
    background: var(--hv);
  }
  .add {
    margin-left: 4px;
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .add:hover {
    background: var(--inv);
    opacity: 0.9;
  }
  .dy.wide .add {
    margin-left: auto;
  }

  /* ----- значки подій ----- */
  .dt {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    display: inline-block;
  }
  .em {
    line-height: 1;
    flex: none;
    font-family: 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;
  }
  .ic {
    display: inline-flex;
    flex: none;
  }
  .rp {
    color: var(--ink2);
    font-size: 11px;
    flex: none;
  }
  .chip {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    height: 18px;
    padding: 0 5px;
    border-radius: 4px;
    font-size: 11.5px;
    line-height: 16px;
    text-align: left;
    min-width: 0;
  }
  .chip:hover {
    filter: brightness(1.12);
  }
  .chip.all {
    background: color-mix(in srgb, var(--c) 30%, transparent);
    box-shadow: inset 2px 0 0 var(--c);
  }
  .chip .tm {
    font-weight: 500;
    color: var(--ink2);
    flex: none;
  }
  .chip .tx {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chip.done .tx,
  .wcard.done .wn,
  .er.done .et {
    text-decoration: line-through;
    opacity: 0.55;
  }

  /* ----- місяць ----- */
  .mg {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    grid-template-rows: auto repeat(6, minmax(0, 1fr));
    border-top: 1px solid var(--bd);
    border-left: 1px solid var(--bd);
    container-type: inline-size;
  }
  .dw {
    text-align: center;
    font-size: 11px;
    color: var(--ink2);
    padding: 4px 0;
    border-right: 1px solid var(--bd);
    border-bottom: 1px solid var(--bd);
  }
  .cell {
    border-right: 1px solid var(--bd);
    border-bottom: 1px solid var(--bd);
    padding: 3px 4px;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .cell:hover {
    background: var(--hv);
  }
  .cell.out {
    opacity: 0.5;
  }
  .cell.sel {
    background: color-mix(in srgb, var(--ink) 6%, transparent);
  }
  .cn {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 20px;
    flex: none;
  }
  .num {
    min-width: 20px;
    height: 20px;
    padding: 0 4px;
    border-radius: 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
  }
  .cell.today .num {
    background: var(--inv);
    color: var(--oninv);
    font-weight: 600;
  }
  .has {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--ink2);
  }
  .att {
    font-size: 10px;
    color: var(--ink2);
  }
  .cl {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    overflow: hidden;
  }
  .more {
    font-size: 10.5px;
    color: var(--ink2);
    padding: 0 5px;
  }
  /* вузький календар (телефон): лишаються кольорові точки без тексту */
  @container (max-width: 520px) {
    .cl {
      flex-direction: row;
      flex-wrap: wrap;
      gap: 3px;
    }
    .chip {
      width: 8px;
      height: 8px;
      padding: 0;
      border-radius: 50%;
      background: var(--c);
      box-shadow: none;
    }
    .chip > * {
      display: none;
    }
    .more {
      display: none;
    }
    .att {
      display: none;
    }
  }

  /* ----- тиждень ----- */
  .wk {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    border-top: 1px solid var(--bd);
    border-left: 1px solid var(--bd);
  }
  :global(.phone) .wk {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
  /* Низ не ховається під плаваючим меню */
  :global(.phone) .dayv,
  :global(.phone) .wl,
  :global(.phone) .dy.rvon,
  :global(.phone) .wk {
    padding-bottom: calc(90px + env(safe-area-inset-bottom, 0px));
  }
  :global(.phone) .dy.wide:not(.rvon) .wk {
    margin-bottom: calc(80px + env(safe-area-inset-bottom, 0px));
    padding-bottom: 0;
  }
  /* Телефон з оглядом тижня: дні й огляд гортаються разом, дні не стискаються */
  :global(.phone) .dy.rvon {
    overflow-y: auto;
  }
  :global(.phone) .dy.rvon .wk {
    flex: none;
    overflow: visible;
  }
  .wc {
    border-right: 1px solid var(--bd);
    border-bottom: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    position: relative;
  }
  .wc.today {
    background: color-mix(in srgb, var(--ink) 4%, transparent);
  }
  .wh {
    display: flex;
    align-items: baseline;
    gap: 6px;
    padding: 6px 8px;
    font-size: 12px;
    color: var(--ink2);
    text-align: left;
    border-bottom: 1px solid var(--bd);
  }
  .wh b {
    font-size: 15px;
    color: var(--ink);
    font-weight: 600;
  }
  .wc.today .wh b {
    background: var(--inv);
    color: var(--oninv);
    border-radius: 11px;
    min-width: 22px;
    height: 22px;
    padding: 0 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .wl {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .wcard {
    border-radius: 6px;
    background: var(--fl2);
    box-shadow: inset 3px 0 0 var(--c);
    display: flex;
    flex-direction: column;
  }
  .wcard.all {
    background: color-mix(in srgb, var(--c) 26%, transparent);
  }
  .wb {
    display: flex;
    flex-direction: column;
    gap: 1px;
    text-align: left;
    padding: 5px 7px 5px 10px;
    min-width: 0;
  }
  .wt {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--ink2);
  }
  .wt b {
    font-weight: 500;
    color: var(--ink);
  }
  .wn {
    font-size: 12.5px;
    line-height: 17px;
    overflow-wrap: anywhere;
  }
  .pl {
    color: var(--ink2);
    font-size: 11px;
  }
  .lk {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0 6px 5px 10px;
    padding: 0 6px;
    height: 20px;
    border-radius: 5px;
    background: var(--hv);
    font-size: 11px;
    min-width: 0;
    max-width: calc(100% - 16px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .lk:hover {
    background: color-mix(in srgb, var(--ink) 14%, transparent);
  }
  .lk.plain {
    margin: 0;
    max-width: 100%;
  }
  .wa {
    position: absolute;
    right: 5px;
    top: 5px;
    width: 22px;
    height: 22px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    opacity: 0;
  }
  .wc:hover .wa {
    opacity: 1;
  }
  .wa:hover {
    background: var(--hv);
  }

  /* ----- день ----- */
  .mini {
    margin-bottom: 6px;
  }
  .back {
    margin-left: 8px;
    height: 20px;
    padding: 0 8px;
    border-radius: 6px;
    border: 1px solid var(--bd);
    font-size: 11px;
    letter-spacing: 0;
    text-transform: none;
    color: var(--ink);
    background: var(--fl);
  }
  .back:hover {
    background: var(--hv);
  }
  .dl {
    text-transform: none;
    letter-spacing: 0;
    color: var(--ink);
    font-weight: 500;
  }
  .cal {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 1px;
  }
  .cal .dw {
    border: 0;
    padding: 2px 0;
  }
  .md {
    height: 32px;
    border-radius: 7px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 12.5px;
  }
  .md:hover {
    background: var(--hv);
  }
  .md.out {
    opacity: 0.45;
  }
  .md.today span {
    font-weight: 700;
    text-decoration: underline;
  }
  .md.sel {
    background: var(--inv);
    color: var(--oninv);
  }
  .dots {
    display: flex;
    gap: 2px;
    height: 4px;
    font-style: normal;
  }
  em {
    display: inline-block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    font-style: normal;
    background: var(--ink2);
  }
  em.all {
    width: 10px;
    height: 4px;
    border-radius: 2px;
  }
  .lgd {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 2px 2px 0;
    font-size: 11px;
    color: var(--ink2);
  }
  .ud {
    width: 62px;
    flex: none;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--ink2);
  }
  .sc {
    margin-top: 10px;
    border-top: 1px solid var(--bd);
    padding-top: 8px;
  }
  h4 {
    margin: 0 0 6px;
    font-size: 11px;
    color: var(--ink2);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .qa {
    display: flex;
    gap: 4px;
    margin-bottom: 6px;
  }
  .qa input {
    flex: 1;
    min-width: 0;
    height: 30px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 13px;
  }
  .qb {
    background: var(--cbtn);
  }
  .qb {
    width: 30px;
    height: 30px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .qb:hover {
    background: var(--hv);
  }
  .er {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    padding: 3px 4px 3px 12px;
    border-radius: 7px;
    min-height: 38px;
  }
  .er:hover {
    background: var(--hv);
  }
  .bar {
    position: absolute;
    left: 3px;
    top: 5px;
    bottom: 5px;
    width: 3px;
    border-radius: 2px;
    background: var(--c);
  }
  .cb {
    width: 16px;
    height: 16px;
    border-radius: 5px;
    border: 1.5px solid var(--c);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .cb.on {
    background: var(--c);
    color: #fff;
  }
  .eb {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    text-align: left;
  }
  .e1 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    min-width: 0;
  }
  .et {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .e2 {
    font-size: 11px;
    color: var(--ink2);
  }
  .ic2 {
    color: var(--ink2);
    display: inline-flex;
  }
  .er .lk {
    margin: 0 0 0 22px;
    max-width: calc(100% - 22px);
  }
  .row {
    display: flex;
    align-items: center;
    border-radius: 7px;
  }
  .row:hover {
    background: var(--hv);
  }
  .row .rbtn,
  .row.pr {
    flex: 1;
    min-width: 0;
    min-height: 30px;
    padding: 4px 8px;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
    font-size: 13px;
  }
  .row.pr {
    width: 100%;
  }
  .rm {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .rm:hover {
    background: var(--hv);
  }
  .tx {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row small {
    color: var(--ink2);
    font-size: 11px;
  }
  .ck {
    width: 13px;
    height: 13px;
    border: 1.5px solid var(--ink2);
    border-radius: 4px;
    flex: none;
  }
  .more2 {
    margin: 2px 8px;
    font-size: 12px;
    color: var(--ink2);
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost {
    margin-top: 4px;
    height: 28px;
    padding: 0 12px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    font-size: 12.5px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .ghost:hover {
    background: var(--hv);
  }
  .cta {
    background: var(--cbtn);
  }
  .cta {
    width: 100%;
    height: 32px;
    border-radius: 8px;
    border: 1px solid var(--cbd);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-weight: 500;
    font-size: 13px;
  }
  .cta.mk {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .yr {
    font-weight: 600;
    color: var(--ink2);
    font-size: 12px;
    width: 34px;
    flex: none;
  }
  .empty {
    margin: 8px 0;
    text-align: center;
    color: var(--ink2);
    font-size: 12.5px;
  }
</style>
