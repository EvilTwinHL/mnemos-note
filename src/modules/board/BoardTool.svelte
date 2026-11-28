<script lang="ts">
  import { confirmBox, promptBox } from '../../core/ask.svelte'
  import { tt, LOCALE } from '../../core/i18n'
  import { onMount } from 'svelte'
  import { touchPref } from '../../core/prefs.svelte'
  import { remindOf } from '../../core/reminders'
  import {
    app,
    createCollection,
    createNote,
    deleteCollection,
    descendantIds,
    flatTree,
    noteTitle,
    peekNote,
    renameCollection,
    setNoteCollection,
    tagHue,
    updateNote,
  } from '../../core/store.svelte'
  import { isSystemCollection, TEMPLATES_ID, type Note } from '../../core/types'
  import Icon from '../../ui/Icon.svelte'

  // Дошка як у Trello. Дошка — це тека, картка — нотатка (відкривається в редакторі збоку).
  // Стовпці двох видів:
  //  • «Статуси»: стовпець зберігається в самій нотатці (meta.board.status), нотатка не змінює теки;
  //  • «Папки»: стовпці — підтеки дошки, перетягування переносить нотатку між ними.
  let { close }: { close: () => void } = $props()
  /* закриття інструмента робить оболонка */
  $effect(() => void close)

  interface Col {
    id: string
    title: string
  }
  interface BoardCfg {
    mode: 'status' | 'folders'
    cols: Col[]
  }
  const KEY = 'mynote.board'
  const DEFAULT_COLS = (): Col[] => [
    { id: 'todo', title: tt('До виконання') },
    { id: 'doing', title: tt('В роботі') },
    { id: 'done', title: tt('Готово') },
  ]

  let boardId = $state<string>('')
  let cfgs = $state<Record<string, BoardCfg>>({})
  let filter = $state('')
  let drag = $state<string | null>(null)
  let over = $state<{ col: string; idx: number } | null>(null)
  let adding = $state<Record<string, string>>({})

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { boardId?: string; cfgs?: Record<string, BoardCfg> }
      cfgs = s.cfgs ?? {}
      boardId = s.boardId ?? ''
    } catch {
      /* ігноруємо */
    }
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ boardId, cfgs: $state.snapshot(cfgs) }))
      touchPref('settings.boards')
    } catch {
      /* ігноруємо */
    }
  }

  const boards = $derived(flatTree().filter((x) => !isSystemCollection(x.col.id) && x.col.smart === undefined && !descendantIds(TEMPLATES_ID).includes(x.col.id)))
  onMount(() => {
    load()
    const cur = app.view.kind === 'collection' ? app.view.id : ''
    if (cur && boards.some((b) => b.col.id === cur)) boardId = cur
    if (!boards.some((b) => b.col.id === boardId)) boardId = boards[0]?.col.id ?? ''
  })

  const subs = $derived(app.collections.filter((c) => c.parentId === boardId && c.smart === undefined))
  const cfg = $derived<BoardCfg>(cfgs[boardId] ?? { mode: subs.length ? 'folders' : 'status', cols: DEFAULT_COLS() })
  const mode = $derived(cfg.mode)

  function patchCfg(p: Partial<BoardCfg>) {
    cfgs[boardId] = { ...$state.snapshot(cfg), ...p }
    save()
  }

  const boardNotes = $derived.by(() => {
    if (!boardId) return [] as Note[]
    const ids = new Set(descendantIds(boardId))
    return app.notes.filter((n) => n.deletedAt === null && !n.archived && ids.has(n.collectionId))
  })

  const meta = (n: Note) => (n.meta?.board ?? {}) as { status?: string; ord?: number }
  const q = $derived(filter.trim().toLowerCase())
  const visible = (n: Note) => !q || n.title.toLowerCase().includes(q) || n.text.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q))
  const byOrd = (a: Note, b: Note) => (meta(a).ord ?? Infinity) - (meta(b).ord ?? Infinity) || b.updated - a.updated

  const columns = $derived.by(() => {
    const out: { id: string; title: string; notes: Note[] }[] = []
    if (mode === 'status') {
      const known = new Set(cfg.cols.map((c) => c.id))
      for (const [i, c] of cfg.cols.entries()) {
        out.push({ ...c, notes: boardNotes.filter((n) => (known.has(meta(n).status ?? '') ? meta(n).status === c.id : i === 0)).sort(byOrd) })
      }
    } else {
      const direct = boardNotes.filter((n) => n.collectionId === boardId)
      if (direct.length || !subs.length) out.push({ id: boardId, title: tt('Без стовпця'), notes: direct.sort(byOrd) })
      for (const c of subs) {
        const ids = new Set(descendantIds(c.id))
        out.push({ id: c.id, title: c.name, notes: boardNotes.filter((n) => ids.has(n.collectionId)).sort(byOrd) })
      }
      // Порожній «Без стовпця» прихований, але під час перетягування з'являється, щоб картку було куди повернути.
      // Стоїть у кінці: вставка на початку зсунула б картку з-під курсора й перервала перетягування
      if (!direct.length && subs.length && drag) out.push({ id: boardId, title: tt('Без стовпця'), notes: [] })
    }
    return out
  })

  // ---------- Картки ----------

  function addCard(col: { id: string }) {
    const title = (adding[col.id] ?? '').trim()
    if (!title) return
    adding[col.id] = ''
    const last = columns.find((c) => c.id === col.id)?.notes.at(-1)
    const ord = (meta(last ?? ({ meta: {} } as Note)).ord ?? 0) + 1000
    createNote({
      title,
      collectionId: mode === 'folders' ? col.id : boardId,
      meta: mode === 'status' ? { board: { status: col.id, ord } } : { board: { ord } },
    })
  }

  /** Переносить картку в стовпець colId на позицію idx; порядок у стовпці переписується з кроком 1000 */
  function move(noteId: string, colId: string, idx: number) {
    const note = app.notes.find((n) => n.id === noteId)
    const dest = columns.find((c) => c.id === colId)
    if (!note || !dest) return
    const list = dest.notes.filter((n) => n.id !== noteId)
    const at = dest.notes.findIndex((n) => n.id === noteId)
    const pos = Math.max(0, Math.min(list.length, at >= 0 && at < idx ? idx - 1 : idx))
    list.splice(pos, 0, note)
    // «Без стовпця» це сама тека дошки: її підтеки сюди не рахуються
    const there = colId === boardId ? note.collectionId === boardId : descendantIds(colId).includes(note.collectionId)
    if (mode === 'folders' && !there) setNoteCollection(noteId, colId)
    list.forEach((n, i) => {
      const m = meta(n)
      const status = mode === 'status' && n.id === noteId ? colId : m.status
      if (m.ord !== (i + 1) * 1000 || status !== m.status) {
        updateNote(n.id, { meta: { ...n.meta, board: { ...m, ord: (i + 1) * 1000, ...(status !== undefined ? { status } : {}) } } })
      }
    })
  }

  function shift(n: Note, from: number, dir: number) {
    const to = columns[from + dir]
    if (to) move(n.id, to.id, to.notes.length)
  }

  function cardOver(e: DragEvent, colId: string, i: number) {
    e.preventDefault()
    e.stopPropagation()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    over = { col: colId, idx: e.clientY < r.top + r.height / 2 ? i : i + 1 }
  }
  function colOver(e: DragEvent, colId: string, len: number) {
    e.preventDefault()
    if (!over || over.col !== colId) over = { col: colId, idx: len }
  }
  function drop() {
    if (drag && over) {
      // Позиція рахувалась серед видимих карток: з увімкненим фільтром переводимо її в позицію серед усіх
      const all = columns.find((c) => c.id === over!.col)?.notes ?? []
      const target = all.filter(visible)[over.idx]
      move(drag, over.col, target ? all.indexOf(target) : all.length)
    }
    drag = null
    over = null
  }

  const progress = (n: Note) => {
    const all = n.text.match(/^\s*[-*+] \[[ xX]\]/gm)?.length ?? 0
    const done = n.text.match(/^\s*[-*+] \[[xX]\]/gm)?.length ?? 0
    return all ? { all, done } : null
  }
  const due = (n: Note) => {
    const r = remindOf(n)
    return r && !r.fired ? new Date(r.at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }) : ''
  }

  // ---------- Стовпці й дошки ----------

  async function newBoard() {
    const name = await promptBox(tt('Назва нової дошки:'))
    if (!name) return
    const c = createCollection(name, null)
    if (c) {
      cfgs[c.id] = { mode: 'status', cols: DEFAULT_COLS() }
      boardId = c.id
      save()
    }
  }
  async function addColumn() {
    const name = await promptBox(mode === 'status' ? tt('Назва нового стовпця:') : tt('Назва нового стовпця (підтеки):'))
    if (!name?.trim()) return
    if (mode === 'folders') createCollection(name, boardId)
    else patchCfg({ cols: [...cfg.cols, { id: 's' + Date.now().toString(36), title: name.trim() }] })
  }
  async function renameColumn(c: { id: string; title: string }) {
    if (c.id === boardId) return
    const name = await promptBox(tt('Нова назва стовпця:'), c.title)
    if (!name?.trim()) return
    if (mode === 'folders') renameCollection(c.id, name)
    else patchCfg({ cols: cfg.cols.map((x) => (x.id === c.id ? { ...x, title: name.trim() } : x)) })
  }
  async function removeColumn(c: { id: string; title: string; notes: Note[] }) {
    if (c.id === boardId) return
    if (!(await confirmBox(tt('Видалити стовпець «{title}»?\nКартки ({length}) не видаляються: {n}.', { title: c.title, length: c.notes.length, n: mode === 'folders' ? tt('вони піднімуться на рівень вище') : tt('перейдуть у перший стовпець') }), { ok: tt('Видалити'), danger: true }))) return
    if (mode === 'folders') deleteCollection(c.id)
    else patchCfg({ cols: cfg.cols.filter((x) => x.id !== c.id) })
  }
  function setMode(m: 'status' | 'folders') {
    if (m !== mode) patchCfg({ mode: m })
  }
</script>

<div class="bd">
  <div class="bar">
    <select aria-label={tt('Дошка')} value={boardId} onchange={(e) => ((boardId = e.currentTarget.value), save())}>
      {#each boards as b (b.col.id)}<option value={b.col.id}>{'  '.repeat(b.depth)}{b.col.name}</option>{/each}
      {#if !boards.length}<option value="">{tt('Немає тек')}</option>{/if}
    </select>
    <button class="bt" onclick={newBoard}><Icon name="plus" size={16} />{tt('Нова дошка')}</button>
    <div class="seg" role="group" aria-label={tt('Стовпці')}>
      <button class:on={mode === 'status'} onclick={() => setMode('status')} title={tt('Стовпець зберігається в нотатці')}>{tt('Статуси')}</button>
      <button class:on={mode === 'folders'} onclick={() => setMode('folders')} title={tt('Стовпці — підтеки')}>{tt('Папки')}</button>
    </div>
    <input class="fl" placeholder={tt('Фільтр карток')} aria-label={tt('Фільтр карток')} bind:value={filter} />
  </div>

  {#if !boardId}
    <p class="empty">{tt('Створіть теку або нову дошку, і її нотатки стануть картками.')}</p>
  {:else}
    <div class="cols">
      {#each columns as col, ci (col.id)}
        <div class="col" role="group" aria-label={col.title} ondragover={(e) => colOver(e, col.id, col.notes.length)} ondrop={drop}>
          <div class="ch">
            <b>{col.title}</b><span class="ct">{col.notes.length}</span>
            {#if col.id !== boardId}
              <button class="ia" aria-label={tt('Перейменувати стовпець')} title={tt('Перейменувати')} onclick={() => renameColumn(col)}><Icon name="pencil" size={14} /></button>
              <button class="ia" aria-label={tt('Видалити стовпець')} title={tt('Видалити стовпець')} onclick={() => removeColumn(col)}><Icon name="trash" size={14} /></button>
            {/if}
          </div>
          <div class="cards">
            {#each col.notes.filter(visible) as n, i (n.id)}
              {#if over && over.col === col.id && over.idx === i && drag !== n.id}<div class="gap"></div>{/if}
              {@const pr = progress(n)}
              {@const dd = due(n)}
              <div
                class="card"
                class:sel={app.selectedId === n.id}
                class:drag={drag === n.id}
                role="button"
                tabindex="0"
                draggable="true"
                ondragstart={() => (drag = n.id)}
                ondragend={() => ((drag = null), (over = null))}
                ondragover={(e) => cardOver(e, col.id, i)}
                onclick={() => peekNote(n.id)}
                onkeydown={(e) => e.key === 'Enter' && peekNote(n.id)}
              >
                <b>{noteTitle(n)}</b>
                {#if n.tags.length || pr || dd}
                  <span class="mt">
                    {#each n.tags.slice(0, 3) as t (t)}<span class="tg" style="--tc:{tagHue(t)}">#{t}</span>{/each}
                    {#if pr}<span class="pr" class:ok={pr.done === pr.all}><Icon name="check" size={12} />{pr.done}/{pr.all}</span>{/if}
                    {#if dd}<span class="dd"><Icon name="bell" size={12} />{dd}</span>{/if}
                  </span>
                {/if}
                <span class="mv">
                  <button aria-label={tt('Ліворуч')} disabled={ci === 0} onclick={(e) => (e.stopPropagation(), shift(n, ci, -1))}><Icon name="chev-l" size={14} /></button>
                  <button aria-label={tt('Праворуч')} disabled={ci === columns.length - 1} onclick={(e) => (e.stopPropagation(), shift(n, ci, 1))}><Icon name="chev-r" size={14} /></button>
                </span>
              </div>
            {/each}
            {#if over && over.col === col.id && over.idx >= col.notes.filter(visible).length}<div class="gap"></div>{/if}
          </div>
          <form class="add" onsubmit={(e) => (e.preventDefault(), addCard(col))}>
            <Icon name="plus" size={14} />
            <input placeholder={tt('Додати картку')} aria-label={tt('Нова картка в «{title}»', { title: col.title })} bind:value={adding[col.id]} />
          </form>
        </div>
      {/each}
      <button class="newcol" onclick={addColumn}><Icon name="plus" size={16} />{tt('Стовпець')}</button>
    </div>
  {/if}
</div>

<style>
  .bd {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0 12px 12px;
  }
  .bar {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
    padding: 4px 4px 10px;
    flex: none;
  }
  select,
  .fl {
    height: 34px;
    border-radius: 17px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    color: var(--ink);
    padding: 0 12px;
    max-width: 200px;
  }
  .fl {
    flex: 1;
    min-width: 110px;
  }
  .bt {
    background: var(--cbtn);
  }
  .bt {
    height: 34px;
    padding: 0 12px;
    border-radius: 17px;
    border: 1px solid var(--cbd);
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .bt:hover {
    background: var(--hv);
  }
  .seg {
    display: flex;
    border: 1px solid var(--bd);
    border-radius: 17px;
    overflow: hidden;
  }
  .seg button {
    height: 32px;
    padding: 0 12px;
    font-size: 13px;
  }
  .seg button.on {
    background: var(--inv);
    color: var(--oninv);
  }
  .empty {
    padding: 28px;
    text-align: center;
    color: var(--ink2);
  }
  .cols {
    flex: 1;
    min-height: 0;
    display: flex;
    gap: 10px;
    align-items: flex-start;
    overflow: auto;
  }
  .col {
    flex: 0 0 248px;
    max-height: 100%;
    background: var(--fl2);
    border-radius: 16px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .ch {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
  }
  .ch b {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ct {
    font-size: 12px;
    color: var(--ink2);
    margin-right: 2px;
  }
  .ia {
    width: 24px;
    height: 24px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    opacity: 0;
  }
  .col:hover .ia,
  .ia:focus-visible {
    opacity: 1;
  }
  .ia:hover {
    background: var(--hv);
  }
  .cards {
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 8px;
  }
  .card {
    position: relative;
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 12px;
    padding: 8px 10px;
    cursor: grab;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 14px;
  }
  .card:hover {
    box-shadow: var(--sh);
  }
  .card.sel {
    border-color: var(--ink);
  }
  .card.drag {
    opacity: 0.4;
  }
  .gap {
    height: 34px;
    border-radius: 10px;
    border: 1.5px dashed var(--ink2);
    flex: none;
  }
  .mt {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    font-size: 11px;
    color: var(--ink2);
  }
  .tg,
  .pr,
  .dd {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 7px;
    border-radius: 10px;
    background: var(--fl2);
  }
  .tg[style*='--tc:#'],
  .tg[style*='--tc:rgb'] {
    background: color-mix(in srgb, var(--tc) 22%, transparent);
  }
  .pr.ok {
    background: var(--mk);
    color: var(--onmk);
  }
  .mv {
    position: absolute;
    right: 4px;
    top: 4px;
    display: none;
    gap: 2px;
  }
  .card:hover .mv,
  .card:focus-within .mv {
    display: flex;
  }
  @media (pointer: coarse) {
    .mv {
      display: flex;
    }
    .ia {
      opacity: 1;
    }
  }
  .mv button {
    width: 22px;
    height: 22px;
    border-radius: 11px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mv button:disabled {
    opacity: 0.3;
  }
  .add {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    height: 34px;
    border-radius: 10px;
    color: var(--ink2);
  }
  .add:focus-within,
  .add:hover {
    background: var(--hv);
  }
  .add input {
    flex: 1;
    min-width: 0;
    background: none;
    border: 0;
    outline: 0;
    color: var(--ink);
    font-size: 13px;
  }
  .newcol {
    flex: 0 0 auto;
    height: 38px;
    padding: 0 14px;
    border-radius: 19px;
    border: 1.5px dashed var(--cbd);
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ink2);
    white-space: nowrap;
  }
  .newcol:hover {
    background: var(--hv);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) select,
  :global(.desk) .fl {
    height: 28px;
    border-radius: 8px;
  }
  :global(.desk) .bt {
    height: 28px;
    border-radius: 8px;
  }
  :global(.desk) .seg {
    border-radius: 8px;
  }
  :global(.desk) .seg button {
    height: 28px;
  }
  :global(.desk) .col {
    border-radius: 8px;
  }
  :global(.desk) .ia {
    border-radius: 8px;
  }
  :global(.desk) .card {
    border-radius: 8px;
  }
  :global(.desk) .gap {
    height: 28px;
  }
  :global(.desk) .add {
    height: 28px;
  }
  :global(.desk) .newcol {
    height: 30px;
    border-radius: 8px;
  }
</style>
