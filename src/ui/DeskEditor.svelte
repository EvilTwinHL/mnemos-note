<script lang="ts">
  import { tt } from '../core/i18n'
  import {
    bold,
    bulletList,
    checkList,
    copySelection,
    cutSelection,
    getEditorApi,
    heading1,
    heading2,
    inlineCode,
    insertLink,
    insertTable,
    italic,
    pasteClipboard,
    redoEdit,
    strike,
    undoEdit,
  } from '../core/editing.svelte'
  import { pickFiles, pickImages } from '../core/files'
  import { lockItems, noteMenuItems, saveMenuItems, safely } from '../core/menus'
  import { isLockedNote } from '../core/lock.svelte'
  import { registry } from '../core/modules.svelte'
  import { app, menuAt, noteTitle, updateNote, type MenuItem } from '../core/store.svelte'
  import type { Note } from '../core/types'
  import EditorBody from './EditorBody.svelte'
  import Icon from './Icon.svelte'

  const note = $derived(app.notes.find((n) => n.id === app.selectedId))
  /** Замок: без пароля одразу відкриває вікно, із паролем показує меню (заблокувати, зняти) */
  function lockClick(n: Note, el: HTMLElement) {
    if (!isLockedNote(n)) app.lockFor = n.id
    else menuAt(el, lockItems(n), { align: 'right' })
  }
  const readonly = $derived(app.preview || note?.deletedAt != null)
  const narrow = $derived(app.details)
  const statusLine = $derived(note ? registry.status.map((s) => s.text(note)).join(' · ') : '')
  // У слоті «Панель» видно до двох кнопок модулів, решта в меню «…»
  const shown = $derived(registry.toolbar.slice(0, 2))
  const overflow = $derived(registry.toolbar.slice(2))

  const keep = (e: Event) => e.preventDefault()

  // Панель редагування розбита на групи. Коли всі групи не вміщуються, вони діляться на сторінки,
  // а стрілки перегортають їх цілими групами (як у Word на вузькому вікні)
  const GROUPS = { history: 0, clip: 1, fmt: 2, block: 3, mods: 4 }
  let btW = $state(0)
  let chipW = $state(0)
  let page = $state(0)
  const chipOn = $derived(!!statusLine && !narrow && btW > 1200)
  const avail = $derived(btW - (chipOn ? chipW + 12 : 0) - 4)
  const counts = $derived([2, 0, 4, 12, shown.length]) // група 1 (буфер обміну) прибрана: є Ctrl+X/C/V і правий клік
  const groupW = (n: number) => n * 38 - 2
  /** Номери груп, які зараз є (без порожніх) */
  const present = $derived(counts.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0))
  const fullW = $derived(present.reduce((s, i) => s + groupW(counts[i]), 0) + (present.length - 1) * 13 + 16)
  const paged = $derived(btW > 0 && fullW > avail)
  const pages = $derived.by(() => {
    if (!paged) return [present]
    // Місце під групи: без відступів і двох стрілок
    const room = avail - 16 - 2 * 38
    const out: number[][] = []
    let cur: number[] = []
    let used = 0
    for (const i of present) {
      const w = groupW(counts[i]) + (cur.length ? 13 : 0)
      if (cur.length && used + w > room) {
        out.push(cur)
        cur = []
        used = 0
      }
      used += groupW(counts[i]) + (cur.length ? 13 : 0)
      cur.push(i)
    }
    if (cur.length) out.push(cur)
    return out
  })
  const cur = $derived(Math.min(page, pages.length - 1))

  function moreItems(): MenuItem[] {
    if (!note) return []
    const items: MenuItem[] = []
    for (const b of overflow) items.push({ label: b.title, icon: b.icon, tag: tt('Модуль'), run: () => safely(() => b.run(getEditorApi())) })
    if (items.length) items.push({ sep: true })
    return [...items, ...noteMenuItems(note)]
  }
</script>

{#snippet group(g: number)}
  {#if g === GROUPS.history}
    <button class="tbb" aria-label={tt('Скасувати')} onpointerdown={keep} onclick={undoEdit}><Icon name="undo" size={17} /></button>
    <button class="tbb" aria-label={tt('Повторити')} onpointerdown={keep} onclick={redoEdit}><Icon name="redo" size={17} /></button>
  {:else if g === GROUPS.fmt}
    <button class="tbb" aria-label={tt('Жирний')} onpointerdown={keep} onclick={bold}><Icon name="bold" size={17} /></button>
    <button class="tbb" aria-label={tt('Курсив')} onpointerdown={keep} onclick={italic}><Icon name="italic" size={17} /></button>
    <button class="tbb" aria-label={tt('Закреслений')} onpointerdown={keep} onclick={strike}><Icon name="strike" size={17} /></button>
    <button class="tbb" aria-label={tt('Код')} onpointerdown={keep} onclick={inlineCode}><Icon name="code" size={17} /></button>
  {:else if g === GROUPS.block}
    <button class="tbb tx" aria-label={tt('Заголовок 1')} onpointerdown={keep} onclick={heading1}>H1</button>
    <button class="tbb tx" aria-label={tt('Заголовок 2')} onpointerdown={keep} onclick={heading2}>H2</button>
    <button class="tbb" aria-label={tt('Список')} onpointerdown={keep} onclick={bulletList}><Icon name="list" size={17} /></button>
    <button class="tbb" aria-label={tt('Чекліст')} onpointerdown={keep} onclick={checkList}><Icon name="check" size={17} /></button>
    <button class="tbb" aria-label={tt('Посилання')} onpointerdown={keep} onclick={insertLink}><Icon name="link" size={17} /></button>
    <button class="tbb" aria-label={tt('Посилання на нотатку (Ctrl+Shift+L)')} title={tt('Посилання на нотатку (Ctrl+Shift+L)')} onpointerdown={keep} onclick={() => (app.linkPicker = true)}><Icon name="linknote" size={17} /></button>
    <button class="tbb" aria-label={tt('Картинка')} onpointerdown={keep} onclick={pickImages}><Icon name="image" size={17} /></button>
    <button class="tbb" aria-label={tt('Сканувати документ')} title={tt('Сканувати документ')} onpointerdown={keep} onclick={() => (app.scanFor = app.selectedId)}><Icon name="scan" size={17} /></button>
    <button class="tbb" aria-label={tt('Прикріпити файл')} title={tt('Прикріпити файл (до 1 МБ)')} onpointerdown={keep} onclick={pickFiles}><Icon name="clip" size={17} /></button>
    <button class="tbb" aria-label={tt('Аудіозапис')} title={tt('Аудіозапис')} onpointerdown={keep} onclick={() => (app.recordFor = app.selectedId)}><Icon name="mic" size={17} /></button>
    <button class="tbb" aria-label={tt('Таблиця')} onpointerdown={keep} onclick={insertTable}><Icon name="table" size={17} /></button>
    <button class="tbb" aria-label={tt('Смайли')} onpointerdown={keep} onclick={() => (app.emojiOpen = !app.emojiOpen)}><Icon name="smile" size={17} /></button>
  {:else}
    {#each shown as b (b.moduleId + b.id)}
      <button class="tbb mdl" aria-label={b.title} title={b.title} onpointerdown={keep} onclick={() => safely(() => b.run(getEditorApi()))}>
        <Icon name={b.icon} size={17} />
      </button>
    {/each}
  {/if}
{/snippet}

<main class="mn">
  <div class="tp">
    <h1 class="ttl"><span>{note ? noteTitle(note) : tt('Оберіть або створіть нотатку')}</span></h1>
    {#if note}
      <div class="cl">
        {#if note.deletedAt === null}
          <button class="rb ex" class:on={note.fav} aria-label={note.fav ? tt('Прибрати з улюблених') : tt('В улюблені')} title={note.fav ? tt('Прибрати з улюблених') : tt('В улюблені')} aria-pressed={!!note.fav} onclick={() => updateNote(note.id, { fav: !note.fav })}><Icon name="star" size={17} /></button>
          <button class="rb ex" class:on={note.pinned} aria-label={note.pinned ? tt('Відкріпити') : tt('Закріпити')} title={note.pinned ? tt('Відкріпити від верху списку (Ctrl+Shift+P)') : tt('Закріпити зверху списку (Ctrl+Shift+P)')} aria-pressed={note.pinned} onclick={() => updateNote(note.id, { pinned: !note.pinned })}><Icon name="pin" size={17} /></button>
          <button class="rb ex" aria-label={tt('Нагадати')} title={tt('Нагадати')} onclick={() => (app.remindFor = note.id)}><Icon name="bell" size={17} /></button>
          {#if !isLockedNote(note)}
            <button class="rb ex" aria-label={tt('Поділитися посиланням')} title={tt('Поділитися посиланням')} onclick={() => (app.shareFor = note.id)}><Icon name="send" size={17} /></button>
          {/if}
          <button class="rb ex" aria-label={tt('Попередні версії')} title={tt('Попередні версії')} onclick={() => (app.versionsFor = note.id)}><Icon name="restore" size={17} /></button>
          <button class="rb ex" class:on={isLockedNote(note)} aria-label={tt('Пароль')} title={isLockedNote(note) ? tt('Захищено паролем') : tt('Захистити паролем')} onclick={(e) => lockClick(note, e.currentTarget)}><Icon name="lock" size={17} /></button>
          <span class="vr"></span>
        {/if}
        {#if narrow}
          <button class="rb mk" aria-label={tt('Експорт')} title={tt('Експорт')} onclick={(e) => menuAt(e.currentTarget, saveMenuItems(note), { align: 'right' })}><Icon name="save" size={17} /></button>
        {:else}
          <button class="sv" onclick={(e) => menuAt(e.currentTarget, saveMenuItems(note), { align: 'right' })}>
            <Icon name="save" size={16} /><span class="lbl">{tt('Експорт')}</span><Icon name="chev-d" size={13} />
          </button>
        {/if}
        <button class="rb" class:on={app.preview} aria-label={tt('Режим перегляду')} onclick={() => (app.preview = !app.preview)}><Icon name="eye" size={17} /></button>
        <button class="rb" class:on={app.details} aria-label={tt('Відомості')} onclick={() => (app.details = !app.details)}><Icon name="panel" size={17} /></button>
        <button class="rb" aria-label={tt('Ще')} onclick={(e) => menuAt(e.currentTarget, moreItems(), { align: 'right' })}><Icon name="more" size={17} /></button>
      </div>
    {/if}
  </div>

  <EditorBody />

  {#if note}
    <div class="bt" bind:clientWidth={btW}>
      {#if !readonly}
        <div class="tbar island glass" role="toolbar" aria-label={tt('Панель редагування')}>
          {#if paged}
            <button class="tbb pg" aria-label={tt('Попередні інструменти')} disabled={cur === 0} onpointerdown={keep} onclick={() => (page = cur - 1)}><Icon name="chev-l" size={16} /></button>
          {/if}
          {#each pages[cur] ?? [] as g, k (g)}
            {#if k > 0}<span class="vr"></span>{/if}
            {@render group(g)}
          {/each}
          {#if paged}
            <button class="tbb pg" aria-label={tt('Наступні інструменти')} disabled={cur >= pages.length - 1} onpointerdown={keep} onclick={() => (page = cur + 1)}><Icon name="chev-r" size={16} /></button>
          {/if}
        </div>
      {:else if app.preview}
        <button class="tbar island glass ed" onclick={() => (app.preview = false)}><Icon name="pencil" size={16} />{tt('Редагувати')}</button>
      {/if}
      {#if chipOn}
        <span class="sch island glass" bind:clientWidth={chipW}><Icon name="count" size={15} />{statusLine}</span>
      {/if}
    </div>
  {/if}</main>

<style>
  .mn {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    container-type: inline-size;
    position: relative;
    /* Сторінка нотатки тягнеться до самих країв вікна: текст і розмиття не мають рамки */
    margin: calc(-1 * var(--pad, 0px));
  }
  /* Текст прокручується на всю висоту, під обома панелями */
  .mn :global(.eb) {
    padding-top: calc(48px + var(--pad, 0px));
    padding-bottom: calc(84px + var(--pad, 0px));
    --sb-top: calc(50px + var(--pad, 0px));
    --sb-bottom: calc(68px + var(--pad, 0px));
  }
  /* Мало місця: «Експорт» стає значком, вкладки отримують решту ширини */
  @container (max-width: 640px) {
    .sv .lbl {
      display: none;
    }
    .sv {
      padding: 0 12px;
    }
    .cl {
      gap: 6px;
    }
    .tp {
      gap: 8px;
    }
  }
  .tp {
    position: absolute;
    top: var(--pad, 0px);
    left: var(--pad, 0px);
    right: var(--pad, 0px);
    z-index: 4;
    pointer-events: none;
    height: 38px;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .ttl {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding: 0 6px;
    font-size: 17px;
    font-weight: 700;
    display: flex;
  }
  /* Легке розмиття під назвою та кнопками: найсильніше вгорі й плавно сходить нанівець */
  .tp::before {
    content: '';
    position: absolute;
    top: calc(-1 * var(--pad, 0px));
    left: calc(-1 * var(--pad, 0px));
    right: calc(-1 * var(--pad, 0px));
    height: calc(64px + var(--pad, 0px));
    z-index: -1;
    background: linear-gradient(color-mix(in srgb, var(--bg) 70%, transparent), color-mix(in srgb, var(--bg) 36%, transparent) 55%, transparent);
    -webkit-backdrop-filter: blur(4px);
    backdrop-filter: blur(4px);
    -webkit-mask-image: linear-gradient(#000 50%, transparent);
    mask-image: linear-gradient(#000 50%, transparent);
    pointer-events: none;
  }
  .ttl span {
    pointer-events: auto;
    max-width: 100%;
    padding: 6px 6px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cl .vr {
    margin: 0 2px;
  }
  .cl .ex.on {
    background: var(--mk);
    color: var(--onmk);
  }
  @container (max-width: 760px) {
    .cl .ex,
    .cl .vr {
      display: none;
    }
  }
  .cl {
    pointer-events: auto;
    display: flex;
    gap: 8px;
    align-items: center;
    flex: none;
  }
  .cl .rb {
    background: color-mix(in srgb, var(--fl) 78%, transparent);
    -webkit-backdrop-filter: blur(18px) saturate(1.6);
    backdrop-filter: blur(18px) saturate(1.6);
  }
  .cl .rb.on {
    background: var(--inv);
  }
  .sv {
    height: 30px;
    padding: 0 16px 0 12px;
    border-radius: 8px;
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
    font-weight: 600;
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .cl .rb {
    width: 40px;
    height: 30px;
    border-radius: 8px;
  }
  .bt {
    position: absolute;
    left: var(--pad, 0px);
    right: var(--pad, 0px);
    bottom: calc(var(--pad, 0px) + 4px);
    z-index: 4;
    pointer-events: none;
    height: 52px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-width: 0;
  }
  .bt > * {
    pointer-events: auto;
  }
  .bt .tbb:hover,
  .bt .tbb.mdl {
    background: var(--segbg);
  }
  .bt .tbar,
  .bt .sch {
    background: var(--bar);
    box-shadow: var(--sh3);
    border-color: transparent;
  }
  .tbar {
    min-width: 0;
    max-width: 100%;
    height: 38px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 8px;
  }
  .tbar.ed {
    gap: 8px;
    padding: 0 18px;
    font-weight: 600;
  }
  .tbb {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .tbb:hover {
    background: var(--hv);
  }
  .tbb.pg {
    color: var(--ink2);
  }
  .tbb.pg:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .tbb.pg:disabled:hover {
    background: none;
  }
  .tbb.tx {
    font-size: 13px;
    font-weight: 700;
  }
  .tbb.mdl {
    background: var(--mk);
    color: var(--onmk);
  }
  .vr {
    width: 1px;
    height: 20px;
    background: var(--bd);
    margin: 0 6px;
    flex: none;
  }
  .sch {
    height: 28px;
    padding: 0 14px 0 12px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    line-height: 16px;
    white-space: nowrap;
    flex: none;
  }
</style>
