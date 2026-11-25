<script lang="ts">
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import { HUES, hueFor } from '../core/hues'
  import { ensureLucide, loadEmoji, lucideIcons, type EmojiGroup } from '../core/iconset.svelte'
  import { app, renameCollection, setCollectionColor, setCollectionIcon, updateNote } from '../core/store.svelte'
  import { isSystemCollection } from '../core/types'
  import CollIcon from './CollIcon.svelte'
  import Icon from './Icon.svelte'

  // Значок і колір теки: емодзі (кольорові) або монохромні значки в кольорі теки; пошук за назвою.
  // Те саме вікно править і теку (назва, колір, значок), і значок нотатки (note:id)
  const noteId = $derived(app.iconPicker?.startsWith('note:') ? app.iconPicker.slice(5) : null)
  const note = $derived(noteId ? app.notes.find((n) => n.id === noteId) : undefined)
  const col = $derived(noteId ? undefined : app.collections.find((c) => c.id === app.iconPicker))
  const cur = $derived(note ? (note.icon ?? '') : (col?.icon ?? ''))
  const close = () => {
    app.iconPicker = null
    app.iconPickerNew = false
  }
  let nameInput: HTMLInputElement | undefined = $state()
  let tab = $state<'emoji' | 'icons'>('emoji')
  let q = $state('')
  let all = $state(false)
  let groups = $state<EmojiGroup[]>([])
  let input: HTMLInputElement | undefined = $state()

  onMount(() => {
    if (app.iconPickerNew && nameInput) {
      nameInput.focus()
      nameInput.select()
    } else input?.focus()
    void loadEmoji().then((g) => (groups = g))
    void ensureLucide()
    if (cur.startsWith('l:')) tab = 'icons'
  })

  const POPULAR = 'Folder FolderOpen Home Briefcase Book BookOpen Library Music Star Heart Lightbulb Calendar Clock Camera Image Film Gamepad2 Code Terminal Globe Map MapPin Plane Car Bike Train ShoppingCart ShoppingBag CreditCard Wallet Coffee Utensils Apple Carrot Leaf Flower Sprout Sun Moon Cloud Flame Zap Droplet Dumbbell Stethoscope Pill HeartPulse GraduationCap School Palette Brush PenTool Pencil FileText Files Archive Inbox Mail Phone MessageCircle Users User Baby PawPrint Dog Cat Gift Trophy Target Flag Bookmark Tag Lock Key Shield Wrench Hammer Settings Cpu Database Server Wifi Mic Headphones Guitar Piano Drama Sparkles Rocket Anchor Mountain Trees Tent Newspaper Languages Calculator ChartBar Receipt PiggyBank Handshake Building Hospital Church Landmark Sofa Bed Shirt Scissors Hourglass Puzzle Dices Smile'.split(' ')
  const low = $derived(q.trim().toLowerCase())
  const emojiShown = $derived(
    groups
      .map((g) => ({ name: g.name, items: g.items.filter(([e, k]) => !low || k.includes(low) || e === low) }))
      .filter((g) => g.items.length),
  )
  // Значки Lucide мають і псевдоніми (однакові значки під різними назвами): лишаємо по одному
  const names = $derived.by(() => {
    const set = lucideIcons()
    if (!set) return []
    const seen = new Set<unknown>()
    const out: string[] = []
    // Спершу ходові значки, далі всі решта за абеткою
    for (const n of [...POPULAR, ...Object.keys(set)]) {
      if (!set[n] || seen.has(set[n])) continue
      seen.add(set[n])
      out.push(n)
    }
    return out
  })
  const iconsShown = $derived.by(() => {
    const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
    const list = low ? names.filter((n) => kebab(n).includes(low) || n.toLowerCase().includes(low)) : names
    return !low && !all ? list.slice(0, 240) : list
  })
  const set = (icon: string) => {
    if (note) updateNote(note.id, { icon })
    else if (col) setCollectionIcon(col.id, icon)
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close()
  }
</script>

<svelte:window onkeydown={onKey} />
<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
{#if col || note}
  <div class="dlg box" role="dialog" aria-modal="true" aria-label={note ? tt('Значок нотатки') : tt('Редагувати теку')}>
    <div class="hd">
      {#if note}
        <span class="pv"><CollIcon col={{ icon: note.icon }} size={26} /></span>
        <b class="nt">{tt('Значок нотатки: {n}', { n: note.title.trim() || tt('Без назви') })}</b>
      {:else if col}
      <span class="pv" style="color:{hueFor(col.color, app.dark)}"><CollIcon {col} size={26} /></span>
      <input
        class="nm"
        bind:this={nameInput}
        value={col.name}
        readonly={isSystemCollection(col.id)}
        placeholder={tt('Назва теки')}
        aria-label={tt('Назва теки')}
        oninput={(e) => renameCollection(col.id, e.currentTarget.value)}
        onkeydown={(e) => e.key === 'Enter' && close()}
      />
      {/if}
      <button class="ok" onclick={close}>{tt('Готово')}</button>
    </div>

    {#if col}
    <div class="cols" role="group" aria-label={tt('Колір')}>
      <button class="sw def" class:on={!col.color} aria-label={tt('Стандартний колір')} onclick={() => setCollectionColor(col.id, '')}><Icon name="folder" size={14} /></button>
      {#each HUES as h (h.light)}
        <button class="sw" class:on={col.color?.toLowerCase() === h.light.toLowerCase()} style="background:{hueFor(h.light, app.dark)}" aria-label={h.name} title={h.name} onclick={() => setCollectionColor(col.id, h.light)}></button>
      {/each}
    </div>
    {/if}

    <div class="sr">
      <Icon name="search" size={18} />
      <input bind:this={input} bind:value={q} placeholder={tab === 'emoji' ? tt('Пошук емодзі: ноти, дім, робота…') : tt('Пошук значка англійською: music, home, book…')} aria-label={tt('Пошук значка')} />
    </div>
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={tab === 'emoji'} class:on={tab === 'emoji'} onclick={() => (tab = 'emoji')}>{tt('Емодзі')}</button>
      <button role="tab" aria-selected={tab === 'icons'} class:on={tab === 'icons'} onclick={() => (tab = 'icons')}>{tt('Значки')}</button>
      <span class="sp"></span>
      {#if cur}<button class="rm" onclick={() => set('')}>{tt('Прибрати значок')}</button>{/if}
    </div>

    <div class="body">
      {#if tab === 'emoji'}
        {#each emojiShown as g (g.name)}
          <h4>{g.name}</h4>
          <div class="grid">
            {#each g.items as [e] (e)}
              <button class="cell" class:on={cur === e} onclick={() => set(e)}>{e}</button>
            {/each}
          </div>
        {:else}
          <p class="none">{groups.length ? tt('Нічого не знайдено') : tt('Завантаження…')}</p>
        {/each}
      {:else}
        <div class="grid" style="color:{col ? hueFor(col.color, app.dark) : 'var(--ink)'}">
          {#each iconsShown as n (n)}
            <button class="cell mono" class:on={cur === 'l:' + n} title={n} onclick={() => set('l:' + n)}><CollIcon col={{ icon: 'l:' + n }} size={22} /></button>
          {/each}
        </div>
        {#if !iconsShown.length}<p class="none">{names.length ? tt('Нічого не знайдено') : tt('Завантаження…')}</p>{/if}
        {#if !low && !all && names.length > 240}<button class="more" onclick={() => (all = true)}>{tt('Показати всі {length}', { length: names.length })}</button>{/if}
      {/if}
    </div>
  </div>
{/if}

<style>
  .box {
    position: fixed;
    z-index: 61;
    inset: 0;
    margin: auto;
    width: min(520px, calc(100vw - 24px));
    height: min(680px, calc(100% - 48px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 12px 8px 18px;
  }
  .nt {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nm {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 15px;
    font-weight: 600;
  }
  .pv {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .ok {
    height: 32px;
    padding: 0 14px;
    border-radius: 16px;
    background: var(--inv);
    color: var(--oninv);
    font-weight: 600;
    font-size: 13px;
  }
  .cols {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 4px 18px 10px;
  }
  .sw {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2px solid transparent;
    background-clip: padding-box;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.25);
  }
  .sw.def {
    background: var(--fl2);
  }
  .sw.on {
    border-color: var(--ink);
    box-shadow: 0 0 0 1px var(--bg) inset;
  }
  .sr {
    margin: 0 14px 6px;
    height: 36px;
    border-radius: 18px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    color: var(--ink2);
    flex: none;
  }
  .sr input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    font-size: 14px;
    color: var(--ink);
  }
  .tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 14px 6px;
    border-bottom: 1px solid var(--bd);
  }
  .tabs button {
    height: 30px;
    padding: 0 12px;
    border-radius: 15px;
    font-size: 13px;
    color: var(--ink2);
  }
  .tabs button.on {
    background: var(--hv);
    color: var(--ink);
    font-weight: 500;
  }
  .tabs .sp {
    flex: 1;
  }
  .tabs .rm {
    color: var(--dg);
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 4px 10px 12px;
  }
  h4 {
    margin: 12px 8px 4px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
    gap: 2px;
  }
  .cell {
    height: 38px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    line-height: 1;
    font-family: 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;
    content-visibility: auto;
  }
  .cell:hover {
    background: var(--hv);
  }
  .cell.on {
    background: var(--hv);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .more {
    background: var(--cbtn);
  }
  .more {
    display: block;
    margin: 10px auto 0;
    height: 32px;
    padding: 0 16px;
    border-radius: 16px;
    border: 1px solid var(--cbd);
    font-size: 13px;
  }
  .none {
    padding: 24px;
    text-align: center;
    color: var(--ink2);
    font-size: 14px;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .nm {
    height: 30px;
    font-size: 13.5px;
  }
  :global(.desk) .pv {
    height: 30px;
    width: 30px;
    border-radius: 8px;
  }
  :global(.desk) .ok {
    height: 28px;
    border-radius: 8px;
  }
  :global(.desk) .sr {
    height: 28px;
    border-radius: 8px;
  }
  :global(.desk) .cell {
    height: 30px;
    font-size: 17px;
  }
  :global(.desk) .more {
    height: 28px;
    border-radius: 8px;
  }
</style>
