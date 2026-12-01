<script lang="ts">
  // Вікно запису: справа, покупка, запис, страва чи рецепт
  import { untrack } from 'svelte'
  import { MORE_MAX, PHOTOS_MAX, TEXT_MAX, type Item } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import EmojiPick from './EmojiPick.svelte'
  import type { JointFiles } from './files'
  import Photo from './Photo.svelte'
  import RichText from './RichText.svelte'
  import { addDays, isoOf, nextDays, parseIso } from './events'
  import Sheet from './Sheet.svelte'
  import { jt } from './words'

  let {
    item,
    isNew,
    files,
    save,
    remove,
    close,
    day,
    history,
    move,
    copy,
  }: {
    item: Item
    isNew: boolean
    files: JointFiles
    /** again: лишити вікно відкритим для наступного запису */
    save: (item: Item, again: boolean) => void
    remove: () => void
    close: () => void
    /** День запису; без нього (рецепт) переносити нікуди */
    day: string | null
    /** Хто що робив із записом і коли */
    history: string[]
    move: (item: Item, to: string) => void
    /** Копії на вказані дні: невиконані, з тим самим текстом */
    copy: (item: Item, to: string[]) => void
  } = $props()

  let moving = $state(false)
  const today = isoOf(new Date())
  const next = $derived(day ? isoOf(addDays(parseIso(day), 1)) : '')
  let target = $state('')
  let copying = $state(false)
  let span = $state(3)
  let copyDate = $state('')
  let workdays = $state(false)
  const canCopy = $derived(item.kind === 'task' || item.kind === 'shop' || item.kind === 'menu')

  const start = untrack(() => item)
  let text = $state(start.text)
  let alt = $state(start.alt ?? '')
  let more = $state(start.more ?? '')
  let emoji = $state(start.emoji ?? '')
  let imgs = $state<string[]>([...(start.imgs ?? [])])
  let sure = $state(false)
  let busy = $state(false)
  let error = $state('')
  /** Редактор створюється наново після «Додати ще» */
  let round = $state(0)

  const dish = $derived(item.kind === 'menu' || item.kind === 'recipe')
  const title = $derived(jt(item.kind === 'menu' ? 'dish' : item.kind === 'recipe' ? 'recipe' : item.kind === 'shop' ? 'item' : item.kind === 'note' ? 'note' : 'task'))

  const edited = (): Item => ({ ...item, text: text.trim(), alt: alt.trim() || undefined, more: more.trim() || undefined, emoji: emoji || undefined, imgs: imgs.length ? [...imgs] : undefined })

  function submit(again: boolean) {
    if (!text.trim() || busy) return
    save(edited(), again)
    if (!again) return
    text = ''
    alt = ''
    more = ''
    emoji = ''
    imgs = []
    round++
  }

  function copyOne() {
    if (!copyDate || copyDate === day || !text.trim()) return
    copy(edited(), [copyDate])
  }
  function doCopy() {
    if (!day || !text.trim()) return
    copy(edited(), nextDays(day, Math.min(Math.max(1, Math.floor(span) || 1), 60), workdays))
  }

  async function addPhotos(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget
    const chosen = [...(input.files ?? [])].slice(0, PHOTOS_MAX - imgs.length)
    input.value = ''
    busy = true
    error = ''
    try {
      for (const f of chosen) imgs.push(await files.upload(f))
    } catch {
      error = jt('photoFail')
    } finally {
      busy = false
    }
  }
</script>

<Sheet {title} {close}>
  <div class="line head">
    <EmojiPick value={emoji} onchange={(v) => (emoji = v)} />
    {#if item.kind === 'note'}
      <textarea class="grow" bind:value={text} rows="4" maxlength={MORE_MAX} placeholder={jt('note')} aria-label={jt('note')}></textarea>
    {:else}
      <input class="grow" bind:value={text} maxlength={TEXT_MAX} placeholder={jt('title')} aria-label={jt('title')} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), submit(false))} />
    {/if}
  </div>

  {#if item.kind === 'note'}
    <textarea class="alt" bind:value={alt} rows="3" maxlength={MORE_MAX} placeholder={jt('second')} aria-label={jt('second')}></textarea>
  {:else}
    <input class="alt" bind:value={alt} maxlength={TEXT_MAX} placeholder={jt('second')} aria-label={jt('second')} />
  {/if}

  {#if dish}
    {#key round}<RichText value={more} onchange={(v) => (more = v)} label={jt('recipeText')} />{/key}
    {#if imgs.length}
      <div class="photos">
        {#each imgs as id (id)}
          <div>
            <Photo {id} {files} small />
            <button type="button" class="btn sqr drop" aria-label={jt('removePhoto')} onclick={() => (imgs = imgs.filter((x) => x !== id))}><Icon name="close" size={14} /></button>
          </div>
        {/each}
      </div>
    {/if}
    {#if imgs.length < PHOTOS_MAX}
      <label class="btn file">
        <Icon name="image" size={18} />{busy ? jt('uploading') : jt('photo')}
        <input type="file" accept="image/*" multiple onchange={addPhotos} disabled={busy} />
      </label>
    {/if}
  {:else if item.kind !== 'note'}
    <textarea bind:value={more} rows="2" maxlength={MORE_MAX} placeholder={jt('details')} aria-label={jt('details')}></textarea>
  {/if}
  {#if error}<p class="err" role="alert">{error}</p>{/if}

  {#if !isNew && day}
    <button type="button" class="btn" class:on={moving} aria-expanded={moving} onclick={() => (moving = !moving)}><Icon name="calendar" size={18} />{jt('moveTo')}</button>
    {#if moving}
      <div class="chips">
        <button type="button" class="btn" disabled={!text.trim() || busy} onclick={() => move(edited(), next)}>{jt('toNext')}</button>
        {#if day !== today && next !== today}<button type="button" class="btn" disabled={!text.trim() || busy} onclick={() => move(edited(), today)}>{jt('toToday')}</button>{/if}
      </div>
      <div class="line">
        <input class="grow" type="date" bind:value={target} aria-label={jt('moveTo')} />
        <button type="button" class="btn" disabled={!target || target === day || !text.trim() || busy} onclick={() => move(edited(), target)}>{jt('moveBtn')}</button>
      </div>
    {/if}
    {#if canCopy}
      <button type="button" class="btn" class:on={copying} aria-expanded={copying} onclick={() => ((copying = !copying), (copyDate ||= isoOf(addDays(parseIso(day ?? ''), 1))))}><Icon name="copy" size={18} />{jt('copyTo')}</button>
      {#if copying}
        <div class="line">
          <input class="grow" type="date" bind:value={copyDate} aria-label={jt('copyOneDay')} />
          <button type="button" class="pr" disabled={!copyDate || copyDate === day || !text.trim() || busy} onclick={copyOne}>{jt('copyBtn')}</button>
        </div>
        <div class="lbl">{jt('copySeries')}
          <div class="chips">
            {#each [2, 3, 7, 14, 30] as n (n)}<button type="button" class="btn" class:on={span === n} onclick={() => (span = n)}>{n}</button>{/each}
            <input class="num" type="number" min="1" max="60" bind:value={span} aria-label={jt('copyFor')} />
          </div>
        </div>
        <label class="ck"><input type="checkbox" bind:checked={workdays} />{jt('copyWork')}</label>
        <button type="button" class="pr" disabled={!text.trim() || busy} onclick={doCopy}>{jt('copyBtn')} · {Math.min(Math.max(1, Math.floor(span) || 1), 60)}</button>
      {/if}
    {/if}
  {/if}

  {#if history.length > 1}
    <ul class="history">{#each history as line, i (i)}<li>{line}</li>{/each}</ul>
  {/if}

  {#snippet footer()}
    {#if !isNew}
      <button class="btn danger left" onclick={() => (sure ? remove() : (sure = true))}>{sure ? jt('delSure') : jt('del')}</button>
    {/if}
    <button class="btn" onclick={close}>{jt('cancel')}</button>
    {#if isNew && (item.kind === 'task' || item.kind === 'shop')}
      <button class="btn" disabled={!text.trim()} onclick={() => submit(true)}>{jt('addMore')}</button>
    {/if}
    <button class="pr" disabled={!text.trim() || busy} onclick={() => submit(false)}>{isNew ? jt('add') : jt('save')}</button>
  {/snippet}
</Sheet>

<style>
  .head {
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .photos {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .photos > div {
    position: relative;
  }
  .drop {
    position: absolute;
    top: 4px;
    right: 4px;
  }
  .file {
    align-self: flex-start;
    position: relative;
    cursor: pointer;
  }
  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .history {
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 12px;
    line-height: 18px;
    color: var(--ink2);
  }
  .num {
    width: 84px !important;
    flex: none;
    text-align: center;
  }
  .ck {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    flex: none;
    font-size: 15px;
  }
  .ck input {
    width: 22px;
    height: 22px;
    accent-color: var(--inv);
  }
  .left {
    margin-right: auto;
  }
  .err {
    color: var(--dg);
    margin: 0;
    font-size: 13px;
  }
</style>
