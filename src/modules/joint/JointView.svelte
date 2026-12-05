<script lang="ts">
  import { pill } from '../../ui/pill'
  // «Спільні»: день із подіями та вкладками і календар. Той самий вигляд у власника (дані з його нотаток)
  // і в людини за посиланням (дані з сервера), тому звідки записи беруться, тут невідомо.
  import { untrack } from 'svelte'
  import { flip } from 'svelte/animate'
  import { fly } from 'svelte/transition'
  import { listOf, moveItems, type Item, type Names, type Who } from '../../core/joint'
  import { plainChars, renderMarkdown } from '../../core/markdown'
  import Icon from '../../ui/Icon.svelte'
  import { cachedForecast, cityTime, loadForecast, weatherChip, weatherState, type City } from '../diary/weather.svelte'
  import { askEnglish, cityName, zonesOf } from './cities.svelte'
  import EntrySheet from './EntrySheet.svelte'
  import FinView from './FinView.svelte'
  import LoanView from './LoanView.svelte'
  import WeightView from './WeightView.svelte'
  import { addDays, deviceZone, isoOf, occurrences, parseIso, type Occurrence } from './events'
  import EventSheet from './EventSheet.svelte'
  import { boughtIndex, paidFor } from './buys'
  import { BUILTIN, formatMoney } from './fin'
  import MoneySheet from './MoneySheet.svelte'
  import type { JointFiles } from './files'
  import Photo from './Photo.svelte'
  import { bloom, celebrate, RAINBOW } from './rainbow'
  import { locale, prefs, savePrefs } from './prefs.svelte'
  import { sortable } from './sortable'
  import SettingsSheet from './SettingsSheet.svelte'
  import { jt, type Word } from './words'
  import './joint.css'

  let {
    days,
    recipes,
    ledger = [],
    names,
    me,
    put,
    files,
    notify,
    shared,
    share,
    download,
  }: {
    days: Record<string, Item[]>
    recipes: Item[]
    /** Вся книга: рецепти й налаштування фінансів */
    ledger?: Item[]
    names: Names | null
    me: Who
    /** day: null означає книгу рецептів */
    /** from: день, звідки запис переносять */
    put: (day: string | null, item: Item, from?: string) => void
    files: JointFiles
    notify: (message: string) => void
    /** Спільні міста простору */
    shared: City[]
    /** Є лише у власника: зберегти спільні міста */
    share?: (list: City[]) => void
    /** Є лише в застосунку: зберегти файл (вікно «Зберегти як» у Windows) */
    download?: (blob: Blob, name: string) => void
  } = $props()

  // Власник міняє спільний список; людина за посиланням бачить його, доки не вибере власні міста
  const cities = $derived(share ? (shared.length ? shared : prefs.cities) : prefs.cities.length ? prefs.cities : shared)
  function setCities(list: City[]) {
    prefs.cities = list
    savePrefs()
    share?.(list)
  }
  const zones = $derived(zonesOf(cities))

  // Щоразу відкривається сьогоднішній день і вкладка «Справи»
  const today = isoOf(new Date())
  let day = $state(today)
  let tab = $state<'task' | 'menu' | 'shop' | 'note'>('task')
  let section = $state<'days' | 'fin' | 'loan' | 'weight'>('days')
  let month = $state(untrack(() => parseIso(day)))
  let calOpen = $state(false)
  let book = $state(false)
  let settings = $state(false)
  let entry = $state.raw<{ item: Item; day: string | null; isNew: boolean; key: number } | null>(null)
  let event = $state.raw<{ item: Item; day: string; isNew: boolean; at?: Occurrence } | null>(null)
  let opened = 0

  const TABS: { id: 'task' | 'menu' | 'shop' | 'note'; word: Word; add: Word }[] = [
    { id: 'task', word: 'tasks', add: 'addTask' },
    { id: 'menu', word: 'menu', add: 'addDish' },
    { id: 'shop', word: 'shop', add: 'addShop' },
    { id: 'note', word: 'notes', add: 'addNote' },
  ]
  const current = $derived(TABS.find((t) => t.id === tab)!)

  const items = $derived(days[day] ?? [])
  const shown = $derived(listOf(items, tab))
  const dishes = $derived(listOf(recipes, 'recipe'))
  const left = (k: 'task' | 'shop') => listOf(items, k).filter((i) => !i.done).length

  const heading = $derived(parseIso(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
  const monthName = $derived(month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))
  const weekdays = $derived(Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' })))

  const todays = $derived(occurrences(days, day, day).get(day) ?? [])
  const grid = $derived.by(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const start = addDays(first, -((first.getDay() + 6) % 7))
    const marks = occurrences(days, isoOf(start), isoOf(addDays(start, 41)))
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(start, i)
      const key = isoOf(d)
      // Крапки подій тими самими кольорами, що й самі події (не більше трьох різних)
      const colors = [...new Set((marks.get(key) ?? []).map((o) => colorOf(o.ev)))].slice(0, 3)
      return { key, num: d.getDate(), other: d.getMonth() !== month.getMonth(), full: !!days[key]?.some((x) => !x.del && x.kind !== 'event' && x.kind !== 'money' && x.kind !== 'weigh'), colors }
    })
  })

  function go(key: string) {
    day = key
    month = parseIso(key)
    calOpen = false
    book = false
  }
  const shift = (n: number) => go(isoOf(addDays(parseIso(day), n)))
  const turn = (n: number) => (month = new Date(month.getFullYear(), month.getMonth() + n, 1))

  const COLORS = { reminder: '#E0792E', task: '#3E9B6B', birthday: '#DE6FA6', event: '#5E8FD6' }
  function colorOf(ev: Item) {
    return ev.color ?? COLORS[ev.etype ?? 'event']
  }

  // ---------- Погода й час ----------

  $effect(() => {
    for (const c of cities) {
      void loadForecast($state.snapshot(c))
      askEnglish(c)
    }
  })
  function chip(c: City): string {
    void weatherState.tick
    const sky = weatherChip(cachedForecast(c, day))
    const weather = sky ? sky.text.slice(0, sky.text.lastIndexOf(' · ')) : ''
    return [cityName(c), cityTime(c), weather].filter(Boolean).join(' · ')
  }

  // ---------- Записи ----------

  const name = (who: Who) => (who === 'o' ? names?.o : names?.g) || (who === me ? jt('me') : jt('partner'))
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  const make = (kind: Item['kind'], text: string, extra: Partial<Item> = {}): Item => ({ id: newId(), kind, text, by: me, created: Date.now(), t: Date.now(), ...extra })

  const openEntry = (item: Item, where: string | null, isNew = false) => (entry = { item, day: where, isNew, key: ++opened })
  function saveEntry(item: Item, again: boolean) {
    if (!entry) return
    if (entry.isNew) celebrate()
    put(entry.day, item)
    if (again) entry = { ...entry, item: make(item.kind, '') }
    else entry = null
  }
  /** Перенесення: спершу запис у новому дні, потім позначка видалення в старому */
  function moveEntry(item: Item, to: string) {
    if (!entry?.day || to === entry.day) return
    const from = entry.day
    put(to, { ...item, order: Date.now() }, from)
    put(from, { ...entry.item, del: true })
    entry = null
    notify(jt('moved') + parseIso(to).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }))
  }
  /** Копії на наступні дні: нові записи без позначок і історії, дні, де такий уже є, пропускаємо */
  function copyEntry(item: Item, dates: string[]) {
    if (!entry?.day) return
    const same = (list: Item[]) => list.some((i) => !i.del && i.kind === item.kind && i.text.trim().toLowerCase() === item.text.trim().toLowerCase())
    const base = Date.now()
    let n = 0
    for (const date of dates) {
      if (same(days[date] ?? [])) continue
      put(date, make(item.kind, item.text, { alt: item.alt, more: item.more, emoji: item.emoji, imgs: item.imgs, order: base + n }))
      n++
    }
    entry = null
    notify(jt('copied') + n)
  }
  function removeEntry() {
    if (entry) put(entry.day, { ...entry.item, del: true })
    entry = null
  }
  const toggle = (item: Item, done: boolean) => put(day, { ...item, done, doneBy: done ? me : undefined })

  // ---------- Покупки й витрати ----------
  const bought = $derived(boughtIndex(days))
  const shopList = $derived(listOf(items, 'shop'))
  const paid = $derived(paidFor(shopList, bought))
  const emojiOf = (id?: string) => BUILTIN.find((c) => c.id === id)?.emoji ?? ledger.find((i) => i.id === id)?.emoji ?? '🧾'
  let spend = $state.raw<{ item: Item; day: string; isNew: boolean; start?: { on: string; ids: string[] }; key: number } | null>(null)
  const openSpend = (item: Item, at: string) => (spend = { item, day: at, isNew: false, key: ++opened })
  /** Значок ₺ біля покупки: оплачена показує свою витрату, інакше нова витрата з нею та всім уже позначеним */
  function spendFor(item: Item) {
    const have = bought.get(item.id)
    if (have) return openSpend(have.item, have.day)
    const ids = shopList.filter((i) => !bought.has(i.id) && (i.done || i.id === item.id)).map((i) => i.id)
    spend = { item: make('money', '', { flow: 'out' }), day: today, isNew: true, start: { on: day, ids }, key: ++opened }
  }

  const DID = { done: ['✓', 'didDone'], undone: ['↩', 'didUndone'], note: ['💬', 'didNote'], edit: ['✏️', 'didEdit'], move: ['➡️', 'didMove'] } as const

  /** Усі дії по порядку: хто додав і що було далі (давні записи пам'ятають лише виконавця) */
  function deedsOf(it: Item): { who: Who; icon: string; word: Word; t: number }[] {
    const added = { who: it.by, icon: '＋', word: 'addedBy' as Word, t: it.created > 1e12 ? it.created : 0 }
    if (it.log?.length) return [added, ...it.log.map((d) => ({ who: d.w, icon: DID[d.a][0], word: DID[d.a][1] as Word, t: d.t }))]
    return it.done && it.doneBy ? [added, { who: it.doneBy, icon: '✓', word: 'didDone', t: 0 }] : [added]
  }
  /** Для рядка: дії однієї людини поспіль збираються разом, лише останні п'ять */
  function marks(it: Item) {
    const out: { who: Who; icons: string; title: string }[] = []
    for (const d of deedsOf(it).slice(-5)) {
      const last = out.at(-1)
      const words = `${jt(d.word)}${d.t ? ` ${when(d.t)}` : ''}`
      if (last?.who === d.who) {
        if (!last.icons.includes(d.icon)) last.icons += ` ${d.icon}`
        last.title += `, ${words}`
      } else out.push({ who: d.who, icons: d.icon, title: `${name(d.who)}: ${words}` })
    }
    return out
  }
  const history = (it: Item) => deedsOf(it).map((d) => `${d.icon} ${name(d.who)}: ${jt(d.word)}${d.t ? ` · ${when(d.t)}` : ''}`)
  /** Сьогодні лише година, раніше ще й день */
  function when(t: number): string {
    const d = new Date(t)
    const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false })
    return isoOf(d) === today ? time : `${d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} ${time}`
  }

  // ---------- Видалене та невиконане ----------

  /** Записи, які десь ще живі: позначка видалення від перенесення не є видаленим */
  const alive = $derived(new Set(Object.values(days).flatMap((list) => list.filter((i) => !i.del).map((i) => i.id))))
  const removedOf = (list: Item[], kind: Item['kind']) => list.filter((i) => i.del && i.kind === kind && i.text && !alive.has(i.id))
  const removed = $derived([...removedOf(items, tab), ...removedOf(items, 'event')])
  const removedRecipes = $derived(removedOf(recipes, 'recipe'))
  let showRemoved = $state(false)
  const restore = (item: Item, where: string | null) => put(where, { ...item, del: undefined })

  const unfinished = $derived(tab === 'task' || tab === 'shop' ? shown.filter((i) => !i.done) : [])
  /** З минулого дня на сьогодні, із сьогоднішнього на наступний */
  const carryTo = $derived(day < today ? today : isoOf(addDays(parseIso(day), 1)))
  let carrySure = $state('')
  function carry() {
    const mark = day + tab
    if (carrySure !== mark) {
      carrySure = mark
      return
    }
    carrySure = ''
    const from = day
    const base = Date.now()
    const list = [...unfinished]
    list.forEach((item, i) => {
      put(carryTo, { ...item, order: base + i }, from)
      put(from, { ...item, del: true })
    })
    notify(jt('moved') + parseIso(carryTo).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }))
  }

  function saveEvent(item: Item, date: string) {
    if (!event) return
    const from = event.day
    if (event.isNew) celebrate()
    if (event.isNew || date === from) put(date, item)
    else {
      // Перенесення на інший день: спершу запис у новому дні, потім позначка видалення в старому
      put(date, item, from)
      put(from, { ...event.item, del: true })
    }
    event = null
  }
  function removeEvent() {
    if (event) put(event.day, { ...event.item, del: true })
    event = null
  }
  const openEvent = (o: Occurrence) => (event = { item: o.ev, day: o.source, isNew: false, at: o })
  const newEvent = () => (event = { item: make('event', '', { tz: deviceZone() }), day, isNew: true })

  // ---------- Перестановка ----------

  const reorder = (list: Item[], where: string | null) => (from: number, to: number) => {
    for (const item of moveItems(list, from, to)) put(where, item)
  }
  /** Події дня нумеруються всі: вони можуть бути записані в різні дні (повтори) */
  function reorderEvents(from: number, to: number) {
    const next = [...todays]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    next.forEach((o, i) => o.ev.order !== i + 1 && put(o.source, { ...o.ev, order: i + 1 }))
  }

  // ---------- Страви ----------

  const inBook = (dish: Item) => dishes.some((r) => r.text.toLowerCase() === dish.text.toLowerCase())
  const copyOf = (d: Item): Partial<Item> => ({ alt: d.alt, more: d.more, emoji: d.emoji, imgs: d.imgs })
  const toBook = (dish: Item) => put(null, make('recipe', dish.text, copyOf(dish)))
  const fromBook = (recipe: Item) => {
    put(day, make('menu', recipe.text, copyOf(recipe)))
    book = false
  }
  /** Інгредієнти: пункти звичайних списків у тексті страви */
  const ingredients = (dish: Item) =>
    (dish.more ?? '')
      .split('\n')
      .map((l) => /^\s*[-*+]\s+(?:\[[ xX]\]\s+)?(.+)$/.exec(l)?.[1])
      .filter((x): x is string => !!x)
      .map((x) => plainChars(x.replace(/\*\*|__/g, '')).trim())
      .filter(Boolean)
  function toShop(dish: Item) {
    const have = new Set(listOf(items, 'shop').map((i) => i.text.toLowerCase()))
    const add = ingredients(dish).filter((t) => !have.has(t.toLowerCase()))
    // Додані разом ідуть тим самим порядком, що й у рецепті
    const base = Date.now()
    add.forEach((text, i) => put(day, make('shop', text.slice(0, 500), { created: base + i })))
    if (add.length) celebrate()
    notify(jt('toShopDone') + add.length)
  }
</script>

{#snippet dot(who: Who)}
  <span class="dot" class:g={who === 'g'} title={name(who)} aria-label={name(who)}></span>
{/snippet}

<!-- Хто що зробив із записом: значки в один рядок. Словами й з часом це видно у вікні запису -->
{#snippet story(it: Item)}
  <span class="by">
    {#each marks(it) as m, i (i)}
      <span class="deed" title={m.title}>{@render dot(m.who)}{name(m.who)} {m.icons}{i < marks(it).length - 1 ? ',' : ''}</span>
    {/each}
  </span>
{/snippet}

{#snippet grip()}
  <button class="grip" data-handle aria-label={jt('move')} title={jt('move')}>⠿</button>
{/snippet}

<div class="jx jv">
  <div use:pill class="secs" role="tablist">
    <button role="tab" aria-selected={section === 'days'} class:on={section === 'days'} onclick={() => (section = 'days')}>{jt('daysTab')}</button>
    <button role="tab" aria-selected={section === 'fin'} class:on={section === 'fin'} onclick={() => (section = 'fin')}>{jt('finance')}</button>
    <button role="tab" aria-selected={section === 'loan'} class:on={section === 'loan'} onclick={() => (section = 'loan')}>{jt('loanTab')}</button>
    <button role="tab" aria-selected={section === 'weight'} class:on={section === 'weight'} onclick={() => (section = 'weight')}>{jt('weightTab')}</button>
  </div>
  {#if section === 'fin'}
    <FinView {days} book={ledger} {me} {put} {notify} />
  {:else if section === 'loan'}
    <LoanView book={ledger} {me} {put} {notify} />
  {:else if section === 'weight'}
    <WeightView {days} book={ledger} {me} {names} {put} {notify} {download} />
  {:else}
  <section class="daybox">
    <header class="dh">
      <button class="btn sqr" aria-label={jt('prevDay')} onclick={() => shift(-1)}><Icon name="chev-l" size={20} /></button>
      <h2>{heading}</h2>
      <button class="btn sqr" aria-label={jt('nextDay')} onclick={() => shift(1)}><Icon name="chev-r" size={20} /></button>
      <button class="btn sqr gear" aria-label={jt('settings')} onclick={() => (settings = true)}><Icon name="gear" size={19} /></button>
    </header>

    <div class="bar">
    <div class="tools">
      <button class="btn calbtn" class:on={calOpen} aria-expanded={calOpen} onclick={() => (calOpen = !calOpen)}><Icon name="calendar" size={18} />{jt('calendar')}</button>
      <button class="btn" onclick={newEvent}><Icon name="plus" size={16} />{jt('addEvent')}</button>
      {#if day !== today}<button class="btn" onclick={() => go(today)}>{jt('today')}</button>{/if}
    </div>

    {#if cities.length}
      <div class="weather">
        {#each cities as c (c.name + c.lat)}<span>{chip(c)}</span>{/each}
        {#if RAINBOW}<span class="bow" aria-hidden="true">🌈</span>{/if}
      </div>
    {/if}

    </div>

    <div class="side">
    <div class="calwrap" class:open={calOpen}>
      <div class="cal">
        <div class="ch">
          <button class="btn sqr" aria-label={jt('prevMonth')} onclick={() => turn(-1)}><Icon name="chev-l" size={18} /></button>
          <b>{monthName}</b>
          <button class="btn sqr" aria-label={jt('nextMonth')} onclick={() => turn(1)}><Icon name="chev-r" size={18} /></button>
        </div>
        <div class="cg">
          {#each weekdays as w, i (i)}<span class="wd">{w}</span>{/each}
          {#each grid as c (c.key)}
            <button class="cd" class:other={c.other} class:sel={c.key === day} class:today={c.key === today} aria-label={c.key} aria-current={c.key === day ? 'date' : undefined} onclick={() => go(c.key)}>
              {c.num}
              <span class="marks">
                {#each c.colors as color (color)}<i style:background={color}></i>{:else}<i class:full={c.full}></i>{/each}
              </span>
            </button>
          {/each}
        </div>
        <div class="who">
          <span>{@render dot('o')} {name('o')}</span>
          <span>{@render dot('g')} {name('g')}</span>
        </div>
      </div>
    </div>

    <!-- Події видно завжди, хоч яка вкладка відкрита -->
    <div class="events">
      <h3>{jt('events')}</h3>
      <div class="evlist" use:sortable={reorderEvents}>
      {#each todays as o (o.ev.id + o.iso)}
        <div class="evrow" data-row>
        <button class="ev" onclick={() => openEvent(o)}>
          <span class="time">{#if o.time}<b>{o.time}</b>{#if o.end}<small>{o.end}</small>{/if}{:else}<small>{jt('allDay')}</small>{/if}</span>
          <i style:background={colorOf(o.ev)}></i>
          <span class="body">
            <span class="name" class:struck={o.ev.done || o.ev.skip?.includes(o.own)}>{o.ev.emoji ?? ''} {o.ev.text}</span>
            {#if o.ev.alt}<span class="alt">{o.ev.alt}</span>{/if}
            {#if o.ev.place}<small>📍 {o.ev.place}</small>{/if}
          </span>
          {#if o.ev.repeat}<small>↻</small>{/if}
          {#if o.ev.remind !== undefined}<Icon name="bell" size={14} />{/if}
          {@render dot(o.ev.by)}
        </button>
        {#if todays.length > 1}{@render grip()}{/if}
        </div>
      {:else}
        <p class="empty">{jt('noEvents')}</p>
      {/each}
      </div>
    </div>

    </div>

    <div use:pill class="tabs" role="tablist">
      {#each TABS as t (t.id)}
        <button role="tab" aria-selected={tab === t.id} class:on={tab === t.id} onclick={() => ((tab = t.id), (book = false))}>
          {jt(t.word)}{#if (t.id === 'task' || t.id === 'shop') && left(t.id)}<small>{left(t.id)}</small>{/if}
        </button>
      {/each}
    </div>

    <ul class="list" use:sortable={reorder(shown, day)}>
      {#each shown as it (it.id)}
        <li data-row in:fly={{ y: 8, duration: 220 }} animate:flip={{ duration: 220 }}>
          {#if it.kind === 'task' || it.kind === 'shop'}
            <!-- Позначає лише сам квадратик: дотик до тексту відкриває запис і нічого не змінює -->
            <div class="check" class:done={it.done}>
              <label class="box"><input type="checkbox" checked={!!it.done} aria-label={it.text} onchange={(e) => (e.currentTarget.checked && bloom(e.currentTarget), toggle(it, e.currentTarget.checked))} /></label>
              <button class="body" onclick={() => openEntry(it, day)}>
                <span class="name">{it.emoji ?? ''} {it.text}</span>
                {#if it.alt}<span class="alt">{it.alt}</span>{/if}
                {#if it.more}<span class="more aside">{it.more}</span>{/if}
                {@render story(it)}
              </button>
            </div>
          {:else}
            <div class="body pad">
              <span class="name" class:pre={it.kind === 'note'} class:strong={it.kind === 'menu'}>{it.emoji ?? ''} {it.text}</span>
              {#if it.alt}<span class="alt pre">{it.alt}</span>{/if}
              {#if it.kind === 'menu'}
                {#if it.more}<div class="rich aside">{@html renderMarkdown(it.more)}</div>{/if}
                {#if it.imgs?.length}<div class="photos">{#each it.imgs as id (id)}<Photo {id} {files} />{/each}</div>{/if}
              {/if}
              {@render story(it)}
              {#if it.kind === 'menu'}
                <div class="acts">
                  {#if !inBook(it)}<button class="btn" onclick={() => toBook(it)}><Icon name="star" size={15} />{jt('toBook')}</button>{/if}
                  {#if ingredients(it).length}<button class="btn" onclick={() => toShop(it)}><Icon name="plus" size={15} />{jt('toShop')}</button>{/if}
                </div>
              {/if}
            </div>
          {/if}
          {#if it.kind === 'shop'}
            {@const paidBy = bought.has(it.id)}
            <button class="pen lira" class:paid={paidBy} aria-label={jt(paidBy ? 'paidMark' : 'spendAdd')} title={jt(paidBy ? 'paidMark' : 'spendAdd')} onclick={() => spendFor(it)}>₺</button>
          {/if}
          <button class="pen" aria-label={jt('edit')} onclick={() => openEntry(it, day)}><Icon name="pencil" size={17} /></button>
          {#if shown.length > 1}{@render grip()}{/if}
        </li>
      {:else}
        <li class="empty">{jt('empty')}</li>
      {/each}
    </ul>

    {#if tab === 'shop' && paid.length}
      <div class="spent">
          <h3>{jt('spentOnList')}</h3>
          {#each paid as e (e.item.id)}
            <button class="sp" onclick={() => openSpend(e.item, e.day)}>
              <span>{emojiOf(e.item.cat)}</span>
              <span class="body"><span>{e.item.text}</span><small>{parseIso(e.day).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} · 🛒 {e.item.buys?.length}</small></span>
              <b>{formatMoney(e.item.amount ?? 0, e.item.cur ?? 'TRY', locale())}</b>
            </button>
          {/each}
      </div>
    {/if}

    <div class="tools">
      <button class="pr" onclick={() => openEntry(make(tab, ''), day, true)}><Icon name="plus" size={18} />{jt(current.add)}</button>
      {#if unfinished.length && day <= today}
        <button class="btn" class:on={carrySure === day + tab} onclick={carry}>{carrySure === day + tab ? jt('carrySure') : jt(day < today ? 'carryToday' : 'carryNext')} ({unfinished.length})</button>
      {/if}
      {#if tab === 'menu'}
        <button class="btn" class:on={book} aria-expanded={book} onclick={() => (book = !book)}><Icon name="book" size={16} />{jt('book')} ({dishes.length})</button>
      {/if}
    </div>

    {#if removed.length || (tab === 'menu' && book && removedRecipes.length)}
      <button class="link" aria-expanded={showRemoved} onclick={() => (showRemoved = !showRemoved)}>{jt('removed')} ({removed.length + (tab === 'menu' && book ? removedRecipes.length : 0)})</button>
      {#if showRemoved}
        <ul class="list">
          {#each removed as it (it.id)}
            <li class="gone"><span class="body pad">{it.emoji ?? ''} {it.text}</span><button class="btn" onclick={() => restore(it, day)}>{jt('restore')}</button></li>
          {/each}
          {#if tab === 'menu' && book}
            {#each removedRecipes as r (r.id)}
              <li class="gone"><span class="body pad">{r.emoji ?? ''} {r.text}</span><button class="btn" onclick={() => restore(r, null)}>{jt('restore')}</button></li>
            {/each}
          {/if}
        </ul>
      {/if}
    {/if}

    {#if tab === 'menu' && book}
      <ul class="list" use:sortable={reorder(dishes, null)}>
        {#each dishes as r (r.id)}
          <li data-row>
            <button class="pick" onclick={() => fromBook(r)}>
              <Icon name="plus" size={16} />
              <span class="body"><span class="name">{r.emoji ?? ''} {r.text}</span>{#if r.alt}<span class="alt">{r.alt}</span>{/if}</span>
            </button>
            <button class="pen" aria-label={jt('edit')} onclick={() => openEntry(r, null)}><Icon name="pencil" size={17} /></button>
            {#if dishes.length > 1}{@render grip()}{/if}
          </li>
        {:else}
          <li class="empty">{jt('bookEmpty')}</li>
        {/each}
      </ul>
    {/if}
  </section>
  {/if}
</div>

{#if entry}
  {#key entry.key}
    <EntrySheet item={entry.item} isNew={entry.isNew} day={entry.day} history={entry.isNew || entry.item.kind === 'recipe' ? [] : history(entry.item)} move={moveEntry} copy={copyEntry} {files} save={saveEntry} remove={removeEntry} close={() => (entry = null)} />
  {/key}
{/if}
{#if event}
  <EventSheet item={event.item} day={event.day} isNew={event.isNew} at={event.at} {zones} save={saveEvent} remove={removeEvent} close={() => (event = null)} />
{/if}
{#if spend}
  {#key spend.key}
    <MoneySheet item={spend.item} day={spend.day} isNew={spend.isNew} start={spend.start} {days} book={ledger} {me} {put} {notify} close={() => (spend = null)} />
  {/key}
{/if}
{#if settings}<SettingsSheet {cities} {setCities} close={() => (settings = false)} />{/if}

<style>
  .jv {
    container-type: inline-size;
    width: 100%;
  }
  .daybox {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 12px;
  }
  .daybox > :global(*) {
    grid-column: 1;
    min-width: 0;
  }
  /* Обгортки потрібні лише широкому екрану: на телефоні їх ніби немає */
  .bar,
  .side {
    display: contents;
  }
  .bar > *,
  .side > * {
    grid-column: 1;
    min-width: 0;
  }
  /* Широкий екран: день ліворуч, календар (завжди відкритий) і події праворуч */
  @container (min-width: 720px) {
    .daybox {
      grid-template-columns: minmax(0, 1fr) 300px;
      column-gap: 20px;
    }
    .side {
      display: flex;
      flex-direction: column;
      gap: 12px;
      grid-column: 2 !important;
      grid-row: 1 / span 20;
    }
    .calwrap {
      display: block !important;
    }
    .calbtn {
      display: none !important;
    }
  }
  .calwrap {
    display: none;
  }
  .calwrap.open {
    display: block;
  }
  .dh,
  .ch {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .tools:empty {
    display: none;
  }
  .tools,
  .acts,
  .photos {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .acts {
    margin-top: 6px;
  }
  .calbtn.on {
    background: var(--inv);
    color: var(--oninv);
  }
  .weather {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .weather span {
    font-size: 13px;
    padding: 5px 10px;
    border-radius: 10px;
    background: var(--fl2);
    font-variant-numeric: tabular-nums;
  }
  .weather .bow {
    background: none;
    padding: 0 2px;
    font-size: 20px;
    line-height: 28px;
  }
  .spent {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: stretch;
  }
  .sp {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
    text-align: left;
  }
  .sp small {
    font-size: 12px;
    color: var(--ink2);
  }
  .sp b {
    white-space: nowrap;
    color: var(--dg);
  }
  .lira {
    font-size: 19px;
    font-weight: 700;
    line-height: 1;
  }
  .lira.paid {
    color: #1f9d55;
    background: rgba(76, 190, 120, 0.18);
  }
  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 18px;
    line-height: 24px;
    font-weight: 700;
    text-align: center;
  }
  h2::first-letter,
  .ch b::first-letter {
    text-transform: uppercase;
  }
  h3 {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    color: var(--ink2);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .cal,
  .events {
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 18px;
    padding: 10px;
  }
  .ch b {
    flex: 1;
    text-align: center;
    font-size: 14px;
  }
  .cg {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 2px;
    text-align: center;
    margin-top: 6px;
  }
  .wd {
    font-size: 11px;
    color: var(--ink2);
    padding: 4px 0;
  }
  .cd {
    height: 40px;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    border: 1px solid transparent;
  }
  .marks {
    display: flex;
    gap: 2px;
    height: 5px;
  }
  .cd i {
    width: 5px;
    height: 5px;
    border-radius: 3px;
  }
  .cd i.full {
    background: var(--ink2);
  }
  .cd.other {
    opacity: 0.4;
  }
  .cd.today {
    border-color: var(--cbd);
    font-weight: 700;
  }
  .cd.sel {
    background: var(--inv);
    color: var(--oninv);
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 8px 4px 0;
    font-size: 12px;
    color: var(--ink2);
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 4px;
    background: #4c8dd6;
    flex: none;
  }
  .dot.g {
    background: #d9688f;
  }
  .events {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .evrow {
    display: flex;
    align-items: center;
    border-radius: 10px;
  }
  .evrow .ev {
    flex: 1;
    min-width: 0;
  }
  /* За ручку тягнуть пальцем, тож прокрутка на ній вимкнена */
  .grip {
    width: 34px;
    height: 44px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    color: var(--ink2);
    font-size: 18px;
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .ev {
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 6px 2px;
  }
  .time {
    width: 52px;
    flex: none;
    display: flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
    font-size: 14px;
  }
  .time small,
  .ev small {
    font-size: 11px;
    color: var(--ink2);
  }
  button.ev > i {
    width: 4px;
    align-self: stretch;
    border-radius: 2px;
    flex: none;
  }
  .struck {
    text-decoration: line-through;
  }
  .secs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    background: var(--fl2);
    border-radius: 14px;
    padding: 4px;
    margin-bottom: 10px;
  }
  .secs button {
    height: 40px;
    border-radius: 10px;
    font-weight: 600;
  }
  .secs button.on {
    background: var(--inv);
    color: var(--oninv);
  }
  .tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    background: var(--fl2);
    border-radius: 14px;
    padding: 4px;
  }
  .tabs button {
    height: 40px;
    border-radius: 10px;
    font-weight: 600;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
    overflow: hidden;
  }
  .tabs button.on {
    background: var(--inv);
    color: var(--oninv);
    box-shadow: var(--sh);
  }
  .tabs button.on small {
    color: var(--oninv);
  }
  .tabs small {
    font-size: 11px;
    color: var(--ink2);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    border-bottom: 1px solid var(--bd);
  }
  .empty {
    margin: 0;
    padding: 8px 2px;
    color: var(--ink2);
    font-size: 14px;
    border-bottom: 0;
  }
  .check,
  .pick {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 12px;
    padding: 10px 0;
    cursor: pointer;
    text-align: left;
  }
  .check {
    gap: 0;
    padding: 0;
    cursor: default;
  }
  .box {
    width: 40px;
    flex: none;
    display: flex;
    justify-content: flex-start;
    align-items: flex-start;
    padding-top: 11px;
    min-height: 44px;
    cursor: pointer;
  }
  button.body {
    padding: 10px 0;
    text-align: left;
    align-items: flex-start;
  }
  .check input {
    appearance: none;
    -webkit-appearance: none;
    width: 22px;
    height: 22px;
    flex: none;
    margin: 1px 0 0;
    padding: 0;
    display: grid;
    place-content: center;
    border-radius: 7px;
    border: 1.5px solid var(--cbd);
    background: var(--cfield);
    cursor: pointer;
    transition:
      background-color var(--fast) var(--ease),
      border-color var(--fast) var(--ease),
      transform var(--slow) var(--spring);
  }
  .check input::after {
    content: '';
    width: 5px;
    height: 10px;
    border: solid var(--oninv);
    border-width: 0 2px 2px 0;
    transform: translateY(-1px) rotate(45deg) scale(0);
    transition: transform var(--slow) var(--spring);
  }
  .check input:checked {
    background: var(--accent);
    border-color: var(--accent);
  }
  .check input:checked::after {
    transform: translateY(-1px) rotate(45deg) scale(1);
  }
  .check input:active {
    transform: scale(0.86);
  }
  .name,
  .alt {
    transition: color var(--slow) var(--ease);
  }
  /* Розділ і вкладка змінюються м'яко, а не ривком */
  .daybox {
    animation: show var(--slow) var(--ease);
  }
  @keyframes show {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  .body {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .pad {
    padding: 10px 0;
  }
  .name {
    font-size: 16px;
    line-height: 22px;
  }
  .strong {
    font-weight: 700;
  }
  /* Опис відділений смугою, щоб не зливався з другою мовою над ним */
  .aside {
    align-self: stretch;
    margin: 4px 0 2px;
    padding-left: 10px;
    border-left: 3px solid var(--cbd);
    border-radius: 2px;
    text-align: left;
  }
  .more {
    font-size: 14px;
    line-height: 20px;
    color: var(--ink2);
    white-space: pre-wrap;
  }
  .pre {
    white-space: pre-wrap;
  }
  .by {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 8px;
    font-size: 11px;
    color: var(--ink2);
  }
  .deed {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  .done .name,
  .done .alt,
  .done .more {
    text-decoration: line-through;
    color: var(--ink2);
  }
  .link {
    justify-self: start;
    font-size: 13px;
    color: var(--ink2);
    text-decoration: underline;
    padding: 6px 2px;
  }
  .gone {
    align-items: center;
    color: var(--ink2);
  }
  .pen {
    width: 40px;
    height: 44px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
    color: var(--ink2);
  }
  /* Мишка й широке вікно (браузер, Windows): щільніше. Дотику це не стосується */
  @media (pointer: fine) {
    @container (min-width: 720px) {
      .secs {
        width: min(520px, 100%);
        margin-bottom: 12px;
      }
      .secs button,
      .tabs button {
        height: 32px;
        font-size: 13px;
      }
      .secs,
      .tabs {
        padding: 3px;
        border-radius: 12px;
      }
      .daybox {
        row-gap: 10px;
      }
      .dh h2 {
        flex: none;
        min-width: 250px;
      }
      .dh .gear {
        margin-left: auto;
      }
      .bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .cal,
      .events {
        border-radius: 14px;
      }
      .cd {
        height: 32px;
      }
      .box {
        width: 34px;
        padding-top: 8px;
        min-height: 36px;
      }
      .check input {
        width: 18px;
        height: 18px;
        margin-top: 2px;
      }
      button.body,
      .pad {
        padding: 7px 0;
      }
      .name {
        font-size: 15px;
        line-height: 20px;
      }
      .pen,
      .grip {
        width: 30px;
        height: 34px;
        border-radius: 8px;
      }
    }
  }
</style>
