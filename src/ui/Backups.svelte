<script lang="ts">
  import { onMount } from 'svelte'
  import { tt, LOCALE } from '../core/i18n'
  import { confirmBox } from '../core/ask.svelte'
  import { backupDifferences, listBackups, makeBackup, restoreFromBackup, type Backup } from '../core/backup'
  import type { Difference } from '../core/backup-core'
  import { noteTitle, notify } from '../core/store.svelte'
  import type { Note } from '../core/types'

  let list = $state.raw<Backup[]>([])
  let open = $state.raw<Backup | null>(null)
  let diff = $state.raw<Difference<Note>[]>([])
  let chosen = $state<Record<string, boolean>>({})
  let busy = $state(false)

  const when = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  const kind = { auto: '', manual: tt('вручну'), before: tt('перед відновленням') }
  const picked = $derived(diff.filter((d) => chosen[d.note.id]).map((d) => d.note.id))

  const load = async () => (list = await listBackups())
  onMount(() => void load())

  async function now() {
    busy = true
    await makeBackup('manual')
    await load()
    busy = false
    notify(tt('Копію зроблено'))
  }

  function show(copy: Backup) {
    if (open?.id === copy.id) return (open = null)
    open = copy
    diff = backupDifferences(copy)
    chosen = {}
  }

  async function restore() {
    if (!open || !picked.length) return
    const ok = await confirmBox(tt('Відновити нотатки ({n})? Теперішній їх вміст заміниться тим, що в копії. Перед цим буде зроблено ще одну копію.', { n: picked.length }), { ok: tt('Відновити') })
    if (!ok) return
    busy = true
    const n = await restoreFromBackup(open, picked)
    await load()
    open = null
    busy = false
    notify(tt('Відновлено нотаток: {n}', { n }))
  }
</script>

<div class="grp">
  <span class="lb">{tt('Автоматичні копії')}</span>
  <p class="hint">{tt('Раз на день застосунок зберігає копію нотаток на цьому пристрої: 7 останніх днів і ще 4 тижні. Картинки й записи в копію не входять.')}</p>
  {#each list as copy (copy.id)}
    <div class="row">
      <span class="when">{when.format(copy.at)}<small>{tt('нотаток: {n}', { n: copy.count })}{kind[copy.kind] ? ` · ${kind[copy.kind]}` : ''}</small></span>
      <button class="bt" aria-expanded={open?.id === copy.id} onclick={() => show(copy)}>{open?.id === copy.id ? tt('Закрити') : tt('Переглянути')}</button>
    </div>
    {#if open?.id === copy.id}
      <div class="diff">
        {#each diff as d (d.note.id)}
          <label>
            <input type="checkbox" bind:checked={chosen[d.note.id]} />
            <span class="t">{noteTitle(d.note)}</span>
            <small class:gone={d.state === 'deleted'}>{d.state === 'deleted' ? tt('зараз видалена') : tt('змінена')}</small>
          </label>
        {:else}
          <p class="hint">{tt('Усе з цієї копії є й зараз без змін.')}</p>
        {/each}
        {#if diff.length}
          <div class="acts">
            <button class="bt" onclick={() => (chosen = Object.fromEntries(diff.filter((d) => d.state === 'deleted').map((d) => [d.note.id, true])))}>{tt('Обрати видалені')}</button>
            <button class="bt pr2" disabled={busy || !picked.length} onclick={restore}>{tt('Відновити обрані')}</button>
          </div>
        {/if}
      </div>
    {/if}
  {:else}
    <p class="hint">{tt('Копій ще немає: перша з’явиться невдовзі після запуску.')}</p>
  {/each}
  <div class="acts">
    <button class="bt" disabled={busy} onclick={now}>{tt('Зробити копію зараз')}</button>
  </div>
</div>

<style>
  .grp {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
    border-radius: 12px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  .lb {
    font-size: 11.5px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    line-height: 17px;
    color: var(--ink2);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 0;
    border-bottom: 1px solid var(--bd);
  }
  .when {
    display: flex;
    flex-direction: column;
    font-size: 13px;
    line-height: 17px;
  }
  small {
    font-size: 11.5px;
    color: var(--ink2);
  }
  .diff {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 260px;
    overflow-y: auto;
    padding: 4px 0 8px 8px;
  }
  .diff label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    font-size: 13px;
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small.gone {
    color: var(--dg);
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 4px;
  }
  .bt {
    height: 30px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--cbd);
    background: var(--cbtn);
    font-size: 13px;
    flex: none;
  }
  .bt.pr2 {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .bt:disabled {
    opacity: 0.45;
  }
</style>
