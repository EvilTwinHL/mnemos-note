<script lang="ts">
  // Вікно запису: справа, покупка, запис, страва чи рецепт
  import { untrack } from 'svelte'
  import { MORE_MAX, PHOTOS_MAX, TEXT_MAX, type Item } from '../../core/joint'
  import Icon from '../../ui/Icon.svelte'
  import DayPicker from './DayPicker.svelte'
  import EmojiPick from './EmojiPick.svelte'
  import type { JointFiles } from './files'
  import Photo from './Photo.svelte'
  import RichText from './RichText.svelte'
  import { addDays, isoOf, nextDays, parseIso } from './events'
  import { locale } from './prefs.svelte'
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

  /** Перенесення й копіювання — окремі кроки того самого вікна: на них лише вибір дня */
  let step = $state<'edit' | 'move' | 'copy'>('edit')
  let picked = $state<string[]>([])
  const today = isoOf(new Date())
  const shifted = (n: number) => (day ? isoOf(addDays(parseIso(day), n)) : '')
  const canCopy = $derived(item.kind === 'task' || item.kind === 'shop' || item.kind === 'menu')
  const short = (d: string) => parseIso(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
  const same = (a: string[]) => a.length === picked.length && a.every((d, i) => d === picked[i])
  function open(next: 'move' | 'copy') {
    picked = []
    sure = false
    step = next
  }
  const quick = $derived.by((): { label: string; days: string[] }[] => {
    if (!day) return []
    const next = shifted(1)
    if (step === 'move') {
      const list = [{ label: jt('toNext'), days: [next] }]
      if (day !== today && next !== today) list.unshift({ label: jt('toToday'), days: [today] })
      list.push({ label: jt('inWeek'), days: [shifted(7)] })
      return list
    }
    return [
      { label: jt('nextOne'), days: [next] },
      { label: jt('week7'), days: nextDays(day, 7, false) },
      { label: jt('work5'), days: nextDays(day, 5, true) },
    ]
  })
  function confirm() {
    if (!picked.length || !text.trim() || busy) return
    if (step === 'move') move(edited(), picked[0])
    else copy(edited(), [...picked])
  }
  const heading = $derived(step === 'move' ? jt('moveTo') : step === 'copy' ? jt('copyTitle') : '')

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

<Sheet title={heading || title} close={() => (step === 'edit' ? close() : (step = 'edit'))}>
  {#if step !== 'edit'}
  <div class="step">
    <div class="what">
      <span class="em">{emoji || '•'}</span>
      <span class="txt">{text.trim()}</span>
    </div>
    <div class="chips">
      {#each quick as q (q.label)}<button type="button" class="btn" class:on={same(q.days)} aria-pressed={same(q.days)} onclick={() => (picked = [...q.days])}>{q.label}</button>{/each}
    </div>
    <DayPicker value={picked} from={day ?? ''} multi={step === 'copy'} onchange={(d) => (picked = d)} />
    <p class="hint" aria-live="polite">
      {#if !picked.length}{jt(step === 'copy' ? 'pickDays' : 'pickDay')}{:else}{picked.slice(0, 6).map(short).join(', ')}{picked.length > 6 ? ' …' : ''}{#if step === 'copy'}<button type="button" class="clear" onclick={() => (picked = [])}>{jt('clearSel')}</button>{/if}{/if}
    </p>
  </div>
  {:else}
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
    <div class="acts">
      <button type="button" class="btn" disabled={!text.trim() || busy} onclick={() => open('move')}><Icon name="move" size={17} />{jt('moveBtn')}</button>
      {#if canCopy}<button type="button" class="btn" disabled={!text.trim() || busy} onclick={() => open('copy')}><Icon name="copy" size={17} />{jt('copyShort')}</button>{/if}
    </div>
  {/if}

  {#if history.length > 1}
    <details class="history"><summary>{jt('hist')}</summary><ul>{#each history as line, i (i)}<li>{line}</li>{/each}</ul></details>
  {/if}
  {/if}

  {#snippet footer()}
    {#if step !== 'edit'}
      <button class="btn left" onclick={() => (step = 'edit')}><Icon name="chev-l" size={16} />{jt('back')}</button>
      <button class="pr" disabled={!picked.length || !text.trim() || busy} onclick={confirm}>
        {#if step === 'move'}{jt('moveBtn')}{picked.length ? ` · ${short(picked[0])}` : ''}{:else}{jt('copyShort')}{picked.length ? ` · ${picked.length}` : ''}{/if}
      </button>
    {:else}
    {#if !isNew}
      <button class="btn danger left" onclick={() => (sure ? remove() : (sure = true))}>{sure ? jt('delSure') : jt('del')}</button>
    {/if}
    <button class="btn" onclick={close}>{jt('cancel')}</button>
    {#if isNew && (item.kind === 'task' || item.kind === 'shop')}
      <button class="btn" disabled={!text.trim()} onclick={() => submit(true)}>{jt('addMore')}</button>
    {/if}
    <button class="pr" disabled={!text.trim() || busy} onclick={() => submit(false)}>{isNew ? jt('add') : jt('save')}</button>
    {/if}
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
  .acts {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 8px;
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: 14px;
    animation: step var(--slow) var(--ease);
  }
  @keyframes step {
    from {
      opacity: 0;
      transform: translateX(14px);
    }
  }
  .what {
    display: flex;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--fl2);
    overflow-wrap: anywhere;
  }
  .txt {
    min-width: 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .hint {
    margin: 0;
    min-height: 20px;
    font-size: 13px;
    color: var(--ink2);
    text-align: center;
  }
  .clear {
    margin-left: 10px;
    color: var(--accent);
    font-weight: 600;
  }
  summary {
    cursor: pointer;
    padding: 4px 0;
  }
  .history ul {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
  }
  .history {
    font-size: 12px;
    line-height: 18px;
    color: var(--ink2);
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
