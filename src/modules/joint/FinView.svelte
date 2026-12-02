<script lang="ts">
  // «Фінанси»: стан рахунку й картки, підсумки місяця, категорії і список записів.
  // Записи лежать у днях (kind 'money'), початковий стан і свої категорії в книзі.
  import type { Item, Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import { isoOf } from './events'
  import { BUILTIN, amountText, byCategory, entriesOf, formatMoney, monthBounds, monthKey, parseAmount, positionOf, totalsOf } from './fin'
  import { locale } from './prefs.svelte'
  import Sheet from './Sheet.svelte'
  import { jt } from './words'
  import './joint.css'

  let { days, book, me, put, notify }: { days: Record<string, Item[]>; book: Item[]; me: Who; put: (day: string | null, item: Item, from?: string) => void; notify: (m: string) => void } = $props()

  const CURS = ['TRY', 'EUR', 'USD']
  const today = isoOf(new Date())
  let month = $state(monthKey(new Date()))
  let sheet = $state<'entry' | 'start' | null>(null)
  let editing = $state<{ item: Item; day: string; isNew: boolean } | null>(null)

  const fmt = (c: number, cur = 'TRY') => formatMoney(c, cur, locale())
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

  const open = $derived(book.filter((i) => i.kind === 'fopen' && !i.del).sort((a, b) => b.t - a.t)[0])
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
  const split = $derived(byCategory(entries, spendCurs[0] ?? 'TRY'))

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
    card = false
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
    sAcc = open?.amount ? amountText(Math.abs(open.amount)) : ''
    sNeg = (open?.amount ?? 0) < 0
    sDebt = open?.debt ? amountText(open.debt) : ''
    sLimit = open?.limit ? amountText(open.limit) : ''
    sOn = open?.on ?? today
    sheet = 'start'
  }
  let sNeg = $state(false)
  function saveStart() {
    const acc = sAcc.trim() ? parseAmount(sAcc) : 0
    const debt = sDebt.trim() ? parseAmount(sDebt) : 0
    const limit = sLimit.trim() ? parseAmount(sLimit) : 0
    if (acc === null || debt === null || limit === null) return notify(jt('badAmount'))
    const item: Item = { ...(open ?? { id: newId(), kind: 'fopen', by: me, created: Date.now() }), kind: 'fopen', text: jt('startState'), amount: sNeg ? -acc : acc, cur: 'TRY', on: sOn, t: Date.now() } as Item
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
  <header class="dh">
    <button class="btn sqr" aria-label="‹" onclick={() => shiftMonth(-1)}><Icon name="chev-l" size={20} /></button>
    <h2>{monthTitle}</h2>
    <button class="btn sqr" aria-label="›" onclick={() => shiftMonth(1)}><Icon name="chev-r" size={20} /></button>
  </header>

  {#if open}
    <button class="pos" onclick={openStart} aria-label={jt('startState')}>
      <span class="row"><small>{jt('account')}</small><b class:neg={pos.account < 0}>{fmt(pos.account)}</b></span>
      {#if pos.debt || pos.limit}
        <span class="row"><small>{jt('cardDebt')}</small><b>{fmt(pos.debt)}</b></span>
        {#if pos.limit}<span class="row"><small>{jt('cardLeft')}</small><b>{fmt(pos.limit - pos.debt)}</b></span>{/if}
      {/if}
    </button>
  {:else}
    <button class="pr" onclick={openStart}>{jt('setStart')}</button>
  {/if}

  {#if totals.length}
    <div class="sums">
      {#each totals as t (t.cur)}
        <div><small>{jt('earned')}</small><b class="inc">+{fmt(t.income, t.cur)}</b></div>
        <div><small>{jt('spent')}</small><b>−{fmt(t.spent, t.cur)}</b></div>
      {/each}
    </div>
  {/if}

  {#if split.length}
    <h3>{jt('byCategory')}{spendCurs.length > 1 ? ` (${spendCurs[0]})` : ''}</h3>
    <ul class="split">
      {#each split as s (s.cat)}
        {@const c = catOf(s.cat)}
        <li>
          <span>{c.emoji} {c.name}</span>
          <i style:width="{Math.max(4, Math.round((s.sum / split[0].sum) * 100))}%"></i>
          <b>{fmt(s.sum, spendCurs[0] ?? 'TRY')}</b>
        </li>
      {/each}
    </ul>
  {/if}

  <button class="pr add" onclick={newEntry}><Icon name="plus" size={18} />{jt('addMoney')}</button>

  <ul class="list">
    {#each entries as { item, day } (item.id)}
      {@const c = catOf(item.cat)}
      <li>
        <button class="ent" onclick={() => editEntry(item, day)}>
          <span class="em">{c.emoji}</span>
          <span class="tx"><span class="nm">{item.text}</span><small>{dayLabel(day)}{item.via === 'card' ? ` · ${jt('card')}` : ''}</small></span>
          <b class:inc={item.flow === 'in'}>{item.flow === 'in' ? '+' : '−'}{fmt(item.amount ?? 0, item.cur ?? 'TRY')}</b>
        </button>
      </li>
    {:else}
      <li class="empty">{jt('noMoney')}</li>
    {/each}
  </ul>
</div>

{#if sheet === 'entry' && editing}
  <Sheet title={jt('addMoney')} close={() => (sheet = null)}>
    <div class="seg" role="group">
      <button class:on={flow === 'out'} onclick={() => (flow = 'out')}>{jt('expense')}</button>
      <button class:on={flow === 'in'} onclick={() => (flow = 'in')}>{jt('income')}</button>
    </div>
    <label class="f"><span>{jt('amount')}</span><input inputmode="decimal" bind:value={amountIn} placeholder="0,00" /></label>
    <div class="seg" role="group" aria-label={jt('currency')}>
      {#each CURS as k (k)}<button class:on={cur === k} onclick={() => (cur = k)}>{k}</button>{/each}
    </div>
    <div class="cats" role="group" aria-label={jt('category')}>
      {#each flowCats as c (c.id)}<button class:on={cat === c.id} onclick={() => (cat = c.id)}>{c.emoji} {c.name}</button>{/each}
    </div>
    {#if flow === 'out' && cat !== 'cardpay'}
      <label class="chk"><input type="checkbox" bind:checked={card} />{jt('byCard')}</label>
    {:else if cat === 'cardpay'}
      <p class="hint">{jt('cardNote')}</p>
    {/if}
    <label class="f"><span>{jt('whatFor')}</span><input bind:value={what} maxlength="200" /></label>
    <label class="f"><span>{jt('entryDay')}</span><input type="date" bind:value={when} /></label>
    {#snippet footer()}
      {#if !editing?.isNew}<button class="btn" onclick={removeEntry}>{jt('remove')}</button>{/if}
      <button class="pr" onclick={saveEntry}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

{#if sheet === 'start'}
  <Sheet title={jt('startState')} close={() => (sheet = null)}>
    <p class="hint">{jt('startHint')}</p>
    <label class="f"><span>{jt('startDay')}</span><input type="date" bind:value={sOn} /></label>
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
    position: relative;
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    overflow: hidden;
    font-size: 14px;
  }
  .split i {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--hv);
    z-index: -1;
  }
  .split li {
    z-index: 0;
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
