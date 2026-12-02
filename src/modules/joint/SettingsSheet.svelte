<script lang="ts">
  // Коліщатко: у людини за посиланням мова, тема й міста; у власника міста (мова й тема з налаштувань застосунку)
  import { searchCity, type City } from '../diary/weather.svelte'
  import { applyTheme, LANGUAGES, prefs, savePrefs, type JointTheme } from './prefs.svelte'
  import { askEnglish, cityName } from './cities.svelte'
  import { disableGuestPush, enableGuestPush, guestPush, guestPushSupported } from './guestpush.svelte'
  import Sheet from './Sheet.svelte'
  import { jt, type Word } from './words'

  let { cities, setCities, close }: { cities: City[]; setCities: (list: City[]) => void; close: () => void } = $props()
  $effect(() => cities.forEach(askEnglish))

  const THEMES: [JointTheme, Word][] = [['auto', 'tAuto'], ['light', 'tLight'], ['dark', 'tDark']]
  const change = () => {
    savePrefs()
    applyTheme()
  }

  let query = $state('')
  let found = $state.raw<City[] | null>(null)
  let searched = $state(false)

  async function search(e: Event) {
    e.preventDefault()
    if (!query.trim()) return
    found = await searchCity(query, 'en')
    searched = true
  }
  function pick(c: City) {
    setCities([...cities, c].slice(0, 2))
    found = null
    searched = false
    query = ''
  }
  function drop(i: number) {
    setCities(cities.filter((_, k) => k !== i))
  }
</script>

<Sheet title={jt('settings')} {close}>
  {#if prefs.guest}
    <div class="lbl">{jt('language')}
      <div class="chips">
        {#each LANGUAGES as l (l.key)}<button class="btn" class:on={prefs.lang === l.key} onclick={() => ((prefs.lang = l.key), change())}>{l.label}</button>{/each}
      </div>
    </div>
    <div class="lbl">{jt('theme')}
      <div class="chips">
        {#each THEMES as [v, w] (v)}<button class="btn" class:on={prefs.theme === v} onclick={() => ((prefs.theme = v), change())}>{jt(w)}</button>{/each}
      </div>
    </div>
    {#if guestPushSupported()}
      <div class="lbl">{jt('notifTitle')}
        {#if guestPush.on}
          <div class="line"><span class="grow">{jt('notifOn')}</span><button class="btn" onclick={disableGuestPush}>{jt('notifTurnOff')}</button></div>
        {:else}
          <button class="btn" disabled={guestPush.busy} onclick={enableGuestPush}>{jt('notifTurnOn')}</button>
          <p>{jt('notifHint')}</p>
        {/if}
        {#if guestPush.error}<p class="bad" role="alert">{guestPush.error}</p>{/if}
      </div>
    {/if}
  {/if}

  <div class="lbl">{jt('weather')}</div>
  {#if !prefs.guest || cities.length}<p>{jt('sharedCities')}</p>{/if}
  {#each cities as c, i (c.name + c.lat)}
    <div class="line city">
      <span class="grow">{i ? jt('city2') : jt('city1')}: <b>{cityName(c)}</b>{#if c.region}<small> · {c.region}</small>{/if}</span>
      <button class="btn" onclick={() => drop(i)}>{jt('remove')}</button>
    </div>
  {/each}
  {#if cities.length < 2}
    <form class="line" onsubmit={search}>
      <input class="grow" bind:value={query} placeholder={cities.length ? jt('city2') : jt('city1')} aria-label={jt('findCity')} />
      <button class="btn" type="submit" disabled={!query.trim()}>{jt('findCity')}</button>
    </form>
    {#each found ?? [] as c (c.name + c.lat + c.lon)}
      <button class="btn pick" onclick={() => pick(c)}>{c.name}<small>{c.region}</small></button>
    {:else}
      {#if searched}<p>{jt('noCity')}</p>{/if}
    {/each}
  {/if}

  {#snippet footer()}
    <button class="pr" onclick={close}>{jt('close')}</button>
  {/snippet}
</Sheet>

<style>
  .city {
    align-items: center;
  }
  small {
    color: var(--ink2);
    font-weight: 400;
  }
  .pick {
    justify-content: flex-start;
  }
  .bad {
    color: var(--dg);
  }
  p {
    margin: 0;
    font-size: 13px;
    color: var(--ink2);
  }
</style>
