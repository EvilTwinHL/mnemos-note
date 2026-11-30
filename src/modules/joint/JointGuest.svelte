<script lang="ts">
  // Сторінка за постійним посиланням #joint=КОД: без входу. Записи на пристрої не зберігаються:
  // кожна зміна йде на сервер, а чужі зміни підтягуються, поки сторінка відкрита.
  import { onMount, untrack } from 'svelte'
  import { listOf, type Item, type Names, type Place } from '../../core/joint'
  import { applyWebUpdate, startWebUpdateChecks, webUpdate } from '../../core/webupdate.svelte'
  import { jointFileGet, jointFilePut, jointGet, jointPut } from '../../core/sync.svelte'
  import { jointFiles } from './files'
  import JointView from './JointView.svelte'
  import { applyTheme, prefs } from './prefs.svelte'
  import { jt } from './words'

  let { token, url }: { token: string; url: string } = $props()

  // Сторінка гостя: мова й тема з її власних налаштувань
  prefs.guest = true
  applyTheme()

  const files = jointFiles(
    (id, mime, data) => jointFilePut(untrack(() => token), untrack(() => url), id, mime, data),
    (id) => jointFileGet(untrack(() => token), untrack(() => url), id),
  )
  let notice = $state('')
  let noticeTimer: ReturnType<typeof setTimeout> | undefined
  function notify(message: string) {
    notice = message
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => (notice = ''), 3000)
  }

  const POLL = 10_000
  let days = $state.raw<Record<string, Item[]>>({})
  let recipes = $state.raw<Item[]>([])
  let names = $state.raw<Names | null>(null)
  let cities = $state.raw<Place[]>([])
  let since = 0
  let loaded = $state(false)
  let error = $state('')
  /** Посилання вимкнули */
  let gone = $state(false)
  let pending = $state(0)
  let queue: Promise<unknown> = Promise.resolve()

  const shown = $derived(listOf(recipes, 'recipe'))
  /** 404 і 410: посилання вимкнули; решта: немає зв'язку чи сервер не прийняв */
  const lost = (e: unknown) => [404, 410].includes((e as { status?: number }).status ?? 0)
  const message = (e: unknown) => (lost(e) ? jt('gone') : jt('failed'))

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
      cities = r.cities ?? []
    } catch (e) {
      error = message(e)
      if (lost(e)) gone = true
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
    // Вийшла нова версія сторінки: пропонуємо оновити
    const stopUpdates = startWebUpdateChecks()
    const tick = () => document.visibilityState === 'visible' && refresh()
    const timer = setInterval(tick, POLL)
    document.addEventListener('visibilitychange', tick)
    return () => {
      stopUpdates()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  })
</script>

<main class="jg">
  <div class="wrap">
    <div class="top">
      <b>{jt('shared')}</b>
      <span aria-live="polite">{pending ? jt('saving') : notice}</span>
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
    {#if !loaded && !error}
      <p class="st">{jt('loading')}</p>
    {:else if loaded && !gone}
      <JointView {days} recipes={shown} {names} me="g" {put} {files} {notify} shared={cities} />
    {/if}
  </div>

  {#if webUpdate.available && !webUpdate.dismissed}
    <div class="jx upd" role="status">
      <b>{jt('newVersion')}{webUpdate.version ? ` ${webUpdate.version}` : ''}</b>
      <button class="btn" onclick={() => (webUpdate.dismissed = true)}>{jt('later')}</button>
      <button class="pr" onclick={applyWebUpdate}>{jt('update')}</button>
    </div>
  {/if}
</main>

<style>
  .upd {
    position: fixed;
    z-index: 60;
    left: 12px;
    right: 12px;
    bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    max-width: 460px;
    margin: 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px;
    border-radius: 18px;
    border: 1px solid var(--bd);
    background: var(--fl);
    box-shadow: var(--sh2);
  }
  .upd b {
    flex: 1;
    min-width: 160px;
    font-size: 14px;
  }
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
