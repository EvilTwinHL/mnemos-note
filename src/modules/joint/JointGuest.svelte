<script lang="ts">
  // Сторінка за постійним посиланням #joint=КОД: без входу. Записи на пристрої не зберігаються:
  // кожна зміна йде на сервер, а чужі зміни підтягуються, поки сторінка відкрита.
  import { onMount } from 'svelte'
  import { tt } from '../../core/i18n'
  import { listOf, type Item, type Names } from '../../core/joint'
  import { jointGet, jointPut } from '../../core/sync.svelte'
  import JointView from './JointView.svelte'

  let { token, url }: { token: string; url: string } = $props()

  const POLL = 10_000
  let days = $state.raw<Record<string, Item[]>>({})
  let recipes = $state.raw<Item[]>([])
  let names = $state.raw<Names | null>(null)
  let since = 0
  let loaded = $state(false)
  let error = $state('')
  /** Посилання вимкнули */
  let gone = $state(false)
  let pending = $state(0)
  let queue: Promise<unknown> = Promise.resolve()

  const shown = $derived(listOf(recipes, 'recipe'))
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

  async function refresh(force = false) {
    if (gone || pending) return
    try {
      const r = await jointGet(token, url, force ? 0 : since)
      loaded = true
      error = ''
      if (r.same || pending) return
      since = r.since ?? 0
      days = r.days ?? {}
      recipes = r.recipes ?? []
      names = r.names ?? null
    } catch (e) {
      error = message(e)
      if ((e as { status?: number }).status === 404 || (e as { status?: number }).status === 410) gone = true
    }
  }

  const replace = (day: string | null, items: Item[]) => {
    if (day === null) recipes = items
    else days = { ...days, [day]: items }
  }
  const current = (day: string | null) => (day === null ? recipes : (days[day] ?? []))

  /** Показуємо зміну одразу, а надсилаємо по черзі */
  function put(day: string | null, item: Item) {
    const before = current(day)
    replace(day, before.some((i) => i.id === item.id) ? before.map((i) => (i.id === item.id ? item : i)) : [...before, item])
    error = ''
    pending++
    queue = queue.then(async () => {
      try {
        const r = await jointPut(token, url, day, JSON.parse(JSON.stringify(item)))
        pending--
        if (!pending) replace(day, r.items)
      } catch (e) {
        pending--
        error = message(e)
        await refresh(true)
        error = message(e)
      }
    })
  }

  onMount(() => {
    void refresh()
    const tick = () => document.visibilityState === 'visible' && refresh()
    const timer = setInterval(tick, POLL)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  })
</script>

<main class="jg">
  <div class="wrap">
    <div class="top">
      <b>{tt('Спільні')}</b>
      <span aria-live="polite">{pending ? tt('Зберігається…') : ''}</span>
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    {#if !loaded && !error}
      <p class="st">{tt('Завантаження…')}</p>
    {:else if loaded && !gone}
      <JointView {days} recipes={shown} {names} me="g" {put} />
    {/if}
  </div>
</main>

<style>
  .jg {
    position: fixed;
    inset: 0;
    overflow-y: auto;
    background: var(--bg);
    padding: calc(14px + env(safe-area-inset-top, 0px)) 14px calc(48px + env(safe-area-inset-bottom, 0px));
  }
  .wrap {
    max-width: 920px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 13px;
    color: var(--ink2);
  }
  .err {
    color: var(--dg);
    font-size: 14px;
    margin: 0;
  }
  .st {
    color: var(--ink2);
  }
</style>
