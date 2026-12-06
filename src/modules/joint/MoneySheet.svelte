<script lang="ts">
  import { pill } from '../../ui/pill'
  // Вікно витрати чи приходу. До витрати можна прив'язати покупки зі списку; тоді вікно спершу показує,
  // на що пішли гроші. Відкривається з «Фінансів» і зі списку покупок.
  import { untrack } from 'svelte'
  import type { Item, Who } from '../../core/joint'
  import { boughtIndex, buysOf, freeShop, listDays } from './buys'
  import { isoOf } from './events'
  import { BUILTIN, amountText, formatMoney, parseAmount, snapshots } from './fin'
  import { locale } from './prefs.svelte'
  import { celebrate } from './rainbow'
  import Sheet from './Sheet.svelte'
  import { jt } from './words'
  import './joint.css'

  let {
    item,
    day,
    isNew,
    start,
    days,
    book,
    me,
    put,
    notify,
    close,
  }: {
    item: Item
    day: string
    isNew: boolean
    /** Покупки, з якими вікно відкрите зі списку */
    start?: { on: string; ids: string[] }
    days: Record<string, Item[]>
    book: Item[]
    me: Who
    put: (day: string | null, item: Item, from?: string) => void
    notify: (m: string) => void
    close: () => void
  } = $props()

  const CURS = ['TRY', 'EUR', 'USD']
  // Поля заповнюються один раз, коли вікно відкрили
  const first = untrack(() => ({ item, day, isNew, start, book }))
  const cats = $derived([
    ...BUILTIN.map((c) => ({ id: c.id, emoji: c.emoji, flow: c.flow, name: jt(c.word) })),
    ...book.filter((i) => i.kind === 'fcat' && !i.del).map((c) => ({ id: c.id, emoji: c.emoji ?? '🏷️', flow: (c.flow ?? 'out') as 'in' | 'out', name: c.text })),
  ])
  const catOf = (id?: string) => cats.find((c) => c.id === (id ?? 'other')) ?? { id: 'other', emoji: '🧾', flow: 'out' as const, name: jt('cOther') }

  let viewing = $state(!first.isNew && !!first.item.buys?.length)
  let flow = $state<'in' | 'out'>(first.item.flow ?? 'out')
  let amountIn = $state(first.isNew ? '' : amountText(first.item.amount ?? 0))
  let cur = $state(first.item.cur ?? snapshots(first.book).at(-1)?.cur ?? 'TRY')
  let cat = $state(first.item.cat ?? (first.isNew ? 'food' : 'other'))
  let card = $state(first.isNew ? true : first.item.via === 'card')
  let when = $state(first.day)
  let what = $state(untrack(() => (first.isNew || first.item.text === catOf(first.item.cat).name ? '' : first.item.text)))
  let listDay = $state(first.start?.on ?? first.item.on ?? '')
  let picked = $state<string[]>(first.start?.ids ?? first.item.buys ?? [])

  const flowCats = $derived(cats.filter((c) => c.flow === flow))
  $effect(() => {
    if (!flowCats.some((c) => c.id === cat)) cat = flowCats[0]?.id ?? 'other'
  })

  const index = $derived(boughtIndex(days))
  const linked = $derived(buysOf(days, item))
  const lists = $derived(listDays(days, index, item.id))
  // Те, з чого можна вибирати: вільні покупки вибраного дня та вже прив'язані до цієї витрати
  const options = $derived.by(() => {
    if (!listDay) return []
    const own = listDay === item.on ? linked.map((e) => e.item).filter((i) => !i.del) : []
    return [...new Map([...own, ...freeShop(days, listDay, index, item.id)].map((i) => [i.id, i])).values()].sort((a, b) => (a.order ?? a.created) - (b.order ?? b.created) || a.id.localeCompare(b.id))
  })

  const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })

  function chooseDay(d: string) {
    listDay = d
    const free = d ? freeShop(days, d, index, item.id) : []
    const done = free.filter((i) => i.done)
    picked = (done.length ? done : free).map((i) => i.id)
  }
  const flip = (id: string, on: boolean) => (picked = on ? [...picked, id] : picked.filter((x) => x !== id))

  function save() {
    const amount = parseAmount(amountIn)
    if (amount === null) return notify(jt('badAmount'))
    const next: Item = { ...item, kind: 'money', amount, cur, flow, cat, text: what.trim() || catOf(cat).name, t: Date.now() }
    if (flow === 'out' && card && cat !== 'cardpay') next.via = 'card'
    else delete next.via
    const chosen = flow === 'out' ? options.filter((i) => picked.includes(i.id)) : []
    if (chosen.length) {
      next.buys = chosen.map((i) => i.id)
      next.on = listDay
    } else {
      delete next.buys
      delete next.on
    }
    if (isNew) celebrate()
    const moved = !isNew && when !== day
    put(when, next, moved ? day : undefined)
    // Запис не повинен лишатися й на старому дні: інакше він буде двічі
    if (moved) put(day, { ...item, del: true, t: Date.now() })
    // Оплачене куплене: позначаємо те, що ще не позначили
    for (const i of chosen) {
      if (i.done) continue
      const at = days[listDay]?.some((x) => x.id === i.id && !x.del) ? listDay : buysOf(days, next).find((e) => e.item.id === i.id)?.day
      if (at) put(at, { ...i, done: true, doneBy: me, t: Date.now() })
    }
    close()
  }
  function remove() {
    if (isNew) return
    put(day, { ...item, del: true, t: Date.now() })
    close()
  }
</script>

{#if viewing}
  <Sheet title={jt('purchase')} {close}>
    <div class="head">
      <span class="em">{catOf(item.cat).emoji}</span>
      <span class="tx"><b>{item.text}</b><small>{dayLabel(day)}{item.via === 'card' ? ` · ${jt('card')}` : ''}</small></span>
      <b class="sum">−{formatMoney(item.amount ?? 0, item.cur ?? 'TRY', locale())}</b>
    </div>
    <small>{jt('boughtList')}{item.on ? ` · ${dayLabel(item.on)}` : ''}</small>
    <ul class="bought">
      {#each linked as e (e.item.id)}
        <li class:gone={e.item.del}><span>{e.item.emoji ?? '•'} {e.item.text}</span>{#if e.item.alt}<small>{e.item.alt}</small>{/if}</li>
      {/each}
    </ul>
    {#snippet footer()}<button class="pr" onclick={() => (viewing = false)}>{jt('edit')}</button>{/snippet}
  </Sheet>
{:else}
  <Sheet title={jt('addMoney')} {close}>
    {#if !start}
      <div use:pill class="seg" role="group">
        <button class:on={flow === 'out'} onclick={() => (flow = 'out')}>{jt('expense')}</button>
        <button class:on={flow === 'in'} onclick={() => (flow = 'in')}>{jt('income')}</button>
      </div>
    {/if}
    <div class="pair amt">
      <label class="f"><span>{jt('amount')}</span><input inputmode="decimal" bind:value={amountIn} placeholder="0,00" /></label>
      <div use:pill class="seg" role="group" aria-label={jt('currency')}>
        {#each CURS as k (k)}<button class:on={cur === k} onclick={() => (cur = k)}>{k}</button>{/each}
      </div>
    </div>
    <div class="cats" role="group" aria-label={jt('category')}>
      {#each flowCats as c (c.id)}<button class:on={cat === c.id} onclick={() => (cat = c.id)}>{c.emoji} {c.name}</button>{/each}
    </div>
    {#if flow === 'out' && cat !== 'cardpay'}
      <div use:pill class="seg" role="group" aria-label={jt('payFrom')}>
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
    {#if flow === 'out' && cat !== 'cardpay' && (lists.length || listDay)}
      <label class="f"><span>🛒 {jt('attachList')}</span>
        <select value={listDay} onchange={(e) => chooseDay(e.currentTarget.value)}>
          <option value="">{jt('noList')}</option>
          {#each listDay && !lists.includes(listDay) ? [listDay, ...lists] : lists as d (d)}<option value={d}>{dayLabel(d)}</option>{/each}
        </select>
      </label>
      {#if options.length}
        <ul class="pick">
          {#each options as i (i.id)}
            <li><label><input type="checkbox" checked={picked.includes(i.id)} onchange={(e) => flip(i.id, e.currentTarget.checked)} /><span>{i.emoji ?? ''} {i.text}</span></label></li>
          {/each}
        </ul>
        <p class="hint">{jt('tickNote')}</p>
      {/if}
    {/if}
    {#snippet footer()}
      {#if !isNew}<button class="btn" onclick={remove}>{jt('remove')}</button>{/if}
      <button class="pr" onclick={save}>{jt('save')}</button>
    {/snippet}
  </Sheet>
{/if}

<style>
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
  /* Два поля в один рядок, щоб вікно менше прокручувалось */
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
  .hint {
    font-size: 13px;
    color: var(--ink2);
    margin: 0;
  }
  small {
    color: var(--ink2);
    font-size: 12px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .pick label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 38px;
    cursor: pointer;
  }
  .pick input {
    width: 20px;
    height: 20px;
    flex: none;
    accent-color: var(--inv);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .em {
    font-size: 26px;
  }
  .tx {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .sum {
    font-size: 18px;
    color: var(--dg);
    white-space: nowrap;
  }
  .bought li {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
    border-bottom: 1px solid var(--bd);
  }
  .bought li.gone span {
    text-decoration: line-through;
    color: var(--ink2);
  }
</style>
