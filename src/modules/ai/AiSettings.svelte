<script lang="ts">
  import { onMount } from 'svelte'
  import { folderOpen, type AiConfig, type AiFolder, type AiRight } from '../../core/ai-access'
  import { confirmBox, promptBox } from '../../core/ask.svelte'
  import { LOCALE, tt } from '../../core/i18n'
  import { saveFile } from '../../core/save'
  import { app, flatTree, noteTitle, notify } from '../../core/store.svelte'
  import { serverRequest, serverUrl } from '../../core/sync.svelte'
  import { INBOX_ID } from '../../core/types'
  import { ai, loadAi, saveAi, type AiLogRow } from './state.svelte'

  let code = $state('')
  let key = $state('')
  onMount(() => void loadAi())

  const RIGHTS: { id: AiRight; name: string; what: string; warn: string }[] = [
    { id: 'read', name: tt('Читати й шукати нотатки'), what: tt('Назви, тексти, теки й теги відкритих нотаток.'), warn: tt('Прочитане потрапляє до компанії, чий це ШІ.') },
    { id: 'diary', name: tt('Щоденник і події'), what: tt('Сторінки щоденника та події за вибрані дні, незалежно від відкритих тек.'), warn: tt('У щоденнику зазвичай найособистіше.') },
    { id: 'shared', name: tt('Спільні: читати й заповнювати'), what: tt('Дні, меню, покупки, події та рецепти «Спільних»: меню на тиждень, переклад, підрахунки. Видаляти ШІ не може.'), warn: tt('Там пише й друга людина: її записи теж побачить компанія, чий це ШІ. Домовтеся про це.') },
    { id: 'create', name: tt('Створювати нотатки'), what: tt('Нові нотатки у відкритих теках, з тегом «ai».'), warn: tt('Може створити зайві нотатки.') },
    { id: 'edit', name: tt('Редагувати нотатки'), what: tt('Дописувати текст, замінювати уривки й назву.'), warn: tt('ШІ може помилитися. Попередній текст лишається в «Попередніх версіях».') },
    { id: 'organize', name: tt('Упорядковувати'), what: tt('Переміщати між відкритими теками, міняти теги, закріплювати й архівувати.'), warn: tt('Нотатки можуть опинитися не там, де ви їх шукаєте.') },
    { id: 'trash', name: tt('Прибирати в кошик'), what: tt('Нотатку з кошика можна відновити; назавжди ШІ не видаляє.'), warn: tt('Автоочищення кошика з часом видалить її остаточно.') },
  ]

  const address = $derived(`${serverUrl()}/mcp`)
  const tree = $derived(flatTree().filter(({ col }) => col.smart === undefined && !(col.parentId === null && col.name === 'Щоденник')))
  const folders = $derived(new Map<string, AiFolder>(app.collections.map((c) => [c.id, c])))
  const overrides = $derived(Object.entries(ai.config?.notes ?? {}).map(([id, open]) => ({ id, open, note: app.notes.find((n) => n.id === id) })).filter((o) => o.note))
  const rows = $derived([{ id: INBOX_ID, name: tt('Без теки'), depth: 0 }, ...tree.filter(({ col }) => col.id !== INBOX_ID).map(({ col, depth }) => ({ id: col.id, name: col.name, depth }))])

  /** Позначка теки діє й на вкладені: їхні окремі налаштування прибираються */
  function setFolder(id: string, open: boolean) {
    void saveAi((c) => {
      const inside = (x: string) => {
        for (let cur = folders.get(x)?.parentId, n = 0; cur && n < 50; cur = folders.get(cur)?.parentId, n++) if (cur === id) return true
        return false
      }
      for (const k of Object.keys(c.folders)) if (inside(k)) delete c.folders[k]
      delete c.folders[id]
      const parent = folders.get(id)?.parentId
      const inherited = parent ? folderOpen(c, parent, folders) : c.all
      if (open !== inherited) c.folders[id] = open
    })
  }

  async function setRight(id: AiRight, on: boolean) {
    await saveAi((c) => (c.rights[id] = on))
  }

  async function setOn(on: boolean) {
    if (on && !(await confirmBox(tt('Увімкнути конектор ШІ? Програма, якій ви дасте доступ, зможе бачити відкриті їй нотатки, а прочитане потрапить до компанії, чий це ШІ.'), { ok: tt('Увімкнути') }))) return void loadAi()
    await saveAi((c) => (c.on = on))
    code = key = ''
  }

  const setAll = (all: boolean) => void saveAi((c: AiConfig) => ((c.all = all), (c.folders = {})))

  async function attempt(work: () => Promise<unknown>) {
    try {
      await work()
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e))
    }
  }

  /** Увесь журнал таблицею CSV (відкривається в Excel) */
  const downloadLog = () =>
    attempt(async () => {
      const { log } = await serverRequest<{ log: AiLogRow[] }>('/ai/log')
      // Значення з «=», «+», «-», «@» на початку Excel прийняв би за формулу
      const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`
      const rows = [[tt('Час'), tt('Програма'), tt('Дія'), tt('Що саме'), tt('Результат')], ...log.map((l) => [new Date(l.at).toLocaleString(LOCALE), l.program, ACTIONS[l.tool] ?? l.tool, l.target ? target(l.target) : '', l.ok ? tt('виконано') : tt('відмовлено')])]
      const csv = '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n')
      await saveFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `mnemos-ai-log-${new Date().toISOString().slice(0, 10)}.csv`)
    })

  const getCode = () => attempt(async () => (code = (await serverRequest<{ code: string }>('/ai/code', {})).code))
  const newKey = () =>
    attempt(async () => {
      const name = await promptBox(tt('Назва підключення (наприклад, «Claude Code»):'), '')
      if (!name) return
      key = (await serverRequest<{ token: string }>('/ai/key', { name })).token
      await loadAi()
    })
  const revoke = (id: string, name: string) =>
    attempt(async () => {
      if (!(await confirmBox(tt('Відключити «{name}»? Доступ зникне одразу.', { name }), { ok: tt('Відключити'), danger: true }))) return
      await serverRequest('/ai/revoke', { id })
      await loadAi()
    })

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      notify(tt('Скопійовано'))
    } catch {
      notify(tt('Не вдалося скопіювати: виділіть текст вручну'))
    }
  }

  const when = (t: number) => (t ? new Date(t).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : tt('ще не було'))
  const ACTIONS: Record<string, string> = {
    list_folders: tt('Переглянув теки'),
    search_notes: tt('Шукав'),
    get_note: tt('Прочитав нотатку'),
    get_diary: tt('Прочитав щоденник'),
    get_shared: tt('Прочитав «Спільні»'),
    add_shared: tt('Додав у «Спільні»'),
    update_shared: tt('Змінив у «Спільних»'),
    create_note: tt('Створив нотатку'),
    append_to_note: tt('Дописав у нотатку'),
    replace_in_note: tt('Змінив нотатку'),
    organize_note: tt('Упорядкував нотатку'),
    trash_note: tt('Прибрав у кошик'),
  }
  const target = (t: string) => {
    const note = app.notes.find((n) => n.id === t)
    return note ? noteTitle(note) : t
  }
</script>

<div class="ai">
  {#if ai.error}
    <p class="hint">{ai.error}</p>
  {:else if !ai.config}
    <p class="hint">{tt('Завантаження…')}</p>
  {:else if ai.encrypted}
    <p class="warn">{tt('У вас увімкнене наскрізне шифрування: сервер не бачить нотаток, тому конектор ШІ не працює.')}</p>
  {:else}
    <label class="row">
      <span><b>{tt('Конектор увімкнено')}</b><small>{tt('Дає ШІ-програмі (Claude, ChatGPT, Gemini) доступ лише до того, що ви відкриєте нижче.')}</small></span>
      <input type="checkbox" class="sw" role="switch" checked={ai.config.on} onchange={(e) => setOn(e.currentTarget.checked)} />
    </label>

    {#if ai.config.on}
      <h4>{tt('Що дозволено')}</h4>
      {#each RIGHTS as r (r.id)}
        <label class="row">
          <span><b>{r.name}</b><small>{r.what}</small><small class="warn">⚠ {r.warn}</small></span>
          <input type="checkbox" class="sw" role="switch" checked={ai.config.rights[r.id]} onchange={(e) => setRight(r.id, e.currentTarget.checked)} aria-label={r.name} />
        </label>
      {/each}
      <p class="hint">{tt('Сторонній текст у нотатках (із сайтів чи листів) може містити «команди» для ШІ. Не давайте більше прав, ніж потрібно.')}</p>

      <h4>{tt('Які теки бачить ШІ')}</h4>
      <label class="chk"><input type="checkbox" checked={ai.config.all} onchange={(e) => setAll(e.currentTarget.checked)} /> <b>{tt('Усі теки')}</b></label>
      <div class="tree">
        {#each rows as f (f.id)}
          <label class="chk" style="padding-left:{f.depth * 18}px"><input type="checkbox" checked={folderOpen(ai.config, f.id, folders)} onchange={(e) => setFolder(f.id, e.currentTarget.checked)} /> {f.name}</label>
        {/each}
      </div>
      <p class="hint">{tt('Окрему теку чи нотатку можна відкрити або закрити з її меню: «Доступ для ШІ…». Нотатки під паролем і в кошику ШІ не бачить.')}</p>
      {#if overrides.length}
        <h4>{tt('Нотатки з власним доступом')}</h4>
        {#each overrides as o (o.id)}
          <div class="line">
            <span>{noteTitle(o.note!)} <small>{o.open ? tt('відкрита') : tt('закрита')}</small></span>
            <button class="bt" onclick={() => saveAi((c) => delete c.notes[o.id])}>{tt('Прибрати')}</button>
          </div>
        {/each}
      {/if}

      <h4>{tt('Підключення')}</h4>
      <p class="hint">{tt('Адреса конектора:')}</p>
      <div class="line"><code>{address}</code><button class="bt" onclick={() => copy(address)}>{tt('Копіювати')}</button></div>
      <p class="hint">{tt('Claude і ChatGPT: додайте в їхніх налаштуваннях власний конектор (MCP) із цією адресою. Відкриється сторінка, де треба ввести код.')}</p>
      <div class="line">
        <button class="bt" onclick={getCode}>{tt('Отримати код')}</button>
        {#if code}<code class="big">{code}</code><button class="bt" onclick={() => copy(code)}>{tt('Копіювати')}</button><small>{tt('діє 10 хвилин, один раз')}</small>{/if}
      </div>
      <p class="hint">{tt('Claude Code, Gemini CLI та інші програми, де можна вказати заголовок: створіть ключ і передайте його як «Authorization: Bearer КЛЮЧ».')}</p>
      <div class="line"><button class="bt" onclick={newKey}>{tt('Створити ключ')}</button></div>
      {#if key}
        <div class="line"><code>{key}</code><button class="bt" onclick={() => copy(key)}>{tt('Копіювати')}</button></div>
        <p class="warn">{tt('Ключ показується лише зараз. Не надсилайте його нікому: це доступ до відкритих нотаток.')}</p>
      {/if}
    {/if}

    {#if ai.grants.length}
      <h4>{tt('Підключені програми')}</h4>
      {#each ai.grants as g (g.id)}
        <div class="line">
          <span>{g.name} <small>{tt('востаннє: {when}', { when: when(g.last_used) })}</small></span>
          <button class="bt dg" onclick={() => revoke(g.id, g.name)}>{tt('Відключити')}</button>
        </div>
      {/each}
    {/if}

    {#if ai.log.length}
      <details>
        <summary>{tt('Журнал дій ШІ')}</summary>
        <ul>
          {#each ai.log as l, i (i)}
            <li class:bad={!l.ok}>{when(l.at)}{l.program ? ` · ${l.program}` : ''} · {ACTIONS[l.tool] ?? l.tool}{l.target ? `: ${target(l.target)}` : ''}{l.ok ? '' : ` (${tt('відмовлено')})`}</li>
          {/each}
        </ul>
        <button class="bt" onclick={downloadLog}>{tt('Завантажити журнал (CSV)')}</button>
      </details>
    {/if}
  {/if}
</div>

<style>
  .ai {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  h4 {
    margin: 12px 0 0;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }
  .row span {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  small {
    font-size: 12px;
    color: var(--ink2);
  }
  /* Перемикач, як в інших налаштуваннях */
  .sw {
    appearance: none;
    width: 44px;
    height: 26px;
    border-radius: 13px;
    background: var(--fl2);
    border: 1px solid var(--cbd);
    position: relative;
    flex: none;
    margin: 0;
    cursor: pointer;
  }
  .sw::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--ink2);
  }
  .sw:checked {
    background: var(--inv);
    border-color: var(--inv);
  }
  .sw:checked::after {
    left: 21px;
    background: var(--oninv);
  }
  :global(.desk) .sw {
    width: 32px;
    height: 18px;
    border-radius: 9px;
  }
  :global(.desk) .sw::after {
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
  }
  :global(.desk) .sw:checked::after {
    left: 16px;
  }
  .warn {
    color: var(--dg);
    margin: 0;
  }
  .hint {
    margin: 0;
    font-size: 12.5px;
    color: var(--ink2);
  }
  .tree {
    max-height: 220px;
    overflow-y: auto;
    border: 1px solid var(--bd);
    border-radius: 10px;
    padding: 6px 10px;
    flex: none;
  }
  .chk {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
  }
  .line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .line > span,
  .line > code:not(.big) {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  code {
    font-size: 12.5px;
    user-select: all;
  }
  .big {
    font-size: 20px;
    letter-spacing: 0.15em;
  }
  .bt {
    height: 32px;
    padding: 0 12px;
    border-radius: 9px;
    border: 1px solid var(--cbd);
    background: var(--cbtn);
  }
  .bt.dg {
    color: var(--dg);
  }
  ul {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    font-size: 12.5px;
    color: var(--ink2);
  }
  li.bad {
    color: var(--dg);
  }
</style>
