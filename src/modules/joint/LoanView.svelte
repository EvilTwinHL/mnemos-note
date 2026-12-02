<script lang="ts">
  // «Кредит»: сума, яку треба виплатити, звичайний платіж і план по місяцях, який можна правити.
  // Кнопка «Сплачено» зараховує платіж, і залишок та кінець плану перераховуються самі.
  import type { Item, Who } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import { amountText, formatMoney, parseAmount } from './fin'
  import { loansOf, planOf, type LoanRow } from './loan'
  import { locale } from './prefs.svelte'
  import Sheet from './Sheet.svelte'
  import { jt } from './words'
  import './joint.css'

  let { book, me, put, notify }: { book: Item[]; me: Who; put: (day: string | null, item: Item, from?: string) => void; notify: (m: string) => void } = $props()

  const CURS = ['EUR', 'TRY', 'USD']
  const nowKey = new Date().toISOString().slice(0, 7)
  const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  const loans = $derived(loansOf(book))
  const fmt = (c: number, cur: string) => formatMoney(c, cur, locale())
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

  function openLoan(item?: Item) {
    const base: Item = item ?? { id: newId(), kind: 'loan', text: '', by: me, created: Date.now(), t: Date.now() }
    loanSheet = { item: base, isNew: !item }
    lName = item?.text ?? jt('loanDefault')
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
    if (done) item.doneBy = me
    else {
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
  function resetMonth() {
    const it = monthSheet?.row.item
    if (it && !it.done) put(null, { ...it, del: true, t: Date.now() })
    monthSheet = null
  }

  /** Сплачені платежі й найближчі 12 місяців */
  function shown(rows: LoanRow[]): LoanRow[] {
    const upcoming = rows.filter((r) => !r.done).slice(0, 12)
    const last = upcoming[upcoming.length - 1]?.month ?? ''
    return rows.filter((r) => r.done || r.month <= last)
  }
</script>

<div class="jx lv">
  {#each loans as loan (loan.id)}
    {@const plan = planOf(loan, book)}
    {@const cur = loan.cur ?? 'EUR'}
    {@const total = loan.amount ?? 0}
    <section class="card">
      <header>
        <h2>{loan.text}</h2>
        <button class="btn sqr" aria-label={jt('editLoan')} onclick={() => openLoan(loan)}><Icon name="pencil" size={17} /></button>
      </header>
      <div class="bar" role="progressbar" aria-valuenow={total ? Math.round((plan.paid / total) * 100) : 0} aria-valuemin="0" aria-valuemax="100"><i style:width="{total ? Math.min(100, (plan.paid / total) * 100) : 0}%"></i></div>
      <dl class="sum">
        <div><dt>{jt('loanTotal')}</dt><dd>{fmt(total, cur)}</dd></div>
        <div><dt>{jt('loanPaid')}</dt><dd class="ok">{fmt(plan.paid, cur)}{total ? ` · ${Math.round((plan.paid / total) * 100)}%` : ''}</dd></div>
        <div><dt>{jt('loanLeft')}</dt><dd class="out">{fmt(plan.left, cur)}</dd></div>
        <div><dt>{jt('loanEnd')}</dt><dd>{plan.end ? monthName(plan.end) : plan.left ? '—' : '✓'}</dd></div>
      </dl>
      {#if !plan.end && plan.left}<p class="hint">{jt('loanNoEnd')}</p>{/if}

      <h3>{jt('loanPlan')}</h3>
      <ul class="plan">
        {#each shown(plan.rows) as row (row.month)}
          <li class:done={row.done} class:late={!row.done && row.amount > 0 && row.month < nowKey}>
            <button class="mo" onclick={() => openMonth(loan, row)}>
              <span class="nm">{monthName(row.month)}{row.custom && !row.done ? ' ✎' : ''}</span>
              <b>{row.amount ? fmt(row.amount, cur) : '—'}</b>
              <small>{fmt(row.after, cur)}</small>
            </button>
            {#if row.amount > 0 || row.done}
              <button class="paid" class:on={row.done} aria-pressed={row.done} onclick={() => togglePaid(loan, row)}>{row.done ? '✓ ' : ''}{jt('markPaid')}</button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}

  <button class="pr" onclick={() => openLoan()}><Icon name="plus" size={18} />{jt('addLoan')}</button>
</div>

{#if loanSheet}
  <Sheet title={loanSheet.isNew ? jt('addLoan') : jt('editLoan')} close={() => (loanSheet = null)}>
    <label class="f"><span>{jt('loanName')}</span><input bind:value={lName} maxlength="80" /></label>
    <label class="f"><span>{jt('loanTotal')}</span><input inputmode="decimal" bind:value={lTotal} placeholder="0,00" /></label>
    <div class="seg" role="group" aria-label={jt('currency')}>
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
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    border-radius: 16px;
    background: var(--fl2);
    border: 1px solid var(--bd);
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
  .bar {
    height: 10px;
    border-radius: 5px;
    background: var(--bd);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: #1f9d55;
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
  .ok {
    color: #1f9d55;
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
    gap: 6px;
    align-items: stretch;
  }
  .mo {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 1fr auto;
    grid-template-areas: 'nm amt' 'nm left';
    column-gap: 10px;
    padding: 8px 10px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    text-align: left;
    min-height: 48px;
    background: var(--bg, transparent);
  }
  .mo .nm {
    grid-area: nm;
    align-self: center;
    text-transform: capitalize;
  }
  .mo b {
    grid-area: amt;
    text-align: right;
  }
  .mo small {
    grid-area: left;
    text-align: right;
    color: var(--ink2);
    font-size: 11px;
  }
  .done .mo {
    opacity: 0.7;
  }
  .done .mo b {
    color: #1f9d55;
  }
  .late .nm {
    color: var(--dg);
  }
  .paid {
    flex: none;
    min-width: 96px;
    padding: 0 10px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
    font-weight: 600;
  }
  .paid.on {
    background: #1f9d55;
    border-color: #1f9d55;
    color: #fff;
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
