<script lang="ts">
  // «Спільні»: день із вкладками та календар. Той самий вигляд у власника (дані з його нотаток)
  // і в людини за посиланням (дані з сервера), тому звідки записи беруться, тут невідомо.
  import { untrack } from 'svelte'
  import { LOCALE, tt } from '../../core/i18n'
  import { hasContent, listOf, MORE_MAX, TEXT_MAX, type Item, type Kind, type Names, type Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'

  let {
    days,
    recipes,
    names,
    me,
    put,
  }: {
    days: Record<string, Item[]>
    recipes: Item[]
    names: Names | null
    me: Who
    /** day: null означає книгу рецептів */
    put: (day: string | null, item: Item) => void
  } = $props()

  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const parse = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))

  // Щоразу відкривається сьогоднішній день і вкладка «Справи»
  const today = iso(new Date())
  let day = $state(today)
  let tab = $state<'task' | 'menu' | 'shop' | 'note'>('task')
  let month = $state(untrack(() => parse(day)))
  let calOpen = $state(false)
  let book = $state(false)

  const TABS = [
    { id: 'task', label: tt('Справи'), add: tt('Нова справа') },
    { id: 'menu', label: tt('Меню'), add: tt('Нова страва') },
    { id: 'shop', label: tt('Покупки'), add: tt('Що купити') },
    { id: 'note', label: tt('Записи'), add: tt('Новий запис') },
  ] as const

  const items = $derived(days[day] ?? [])
  const shown = $derived(listOf(items, tab))
  const events = $derived(listOf(items, 'event'))
  const dishes = $derived(listOf(recipes, 'recipe'))
  const left = (k: Kind) => listOf(items, k).filter((i) => !i.done).length

  const heading = $derived(parse(day).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
  const monthName = $derived(month.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' }))
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(LOCALE, { weekday: 'short' }))
  const grid = $derived.by(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - ((first.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      const key = iso(d)
      return { key, num: d.getDate(), other: d.getMonth() !== month.getMonth(), full: hasContent(days[key]), event: listOf(days[key] ?? [], 'event').length > 0 }
    })
  })

  function go(key: string) {
    day = key
    month = parse(key)
    calOpen = false
    editing = null
  }
  const shift = (n: number) => {
    const d = parse(day)
    go(iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)))
  }
  const turn = (n: number) => (month = new Date(month.getFullYear(), month.getMonth() + n, 1))

  const name = (who: Who) => (who === 'o' ? names?.o : names?.g) || (who === me ? tt('Я') : tt('Партнер'))

  // ---------- Зміни ----------

  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  const make = (kind: Kind, text: string, extra: Partial<Item> = {}): Item => ({ id: newId(), kind, text, by: me, created: Date.now(), t: Date.now(), ...extra })

  let text = $state('')
  let eventText = $state('')
  let eventTime = $state('')
  let editing = $state<{ item: Item; text: string; more: string; time: string; day: string | null } | null>(null)
  let confirmRemove = $state(false)

  function add(e: Event) {
    e.preventDefault()
    if (!text.trim()) return
    put(day, make(tab, text.trim()))
    text = ''
  }

  function addEvent(e: Event) {
    e.preventDefault()
    if (!eventText.trim()) return
    put(day, make('event', eventText.trim(), eventTime ? { time: eventTime } : {}))
    eventText = ''
    eventTime = ''
  }

  const toggle = (item: Item, done: boolean) => put(day, { ...item, done, doneBy: done ? me : undefined })

  function edit(item: Item, where: string | null = day) {
    confirmRemove = false
    editing = { item, text: item.text, more: item.more ?? '', time: item.time ?? '', day: where }
  }

  function save(e: Event) {
    e.preventDefault()
    if (!editing || !editing.text.trim()) return
    put(editing.day, { ...editing.item, text: editing.text.trim(), more: editing.more.trim() || undefined, time: editing.time || undefined })
    editing = null
  }

  function remove() {
    if (!editing) return
    if (!confirmRemove) {
      confirmRemove = true
      return
    }
    put(editing.day, { ...editing.item, del: true })
    editing = null
  }

  const inBook = (dish: Item) => dishes.some((r) => r.text.toLowerCase() === dish.text.toLowerCase())
  const toBook = (dish: Item) => put(null, make('recipe', dish.text, dish.more ? { more: dish.more } : {}))
  const fromBook = (recipe: Item) => {
    put(day, make('menu', recipe.text, recipe.more ? { more: recipe.more } : {}))
    book = false
  }
</script>

{#snippet dot(who: Who)}
  <span class="dot" class:g={who === 'g'} title={name(who)} aria-label={name(who)}></span>
{/snippet}

{#snippet editor()}
  {#if editing}
    <form class="edit" onsubmit={save}>
      {#if editing.item.kind === 'note'}
        <textarea bind:value={editing.text} rows="5" maxlength={MORE_MAX} aria-label={tt('Запис')}></textarea>
      {:else}
        <input bind:value={editing.text} maxlength={TEXT_MAX} aria-label={tt('Назва')} />
      {/if}
      {#if editing.item.kind === 'event'}
        <input type="time" bind:value={editing.time} aria-label={tt('Час')} />
      {:else if editing.item.kind !== 'note'}
        <textarea
          bind:value={editing.more}
          rows={editing.item.kind === 'menu' || editing.item.kind === 'recipe' ? 6 : 2}
          maxlength={MORE_MAX}
          placeholder={editing.item.kind === 'menu' || editing.item.kind === 'recipe' ? tt('Склад і приготування') : tt('Уточнення (необовʼязково)')}
        ></textarea>
      {/if}
      <div class="row">
        <button class="pr" type="submit">{tt('Зберегти')}</button>
        <button class="ghost" type="button" onclick={() => (editing = null)}>{tt('Скасувати')}</button>
        <button class="ghost danger" type="button" onclick={remove}>{confirmRemove ? tt('Точно видалити?') : tt('Видалити')}</button>
      </div>
    </form>
  {/if}
{/snippet}

<div class="jv">
  <section class="daybox">
    <header class="dh">
      <button class="nav" aria-label={tt('Попередній день')} onclick={() => shift(-1)}><Icon name="chev-l" size={20} /></button>
      <h2>{heading}</h2>
      <button class="nav" aria-label={tt('Наступний день')} onclick={() => shift(1)}><Icon name="chev-r" size={20} /></button>
      <button class="nav calbtn" class:on={calOpen} aria-label={tt('Календар')} aria-expanded={calOpen} onclick={() => (calOpen = !calOpen)}><Icon name="calendar" size={20} /></button>
    </header>
    {#if day !== today}<button class="back" onclick={() => go(today)}>{tt('До сьогодні')}</button>{/if}

    <div class="calwrap" class:open={calOpen}>
      <div class="cal">
        <div class="ch">
          <button class="nav" aria-label={tt('Попередній місяць')} onclick={() => turn(-1)}><Icon name="chev-l" size={18} /></button>
          <b>{monthName}</b>
          <button class="nav" aria-label={tt('Наступний місяць')} onclick={() => turn(1)}><Icon name="chev-r" size={18} /></button>
        </div>
        <div class="cg">
          {#each weekdays as w (w)}<span class="wd">{w}</span>{/each}
          {#each grid as c (c.key)}
            <button class="cd" class:other={c.other} class:sel={c.key === day} class:today={c.key === today} aria-label={c.key} aria-current={c.key === day ? 'date' : undefined} onclick={() => go(c.key)}>
              {c.num}<i class:full={c.full} class:ev={c.event}></i>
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
      <h3>{tt('Події')}</h3>
      {#each events as ev (ev.id)}
        {#if editing?.item.id === ev.id}
          {@render editor()}
        {:else}
          <button class="ev" onclick={() => edit(ev)}>
            <b>{ev.time ?? '—'}</b><span>{ev.text}</span>{@render dot(ev.by)}
          </button>
        {/if}
      {/each}
      <form class="evadd" onsubmit={addEvent}>
        <input type="time" bind:value={eventTime} aria-label={tt('Час')} />
        <input bind:value={eventText} maxlength={TEXT_MAX} placeholder={tt('Нова подія')} aria-label={tt('Нова подія')} />
        <button class="sq" type="submit" aria-label={tt('Додати подію')} disabled={!eventText.trim()}><Icon name="plus" size={18} /></button>
      </form>
    </div>

    <div class="tabs" role="tablist">
      {#each TABS as t (t.id)}
        <button role="tab" aria-selected={tab === t.id} class:on={tab === t.id} onclick={() => ((tab = t.id), (editing = null), (book = false))}>
          {t.label}{#if (t.id === 'task' || t.id === 'shop') && left(t.id)}<small>{left(t.id)}</small>{/if}
        </button>
      {/each}
    </div>

    <ul class="list">
      {#each shown as it (it.id)}
        <li>
          {#if editing?.item.id === it.id}
            {@render editor()}
          {:else if it.kind === 'task' || it.kind === 'shop'}
            <label class="check" class:done={it.done}>
              <input type="checkbox" checked={!!it.done} onchange={(e) => toggle(it, e.currentTarget.checked)} />
              <span class="body">
                <span class="name">{it.text}</span>
                {#if it.more}<span class="more">{it.more}</span>{/if}
                <span class="by">{@render dot(it.by)}{name(it.by)}{#if it.done && it.doneBy}<span> · ✓ {name(it.doneBy)}</span>{/if}</span>
              </span>
            </label>
            <button class="pen" aria-label={tt('Змінити')} onclick={() => edit(it)}><Icon name="pencil" size={17} /></button>
          {:else}
            <div class="body pad">
              <span class="name" class:pre={it.kind === 'note'}>{it.text}</span>
              {#if it.more}<span class="more">{it.more}</span>{/if}
              <span class="by">{@render dot(it.by)}{name(it.by)}</span>
              {#if it.kind === 'menu' && !inBook(it)}<button class="link" onclick={() => toBook(it)}><Icon name="star" size={15} />{tt('До книги рецептів')}</button>{/if}
            </div>
            <button class="pen" aria-label={tt('Змінити')} onclick={() => edit(it)}><Icon name="pencil" size={17} /></button>
          {/if}
        </li>
      {:else}
        <li class="empty">{tt('Тут поки порожньо')}</li>
      {/each}
    </ul>

    <form class="add" onsubmit={add}>
      {#if tab === 'note'}
        <textarea bind:value={text} rows="2" maxlength={MORE_MAX} placeholder={TABS[3].add} aria-label={TABS[3].add}></textarea>
      {:else}
        <input bind:value={text} maxlength={TEXT_MAX} placeholder={TABS.find((t) => t.id === tab)?.add} aria-label={TABS.find((t) => t.id === tab)?.add} />
      {/if}
      <button class="pr" type="submit" disabled={!text.trim()}>{tt('Додати')}</button>
    </form>

    {#if tab === 'menu'}
      <button class="ghost bookbtn" aria-expanded={book} onclick={() => (book = !book)}><Icon name="book" size={16} />{tt('Книга рецептів')} ({dishes.length})</button>
      {#if book}
        <ul class="list">
          {#each dishes as r (r.id)}
            <li>
              {#if editing?.item.id === r.id}
                {@render editor()}
              {:else}
                <button class="pick" onclick={() => fromBook(r)}>
                  <Icon name="plus" size={16} />
                  <span class="body"><span class="name">{r.text}</span>{#if r.more}<span class="more clip">{r.more}</span>{/if}</span>
                </button>
                <button class="pen" aria-label={tt('Змінити')} onclick={() => edit(r, null)}><Icon name="pencil" size={17} /></button>
              {/if}
            </li>
          {:else}
            <li class="empty">{tt('Додайте страву в меню й натисніть «До книги рецептів»')}</li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
</div>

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
  /* Широкий екран: день ліворуч, календар праворуч і завжди відкритий */
  @container (min-width: 720px) {
    .daybox {
      grid-template-columns: minmax(0, 1fr) 300px;
      column-gap: 24px;
    }
    .calwrap {
      display: block !important;
      grid-column: 2 !important;
      grid-row: 1 / span 20;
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
    gap: 4px;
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
  .nav,
  .pen,
  .sq {
    width: 40px;
    height: 40px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
    color: var(--ink2);
  }
  .nav:hover,
  .pen:hover,
  .nav.on {
    background: var(--hv);
  }
  .back,
  .link {
    justify-self: center;
    font-size: 13px;
    color: var(--ink2);
    text-decoration: underline;
  }
  .link {
    display: flex;
    align-items: center;
    gap: 4px;
    align-self: flex-start;
    margin-top: 4px;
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
  }
  .wd {
    font-size: 11px;
    color: var(--ink2);
    padding: 4px 0;
  }
  .cd {
    height: 38px;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    border: 1px solid transparent;
  }
  .cd i {
    width: 5px;
    height: 5px;
    border-radius: 3px;
  }
  .cd i.full {
    background: var(--ink2);
  }
  .cd i.ev {
    background: var(--dg);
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
  .ev {
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    padding: 4px 2px;
    font-size: 15px;
  }
  .ev b {
    min-width: 44px;
    font-variant-numeric: tabular-nums;
  }
  .ev span:not(.dot) {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .evadd,
  .add {
    display: flex;
    gap: 8px;
    align-items: flex-end;
  }
  .evadd input[type='time'] {
    width: 108px;
    flex: none;
  }
  input:not([type='checkbox']),
  textarea {
    width: 100%;
    min-width: 0;
    border-radius: 12px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 8px 12px;
    font: inherit;
    font-size: 16px;
    outline: none;
  }
  textarea {
    resize: vertical;
  }
  .sq {
    border: 1px solid var(--cbd);
    background: var(--cbtn);
    color: var(--ink);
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
    height: 36px;
    border-radius: 10px;
    font-weight: 600;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
  }
  .tabs button.on {
    background: var(--fl);
    box-shadow: var(--sh);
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
    padding: 14px 2px;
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
  .check input {
    width: 22px;
    height: 22px;
    flex: none;
    margin-top: 1px;
    accent-color: var(--inv);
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
  .more {
    font-size: 14px;
    line-height: 20px;
    color: var(--ink2);
    white-space: pre-wrap;
  }
  .pre {
    white-space: pre-wrap;
  }
  .clip {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .by {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    color: var(--ink2);
  }
  .done .name,
  .done .more {
    text-decoration: line-through;
    color: var(--ink2);
  }
  .edit {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .pr,
  .ghost {
    height: 40px;
    padding: 0 16px;
    border-radius: 20px;
    font-weight: 600;
    flex: none;
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  .pr:disabled,
  .sq:disabled {
    opacity: 0.5;
  }
  .ghost {
    background: var(--cbtn);
    border: 1px solid var(--cbd);
  }
  .danger {
    color: var(--dg);
    margin-left: auto;
  }
  .bookbtn {
    justify-self: start;
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
