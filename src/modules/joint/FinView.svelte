<script lang="ts">
  // «Фінанси»: стан рахунку й картки, підсумки місяця, категорії і список записів.
  // Записи лежать у днях (kind 'money'), початковий стан і свої категорії в книзі.
  import type { Item, Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import { isoOf } from './events'
  import { BUILTIN, amountText, byCategory, entriesOf, formatMoney, monthBounds, monthKey, overview, parseAmount, positionOf, snapshots, totalsOf, updateDue } from './fin'
  import { locale } from './prefs.svelte'
  import { celebrate } from './rainbow'
  import Sheet from './Sheet.svelte'
  import { jt } from './words'
  import './joint.css'

  let { days, book, me, put, notify }: { days: Record<string, Item[]>; book: Item[]; me: Who; put: (day: string | null, item: Item, from?: string) => void; notify: (m: string) => void } = $props()

  function read(): boolean {
    try {
      return localStorage.getItem('mnemos.finChart') !== '0'
    } catch {
      return true
    }
  }
  const CURS = ['TRY', 'EUR', 'USD']
  const today = isoOf(new Date())
  let month = $state(monthKey(new Date()))
  let chartOpen = $state(read())
  let sheet = $state<'entry' | 'start' | null>(null)
  let editing = $state<{ item: Item; day: string; isNew: boolean } | null>(null)

  const fmt = (c: number, cur = 'TRY') => formatMoney(c, cur, locale())
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

  const snaps = $derived(snapshots(book))
  const open = $derived(snaps[snaps.length - 1])
  const due = $derived(updateDue(book, new Date()))
  const COLORS = ['#e5322d', '#2f7bf6', '#1f9d55', '#f5b700', '#9b59d0', '#ee7d1a', '#17a2b8', '#d6338a', '#7a8b99', '#5c6bc0', '#8d6e63', '#26a69a']
  const customCats = $derived(book.filter((i) => i.kind === 'fcat' && !i.del))
  const cats = $derived([
    ...BUILTIN.map((c) => ({ id: c.id, emoji: c.emoji, flow: c.flow, name: jt(c.word) })),
    ...customCats.map((c) => ({ id: c.id, emoji: c.emoji ?? '🏷️', flow: (c.flow ?? 'out') as 'in' | 'out', name: c.text })),
  ])
  const catOf = (id?: string) => cats.find((c) => c.id === (id ?? 'other')) ?? { id: 'other', emoji: '🧾', flow: 'out' as const, name: jt('cOther') }

  const pos = $derived(positionOf(open, days))
  const entries = $derived(entriesOf(days, ...monthBounds(month)))
  const totals = $derived(totalsOf(entries))
  const spendCurs = $derived(totals.map((x) => x.cur))
  const mainCur = $derived(spendCurs.includes('TRY') || !spendCurs.length ? 'TRY' : spendCurs[0])
  const split = $derived(byCategory(entries, mainCur))
  const splitSum = $derived(split.reduce((s, x) => s + x.sum, 0))
  const pct = (sum: number) => (splitSum ? Math.round((sum / splitSum) * 100) : 0)
  const arcs = $derived(
    split.reduce<{ cat: string; len: number; at: number; color: string }[]>((out, s, i) => [...out, { cat: s.cat, len: (s.sum / splitSum) * 100, at: out.length ? out[out.length - 1].at + out[out.length - 1].len : 0, color: COLORS[i % COLORS.length] }], []),
  )
  const prevKey = $derived(monthKey(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 2, 1)))
  const nowKey = monthKey(new Date())
  const dayCount = $derived(month === nowKey ? new Date().getDate() : new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate())
  const over = $derived(overview(entries, entriesOf(days, ...monthBounds(prevKey)), mainCur, dayCount))

  function toggleChart() {
    chartOpen = !chartOpen
    try {
      localStorage.setItem('mnemos.finChart', chartOpen ? '1' : '0')
    } catch {
      /* без сховища просто не запамʼятовується */
    }
  }
  function shiftMonth(by: number) {
    const [y, m] = month.split('-').map(Number)
    month = monthKey(new Date(y, m - 1 + by, 1))
  }
  const monthTitle = $derived(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))

  // ---------- Форма запису ----------
  let flow = $state<'in' | 'out'>('out')
  let amountIn = $state('')
  let cur = $state('TRY')
  let cat = $state('food')
  let card = $state(false)
  let when = $state(today)
  let what = $state('')

  function newEntry() {
    editing = { item: { id: newId(), kind: 'money', text: '', by: me, created: Date.now(), t: Date.now() }, day: today, isNew: true }
    flow = 'out'
    amountIn = ''
    cur = open?.cur ?? 'TRY'
    cat = 'food'
    card = true
    when = today
    what = ''
    sheet = 'entry'
  }
  function editEntry(item: Item, day: string) {
    editing = { item, day, isNew: false }
    flow = item.flow ?? 'out'
    amountIn = amountText(item.amount ?? 0)
    cur = item.cur ?? 'TRY'
    cat = item.cat ?? 'other'
    card = item.via === 'card'
    when = day
    what = item.text === catOf(item.cat).name ? '' : item.text
    sheet = 'entry'
  }
  const flowCats = $derived(cats.filter((c) => c.flow === flow))
  $effect(() => {
    if (sheet === 'entry' && !flowCats.some((c) => c.id === cat)) cat = flowCats[0]?.id ?? 'other'
  })

  function saveEntry() {
    if (!editing) return
    const amount = parseAmount(amountIn)
    if (amount === null) return notify(jt('badAmount'))
    const base = editing.item
    const item: Item = { ...base, kind: 'money', amount, cur, flow, cat, text: what.trim() || catOf(cat).name, t: Date.now() }
    if (flow === 'out' && card && cat !== 'cardpay') item.via = 'card'
    else delete item.via
    if (editing.isNew) celebrate()
    put(when, item, editing.isNew || when === editing.day ? undefined : editing.day)
    sheet = null
  }
  function removeEntry() {
    if (!editing || editing.isNew) return
    put(editing.day, { ...editing.item, del: true, t: Date.now() })
    sheet = null
  }

  // ---------- Початковий стан ----------
  let sAcc = $state('')
  let sDebt = $state('')
  let sLimit = $state('')
  let sOn = $state(today)
  function openStart() {
    // Підставляємо те, що виходить із записів: лишається поправити за банком
    sAcc = pos.account ? amountText(Math.abs(pos.account)) : ''
    sNeg = pos.account < 0
    sDebt = pos.debt > 0 ? amountText(pos.debt) : ''
    sLimit = pos.limit ? amountText(pos.limit) : ''
    sOn = today
    sheet = 'start'
  }
  let sNeg = $state(false)
  function saveStart() {
    const acc = sAcc.trim() ? parseAmount(sAcc) : 0
    const debt = sDebt.trim() ? parseAmount(sDebt) : 0
    const limit = sLimit.trim() ? parseAmount(sLimit) : 0
    if (acc === null || debt === null || limit === null) return notify(jt('badAmount'))
    // Кожне оновлення — новий знімок: з них видно, як змінювався стан
    const item: Item = { id: newId(), kind: 'fopen', by: me, created: Date.now(), text: jt('startState'), amount: sNeg ? -acc : acc, cur: 'TRY', on: sOn, t: Date.now() }
    if (debt) item.debt = debt
    else delete item.debt
    if (limit) item.limit = limit
    else delete item.limit
    put(null, item)
    sheet = null
  }

  const dayLabel = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
</script>

<div class="jx fv">
  <div class="colA">
  <header class="dh">
    <button class="btn sqr" aria-label="‹" onclick={() => shiftMonth(-1)}><Icon name="chev-l" size={20} /></button>
    <h2>{monthTitle}</h2>
    <button class="btn sqr" aria-label="›" onclick={() => shiftMonth(1)}><Icon name="chev-r" size={20} /></button>
  </header>

  {#if open && due}
    <button class="due" onclick={openStart}>{jt('updateDue')}</button>
  {/if}

  {#if open}
    <div class="pos">
      <span class="row"><small><i class="ic lira">₺</i>{jt('account')}</small><b class:neg={pos.account < 0}>{fmt(pos.account)}</b></span>
      {#if pos.debt || pos.limit}
        <span class="row"><small><i class="ic">💳</i>{jt('cardDebt')}</small><b>{fmt(pos.debt)}</b></span>
        {#if pos.limit}<span class="row"><small><i class="ic">💳</i>{jt('cardLeft')}</small><b>{fmt(pos.limit - pos.debt)}</b></span>{/if}
      {/if}
      <button class="btn upd" onclick={openStart}><Icon name="pencil" size={16} />{jt('updateState')}</button>
    </div>
  {:else}
    <button class="pr" onclick={openStart}>{jt('setStart')}</button>
  {/if}

  {#if totals.length}
    <div class="sums">
      {#each totals as t (t.cur)}
        <div><small>{jt('earned')}</small><b class="inc">+{fmt(t.income, t.cur)}</b></div>
        <div><small>{jt('spent')}</small><b class="out">−{fmt(t.spent, t.cur)}</b></div>
      {/each}
    </div>
  {/if}

  {#if over.spent}
    <h3>{jt('overview')}</h3>
    <dl class="ov">
      {#if over.prev}<div><dt>{jt('vsPrev')}</dt><dd class:neg={over.spent > over.prev}>{over.spent >= over.prev ? '+' : '−'}{Math.round((Math.abs(over.spent - over.prev) / over.prev) * 100)}% ({fmt(over.prev, mainCur)})</dd></div>{/if}
      <div><dt>{jt('perDay')}</dt><dd>{fmt(over.perDay, mainCur)}</dd></div>
      {#if over.top}{@const c = catOf(over.top.cat)}<div><dt>{jt('topCat')}</dt><dd>{c.emoji} {c.name}, {over.top.pct}%</dd></div>{/if}
      {#if over.biggest}<div><dt>{jt('biggest')}</dt><dd>{over.biggest.text}: {fmt(over.biggest.amount ?? 0, mainCur)}</dd></div>{/if}
      <div><dt>{jt('paidWith')}</dt><dd>{fmt(over.viaAccount, mainCur)} / {fmt(over.viaCard, mainCur)}</dd></div>
    </dl>
  {/if}

  {#if split.length}
    <button class="h3" aria-expanded={chartOpen} onclick={toggleChart}>
      <span>{jt('byCategory')}{spendCurs.length > 1 ? ` (${mainCur})` : ''}</span><small>{chartOpen ? jt('hideChart') : jt('showChart')} {chartOpen ? '▴' : '▾'}</small>
    </button>
    {#if chartOpen}<div class="pie">
      <svg viewBox="0 0 42 42" role="img" aria-label={jt('byCategory')}>
        <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--fl2)" stroke-width="8" />
        {#each arcs as a (a.cat)}
          <circle cx="21" cy="21" r="15.915" fill="none" stroke={a.color} stroke-width="8" stroke-dasharray="{a.len} {100 - a.len}" stroke-dashoffset={25 - a.at} />
        {/each}
        {#each arcs as a (a.cat)}
          {#if a.len >= 8}
            {@const ang = ((a.at + a.len / 2) / 100) * 2 * Math.PI - Math.PI / 2}
            <text x={21 + 15.915 * Math.cos(ang)} y={21 + 15.915 * Math.sin(ang)} text-anchor="middle" dy="0.35em">{Math.round(a.len)}%</text>
          {/if}
        {/each}
        <text class="bow" x="21" y="21" text-anchor="middle" dy="0.35em" aria-hidden="true">🌈</text>
      </svg>
      <ul class="split">
        {#each split as s, i (s.cat)}
          {@const c = catOf(s.cat)}
          <li><i class="sw" style:background={COLORS[i % COLORS.length]}></i><span>{c.emoji} {c.name}</span><b>{pct(s.sum)}% · {fmt(s.sum, mainCur)}</b></li>
        {/each}
      </ul>
    </div>{/if}
  {/if}

  {#if snaps.length > 1}
    <h3>{jt('trend')}</h3>
    <ul class="trend">
      {#each snaps.slice(-6).reverse() as s (s.id)}
        <li><span>{dayLabel(s.on ?? today)}</span><span>{fmt(s.amount ?? 0)}</span><b>{fmt(s.debt ?? 0)}</b></li>
      {/each}
    </ul>
  {/if}

  </div>

  <div class="colB">
  <button class="pr add" onclick={newEntry}><Icon name="plus" size={18} />{jt('addMoney')}</button>

  <ul class="list">
    {#each entries as { item, day } (item.id)}
      {@const c = catOf(item.cat)}
      <li>
        <button class="ent" onclick={() => editEntry(item, day)}>
          <span class="em">{c.emoji}</span>
          <span class="tx"><span class="nm">{item.text}</span><small>{dayLabel(day)}{item.via === 'card' ? ` · ${jt('card')}` : ''}</small></span>
          <b class:inc={item.flow === 'in'} class:out={item.flow !== 'in'}>{item.flow === 'in' ? '+' : '−'}{fmt(item.amount ?? 0, item.cur ?? 'TRY')}</b>
        </button>
      </li>
    {:else}
      <li class="empty">{jt('noMoney')}</li>
    {/each}
  </ul>
  </div>
</div>

{#if sheet === 'entry' && editing}
  <Sheet title={jt('addMoney')} close={() => (sheet = null)}>
    <div class="seg" role="group">
      <button class:on={flow === 'out'} onclick={() => (flow = 'out')}>{jt('expense')}</button>
      <button class:on={flow === 'in'} onclick={() => (flow = 'in')}>{jt('income')}</button>
    </div>
    <div class="pair amt">
      <label class="f"><span>{jt('amount')}</span><input inputmode="decimal" bind:value={amountIn} placeholder="0,00" /></label>
      <div class="seg" role="group" aria-label={jt('currency')}>
        {#each CURS as k (k)}<button class:on={cur === k} onclick={() => (cur = k)}>{k}</button>{/each}
      </div>
    </div>
    <div class="cats" role="group" aria-label={jt('category')}>
      {#each flowCats as c (c.id)}<button class:on={cat === c.id} onclick={() => (cat = c.id)}>{c.emoji} {c.name}</button>{/each}
    </div>
    {#if flow === 'out' && cat !== 'cardpay'}
      <div class="seg" role="group" aria-label={jt('payFrom')}>
        <button class:on={!card} onclick={() => (card = false)}>{jt('fromAccount')}</button>
        <button class:on={card} onclick={() => (card = true)}>{jt('fromCard')}</button>
      </div>
    {:else if cat === 'cardpay'}
      <p class="hint">{jt('cardNote')}</p>
    {/if}
    <div class="pair">
      <label class="f"><span>{jt('whatFor')}</span><input bind:value={what} maxlength="200" /></label>
      <label class="f"><span>{jt('entryDay')}</span><input type="date" bind:value={when} /></label>
    </div>
    {#snippet footer()}
      {#if !editing?.isNew}<button class="btn" onclick={removeEntry}>{jt('remove')}</button>{/if}
      <button class="pr" onclick={saveEntry}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

{#if sheet === 'start'}
  <Sheet title={jt('startState')} close={() => (sheet = null)}>
    <p class="hint">{jt('updateHint')}</p>
    <label class="f"><span>{jt('asOfDay')}</span><input type="date" bind:value={sOn} /></label>
    <label class="f"><span>{jt('accountNow')}</span><input inputmode="decimal" bind:value={sAcc} placeholder="0,00" /></label>
    <label class="chk"><input type="checkbox" bind:checked={sNeg} />−</label>
    <label class="f"><span>{jt('debtNow')}</span><input inputmode="decimal" bind:value={sDebt} placeholder="0,00" /></label>
    <label class="f"><span>{jt('limitNow')}</span><input inputmode="decimal" bind:value={sLimit} placeholder="0,00" /></label>
    {#snippet footer()}<button class="pr" onclick={saveStart}>{jt('save')}</button>{/snippet}
  </Sheet>
{/if}

<style>
  .fv {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .colA,
  .colB {
    display: contents;
  }
  /* Широке вікно з мишкою: стан і огляд ліворуч, записи праворуч */
  @media (pointer: fine) {
    @container (min-width: 720px) {
      .fv {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 24px;
        align-items: start;
      }
      .colA,
      .colB {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
      }
      .ent {
        min-height: 40px;
        padding: 5px 10px;
      }
      .em {
        font-size: 18px;
      }
    }
  }
  .dh {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dh h2 {
    flex: 1;
    text-align: center;
    margin: 0;
    font-size: 18px;
    text-transform: capitalize;
  }
  .pos {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px;
    border-radius: 16px;
    background: var(--fl2);
    border: 1px solid var(--bd);
    text-align: left;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .pos .row b {
    font-size: 18px;
  }
  small {
    color: var(--ink2);
    font-size: 12px;
  }
  .neg {
    color: var(--dg);
  }
  .inc {
    color: #1f9d55;
  }
  .sums {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .sums div {
    display: flex;
    flex-direction: column;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--bd);
  }
  h3 {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--ink2);
  }
  .due {
    padding: 12px;
    border-radius: 12px;
    background: var(--mk);
    color: var(--onmk);
    font-weight: 600;
    text-align: left;
  }
  .upd {
    margin-top: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  .ov {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .ov div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
  }
  .ov dt {
    color: var(--ink2);
  }
  .ov dd {
    margin: 0;
    text-align: right;
    font-weight: 600;
  }
  .pie {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
  }
  .pie svg {
    width: 150px;
    height: 150px;
    flex: none;
  }
  .pie .split {
    flex: 1;
    min-width: 200px;
  }
  .split li span {
    flex: 1;
  }
  .sw {
    width: 12px;
    height: 12px;
    border-radius: 4px;
    flex: none;
    align-self: center;
  }
  .trend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
  }
  .trend li {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 8px;
  }
  .trend b {
    text-align: right;
  }
  .split,
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .split li {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 2px;
    border-bottom: 1px solid var(--bd);
    font-size: 14px;
  }
  .split li:last-child {
    border-bottom: 0;
  }
  .split {
    gap: 0 !important;
  }
  .pie text {
    font-size: 2.6px;
    font-weight: 800;
    fill: #fff;
    pointer-events: none;
  }
  .pie text.bow {
    font-size: 10px;
  }
  .h3 {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    padding: 6px 0;
    font-size: 14px;
    color: var(--ink2);
    font-weight: 700;
    text-align: left;
  }
  .out {
    color: var(--dg);
  }
  .ic {
    font-style: normal;
    display: inline-block;
    min-width: 20px;
    margin-right: 6px;
    text-align: center;
    font-weight: 700;
  }
  .lira {
    font-size: 16px;
    line-height: 1;
    color: var(--ink);
  }
  .add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  .ent {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    text-align: left;
    min-height: 48px;
  }
  .em {
    font-size: 22px;
  }
  .tx {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .nm {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .empty {
    color: var(--ink2);
    text-align: center;
    padding: 16px;
  }
  .seg,
  .cats {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .seg button,
  .cats button {
    min-height: 40px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
  }
  .seg button {
    flex: 1;
  }
  /* Два поля в один рядок, щоб вікно не доводилось прокручувати */
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    align-items: end;
  }
  .pair .f {
    min-width: 0;
  }
  .pair input {
    min-width: 0;
    width: 100%;
  }
  .amt .seg {
    flex-wrap: nowrap;
  }
  .amt .seg button {
    padding: 0 4px;
  }
  .cats button {
    min-height: 34px;
    padding: 0 10px;
  }
  .seg button.on,
  .cats button.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .f {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: var(--ink2);
  }
  .chk {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
  }
  .hint {
    font-size: 13px;
    color: var(--ink2);
    margin: 0;
  }
</style>
