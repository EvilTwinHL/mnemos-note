<script lang="ts">
  import { pill } from '../../ui/pill'
  // «Кредит»: сума, яку треба виплатити, звичайний платіж і план по місяцях, який можна правити.
  // Кнопка «Сплачено» зараховує платіж, і залишок та кінець плану перераховуються самі.
  import type { Item, Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import { amountText, formatMoney, parseAmount } from './fin'
  import { loansOf, monthAfter, planOf, type LoanRow } from './loan'
  import { locale } from './prefs.svelte'
  import { celebrate } from './rainbow'
  import Sheet from './Sheet.svelte'
  import { jt } from './words'
  import './joint.css'

  let { book, me, put, notify }: { book: Item[]; me: Who; put: (day: string | null, item: Item, from?: string) => void; notify: (m: string) => void } = $props()

  const CURS = ['EUR', 'TRY', 'USD']
  const SIGNS: Record<string, string> = { EUR: '💶', USD: '💵', TRY: '₺' }
  const nowKey = new Date().toISOString().slice(0, 7)
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  const loans = $derived(loansOf(book))
  // Знак валюти замість коду: 2 630,00 €
  const fmt = (c: number, cur: string) => {
    try {
      return new Intl.NumberFormat(locale(), { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).format(c / 100)
    } catch {
      return formatMoney(c, cur, locale())
    }
  }
  const monthName = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })
  /** Сума, де 0 дозволено (місяць без платежу) */
  const amountOrZero = (t: string): number | null => (/^\s*0+([.,]0+)?\s*$/.test(t) ? 0 : parseAmount(t))

  // ---------- Кредит ----------
  let loanSheet = $state<{ item: Item; isNew: boolean } | null>(null)
  let lName = $state('')
  let lTotal = $state('')
  let lStep = $state('')
  let lCur = $state('EUR')
  let lStart = $state(nowKey)
  let sure = $state(false)
  let open = $state<Record<string, boolean>>({})

  function openLoan(item?: Item) {
    const base: Item = item ?? { id: newId(), kind: 'loan', text: '', by: me, created: Date.now(), t: Date.now() }
    loanSheet = { item: base, isNew: !item }
    lName = item?.text ?? (loans.length ? '' : jt('loanDefault'))
    lTotal = item?.amount ? amountText(item.amount) : ''
    lStep = item?.step ? amountText(item.step) : ''
    lCur = item?.cur ?? 'EUR'
    lStart = item?.on?.slice(0, 7) ?? nowKey
    sure = false
  }
  function saveLoan() {
    if (!loanSheet) return
    const total = parseAmount(lTotal)
    const step = lStep.trim() ? parseAmount(lStep) : 0
    if (total === null || step === null) return notify(jt('badAmount'))
    const item: Item = { ...loanSheet.item, kind: 'loan', text: lName.trim() || jt('loanDefault'), amount: total, cur: lCur, on: `${lStart || nowKey}-01`, t: Date.now() }
    if (step) item.step = step
    else delete item.step
    if (loanSheet.isNew) celebrate()
    put(null, item)
    loanSheet = null
  }
  function removeLoan() {
    if (!loanSheet || loanSheet.isNew) return
    if (!sure) return (sure = true)
    const id = loanSheet.item.id
    for (const i of book) if (i.kind === 'lplan' && i.cat === id && !i.del) put(null, { ...i, del: true, t: Date.now() })
    put(null, { ...loanSheet.item, del: true, t: Date.now() })
    loanSheet = null
  }

  // ---------- Місяць плану ----------
  let monthSheet = $state<{ loan: Item; row: LoanRow } | null>(null)
  let mAmount = $state('')

  const planItem = (loan: Item, row: LoanRow, patch: Partial<Item>): Item => ({
    ...(row.item ?? { id: newId(), kind: 'lplan' as const, by: me, created: Date.now() }),
    kind: 'lplan',
    text: row.month,
    cat: loan.id,
    on: `${row.month}-01`,
    cur: loan.cur ?? 'EUR',
    amount: row.item?.amount ?? row.amount,
    t: Date.now(),
    ...patch,
  } as Item)

  function togglePaid(loan: Item, row: LoanRow) {
    const done = !row.done
    const item = planItem(loan, row, { amount: row.amount, done })
    if (done) {
      item.doneBy = me
      celebrate()
    } else {
      delete item.done
      delete item.doneBy
    }
    put(null, item)
  }
  function openMonth(loan: Item, row: LoanRow) {
    monthSheet = { loan, row }
    mAmount = amountText(row.amount) || '0'
  }
  function saveMonth() {
    if (!monthSheet) return
    const a = amountOrZero(mAmount)
    if (a === null) return notify(jt('badAmount'))
    put(null, planItem(monthSheet.loan, monthSheet.row, { amount: a }))
    monthSheet = null
  }
  function payFromSheet() {
    if (!monthSheet) return
    togglePaid(monthSheet.loan, monthSheet.row)
    monthSheet = null
  }
  function resetMonth() {
    const it = monthSheet?.row.item
    if (it && !it.done) put(null, { ...it, del: true, t: Date.now() })
    monthSheet = null
  }

  // Широке вікно з мишкою показує весь план одразу: місця вистачає
  const fine = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches
  let width = $state(0)
  const wide = $derived(fine && width >= 720)

  /** Останній сплачений і три найближчі */
  function compact(rows: LoanRow[]): LoanRow[] {
    const first = rows.findIndex((r) => !r.done && r.amount > 0)
    if (first < 0) return rows.slice(-3)
    const prev = rows.slice(0, first).filter((r) => r.done).pop()
    return [...(prev ? [prev] : []), ...rows.slice(first, first + 3)]
  }
</script>

<div class="jx lv" class:wide bind:clientWidth={width}>
  {#each loans as loan (loan.id)}
    {@const plan = planOf(loan, book)}
    {@const cur = loan.cur ?? 'EUR'}
    {@const total = loan.amount ?? 0}
    {@const left = plan.rows.filter((r) => !r.done && r.amount > 0)}
    {@const pct = total ? Math.min(100, (plan.paid / total) * 100) : 0}
    {@const next = plan.rows.find((r) => !r.done && r.amount > 0)}
    {@const all = wide || open[loan.id]}
    {@const list = all ? plan.rows : compact(plan.rows)}
    <section class="card">
      <div class="inner">
      <header>
        <h2>{loan.text}</h2>
        <button class="btn sqr" aria-label={jt('editLoan')} onclick={() => openLoan(loan)}><Icon name="pencil" size={17} /></button>
      </header>
      <div class="half">
      <div class="ring">
        <svg viewBox="0 0 42 42" role="img" aria-label={jt('loanPaid')}>
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--bd)" stroke-width="4" />
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="#1f9d55" stroke-width="4" stroke-dasharray="{pct} {100 - pct}" stroke-dashoffset="25" />
        </svg>
        <div class="mid"><i class="coin">{SIGNS[cur] ?? '💰'}</i><b>{fmt(plan.paid, cur)}</b><small>{jt('loanPaid')} · {Math.round(pct)}%</small></div>
      </div>
      <dl class="sum">
        <div><dt>{jt('loanTotal')}</dt><dd>{fmt(total, cur)}</dd></div>
        <div><dt>{jt('loanLeft')}</dt><dd class="out">{fmt(plan.left, cur)}</dd></div>
        <div><dt>{jt('loanEnd')}</dt><dd>{plan.end ? monthName(plan.end) : plan.left ? '—' : '✓'}</dd></div>
      </dl>
      {#if !plan.end && plan.left}<p class="hint">{jt('loanNoEnd')}</p>{/if}

      </div>
      <div class="half">
      <h3>{jt('loanLeftN')}: {left.length} · {fmt(left.reduce((s, r) => s + r.amount, 0), cur)}</h3>
      <ul class="plan">
        {#each list as row (row.month)}
          <li class:done={row.done} class:late={!row.done && row.amount > 0 && row.month < nowKey}>
            <button class="mo" onclick={() => openMonth(loan, row)}>
              <span class="nm">{monthName(row.month)}<small>{row.done ? jt('loanPaid') : row.custom ? jt('loanChanged') : ''}{row.done || row.custom ? ' · ' : ''}{jt('loanAfter')} {fmt(row.after, cur)}</small></span>
              <b>{row.amount ? fmt(row.amount, cur) : '—'}</b>
            </button>
            {#if row === next}<button class="go" onclick={() => togglePaid(loan, row)}>{jt('payBtn')}</button>{/if}
          </li>
        {/each}
      </ul>
      {#if !wide}
        <button class="lnk" onclick={() => (open[loan.id] = !all)}>{all ? jt('hideAll') : jt('showAll')}</button>
        {#if plan.end}<p class="hint">{jt('lastPay')} {monthName(plan.end)}</p>{/if}
      {/if}
      </div>
      </div>
    </section>
  {/each}

  <button class="pr" onclick={() => openLoan()}><Icon name="plus" size={18} />{jt('addLoan')}</button>
</div>

{#if loanSheet}
  <Sheet title={loanSheet.isNew ? jt('addLoan') : jt('editLoan')} close={() => (loanSheet = null)}>
    <label class="f"><span>{jt('loanName')}</span><input bind:value={lName} maxlength="80" placeholder={jt('loanDefault')} /></label>
    <label class="f"><span>{jt('loanTotal')}</span><input inputmode="decimal" bind:value={lTotal} placeholder="0,00" /></label>
    <div use:pill class="seg" role="group" aria-label={jt('currency')}>
      {#each CURS as k (k)}<button class:on={lCur === k} onclick={() => (lCur = k)}>{k}</button>{/each}
    </div>
    <label class="f"><span>{jt('loanStep')}</span><input inputmode="decimal" bind:value={lStep} placeholder="0,00" /></label>
    <label class="f"><span>{jt('loanStart')}</span><input type="month" bind:value={lStart} /></label>
    {#snippet footer()}
      {#if !loanSheet?.isNew}<button class="btn" onclick={removeLoan}>{sure ? jt('loanSure') : jt('del')}</button>{/if}
      <button class="pr" onclick={saveLoan}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

{#if monthSheet}
  <Sheet title={`${jt('payMonth')}: ${monthName(monthSheet.row.month)}`} close={() => (monthSheet = null)}>
    <label class="f"><span>{jt('amount')} ({monthSheet.loan.cur ?? 'EUR'})</span><input inputmode="decimal" bind:value={mAmount} placeholder="0,00" /></label>
    <p class="hint">{jt('payZeroHint')}</p>
    {#snippet footer()}
      {#if monthSheet?.row.item && !monthSheet.row.done}<button class="btn" onclick={resetMonth}>{jt('payReset')}</button>{/if}
      {#if monthSheet && (monthSheet.row.done || monthSheet.row.amount > 0)}<button class="btn" onclick={payFromSheet}>{monthSheet.row.done ? jt('unmarkPaid') : jt('markPaid')}</button>{/if}
      <button class="pr" onclick={saveMonth}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

<style>
  .lv {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .card {
    padding: 14px;
    border-radius: 16px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  .inner {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .half {
    display: contents;
  }
  /* Широке вікно з мишкою: назва зверху, кільце з підсумками окремим блоком, поряд увесь план у кілька стовпців */
  .wide .card {
    padding: 0;
    border: 0;
    background: none;
  }
  .wide .inner {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    gap: 12px 16px;
    align-items: start;
  }
  .wide header {
    grid-column: 1 / -1;
  }
  .wide .half {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    padding: 14px;
    border-radius: 14px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  .wide .half:first-of-type {
    position: sticky;
    top: 0;
  }
  .wide .sum dd {
    white-space: nowrap;
  }
  .wide h3 {
    margin: 0;
  }
  .wide .plan {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .wide .mo {
    min-height: 44px;
    padding: 6px 10px;
    background: var(--fl);
  }
  .wide .done .mo {
    background: rgba(76, 190, 120, 0.22);
  }
  .wide .go {
    align-self: center;
    padding: 8px 14px;
    font-size: 13px;
    white-space: nowrap;
  }
  .wide > .pr {
    align-self: flex-start;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header h2 {
    flex: 1;
    margin: 0;
    font-size: 18px;
  }
  .ring {
    position: relative;
    width: 190px;
    height: 190px;
    margin: 4px auto;
  }
  .ring svg {
    width: 100%;
    height: 100%;
  }
  .mid {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  .mid b {
    font-size: 16px;
    max-width: 110px;
    overflow-wrap: anywhere;
    line-height: 1.15;
  }
  .mid small {
    font-size: 11px;
  }
  .coin {
    font-style: normal;
    font-size: 24px;
    line-height: 1;
    margin-bottom: 2px;
  }
  .go {
    align-self: center;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--inv);
    color: var(--oninv);
    font-weight: 700;
    font-size: 14px;
  }
  .lnk {
    align-self: flex-start;
    padding: 4px 0;
    color: var(--ink);
    font-weight: 700;
    text-decoration: underline;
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
  }
  .out {
    color: var(--dg);
  }
  h3 {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--ink2);
  }
  .plan {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .plan li {
    display: flex;
    gap: 8px;
    align-items: stretch;
  }
  .mo {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 10px;
    align-items: center;
    padding: 8px 10px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    text-align: left;
    min-height: 48px;
    background: var(--bg, transparent);
  }
  .mo .nm::first-letter {
    text-transform: uppercase;
  }
  .mo b {
    text-align: right;
  }
  .mo small {
    display: block;
    text-transform: none;
    color: var(--ink2);
    font-size: 11px;
  }
  .done .mo {
    background: rgba(76, 190, 120, 0.22);
    border-color: rgba(76, 190, 120, 0.55);
  }
  .done .mo b {
    color: #1f9d55;
  }
  .late .nm {
    color: var(--dg);
  }
  .seg {
    display: flex;
    gap: 6px;
  }
  .seg button {
    flex: 1;
    min-height: 40px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
  }
  .seg button.on {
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
  .hint {
    font-size: 13px;
    color: var(--ink2);
    margin: 0;
  }
</style>
