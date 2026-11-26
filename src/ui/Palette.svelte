<script lang="ts">
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import { coreCommands } from '../core/commands'
  import { registry, type CommandSection } from '../core/modules.svelte'
  import { app, collectionPathLabel, noteTitle, openNote, searchNotes } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  interface Item {
    key: string
    /** Назва групи вже перекладена */
    group: string
    icon: string
    label: string
    sub?: string
    tag?: string
    kbd?: string
    run: () => void | Promise<void>
  }

  // Секції команд у тому порядку, в якому їх показуємо
  const SECTIONS: [CommandSection, string][] = [
    ['create', tt('Створити')],
    ['note', tt('Нотатка')],
    ['go', tt('Перейти')],
    ['files', tt('Експорт та імпорт')],
    ['app', tt('Вигляд і застосунок')],
    ['modules', tt('Модулі')],
  ]
  const rank = (s: CommandSection) => SECTIONS.findIndex(([id]) => id === s)

  let query = $state('')
  let index = $state(0)
  let input = $state<HTMLInputElement>()

  const items = $derived.by<Item[]>(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    const match = (s: string) => terms.every((t) => s.toLowerCase().includes(t))

    const commands: Item[] = [
      ...coreCommands().map((c) => ({ ...c, section: c.section ?? ('app' as CommandSection), tag: undefined as string | undefined })),
      ...registry.commands.map((c) => ({ ...c, section: c.section ?? ('modules' as CommandSection), tag: tt('Модуль') as string | undefined })),
      ...registry.newNoteSources.map((s) => ({ section: 'create' as CommandSection, id: 'new-' + s.id, title: s.label, icon: s.icon, kbd: s.kbd, run: () => s.run({ parentId: app.view.kind === 'collection' ? app.view.id : null }), tag: undefined as string | undefined })),
      ...registry.tools.map((tl) => ({ section: 'go' as CommandSection, id: 'tool-' + tl.id, title: tl.title, icon: tl.icon, kbd: tl.kbd, run: () => { app.tool = tl.id }, tag: tt('Інструмент') as string | undefined })),
    ]
      // Пошук знаходить і за назвою секції («експорт», «перейти»)
      .filter((c) => match(`${c.title} ${SECTIONS[rank(c.section)][1]}`))
      .sort((a, b) => rank(a.section) - rank(b.section))
      .map((c) => ({ key: `c:${c.id}`, group: SECTIONS[rank(c.section)][1], icon: c.icon ?? 'module', label: c.title, tag: c.tag, kbd: c.kbd, run: c.run }))

    // Нотатки шукаємо так само, як у списку: слова, #тег, тека:…, є:чекліст, змінено:7д
    const found = query.trim() ? searchNotes(query) : app.notes.filter((n) => n.deletedAt === null)
    const notes: Item[] = found
      .sort((a, b) => b.updated - a.updated)
      .slice(0, terms.length ? 8 : 3)
      .map((n) => ({
        key: `n:${n.id}`,
        group: tt('Нотатки'),
        icon: 'note',
        label: noteTitle(n),
        sub: collectionPathLabel(n.collectionId),
        run: () => openNote(n.id),
      }))

    return [...notes, ...commands]
  })

  $effect(() => {
    query
    index = 0
  })

  $effect(() => {
    index
    document.querySelector('.po.on')?.scrollIntoView({ block: 'nearest' })
  })

  onMount(() => input?.focus())

  const close = () => (app.paletteOpen = false)

  async function runItem(item: Item | undefined) {
    if (!item) return
    close()
    await item.run()
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowDown') {
      e.preventDefault()
      index = Math.min(index + 1, items.length - 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      index = Math.max(index - 1, 0)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      runItem(items[index])
    }
  }
</script>

<button class="scrim top" aria-label={tt('Закрити палітру')} onclick={close}></button>
<div class="pal pop" role="dialog" aria-label={tt('Командна палітра')} tabindex="-1" onkeydown={onKey}>
  <div class="pin">
    <Icon name="search" size={20} />
    <input
      bind:this={input}
      bind:value={query}
      placeholder={tt('Перейти до нотатки або виконати команду')}
      aria-label={tt('Командна палітра')}
      autocomplete="off"
      spellcheck="false"
    />
  </div>
  <div class="list">
    {#each items as item, i (item.key)}
      {#if i === 0 || items[i - 1].group !== item.group}<div class="pg">{item.group}</div>{/if}
      <button class="po" class:on={i === index} onmousemove={() => (index = i)} onclick={() => runItem(item)}>
        <Icon name={item.icon} size={20} />
        <span class="t">{item.label}</span>
        {#if item.tag}<i class="tag-mod">{item.tag}</i>{/if}
        {#if item.sub}<em>{item.sub}</em>{/if}
        {#if item.kbd}<em>{item.kbd}</em>{/if}
      </button>
    {:else}
      <p class="none">{tt('Нічого не знайдено')}</p>
    {/each}
  </div>
  <div class="pf">
    <span><kbd>↑</kbd> <kbd>↓</kbd> {tt('вибір')}</span><span><kbd>Enter</kbd> {tt('відкрити')}</span><span><kbd>Esc</kbd> {tt('закрити')}</span>
  </div>
</div>

<style>
  .pal {
    position: fixed;
    z-index: 41;
    top: 72px;
    left: 50%;
    margin-left: min(-310px, calc(-50vw + 12px));
    width: min(620px, calc(100vw - 24px));
    max-height: calc(100% - 96px);
    display: flex;
    flex-direction: column;
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 24px;
    box-shadow: var(--sh2);
    overflow: hidden;
  }
  .pin {
    height: 60px;
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 20px;
    border-bottom: 1px solid var(--bd);
    color: var(--ink2);
  }
  .pin input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: none;
    font-size: 16px;
    color: var(--ink);
  }
  .list {
    overflow-y: auto;
    padding-bottom: 8px;
    min-height: 0;
  }
  .pg {
    padding: 12px 20px 4px;
    font-size: 12px;
    line-height: 16px;
    font-weight: 600;
    color: var(--ink2);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .po {
    width: calc(100% - 16px);
    min-height: 44px;
    margin: 0 8px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 12px;
    text-align: left;
  }
  .po.on {
    background: var(--hv);
  }
  .t {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  em {
    font-style: normal;
    font-size: 12px;
    color: var(--ink2);
    white-space: nowrap;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .none {
    padding: 20px;
    text-align: center;
    color: var(--ink2);
  }
  .pf {
    flex: none;
    display: flex;
    gap: 18px;
    padding: 12px 20px;
    border-top: 1px solid var(--bd);
    font-size: 12px;
    color: var(--ink2);
  }
  kbd {
    font: 400 11px var(--ui);
    line-height: 16px;
    border: 1px solid var(--bd);
    border-bottom-width: 2px;
    border-radius: 6px;
    padding: 0 6px;
    background: var(--fl2);
    color: var(--ink);
  }
  :global(.phone) .pal {
    top: calc(env(safe-area-inset-top, 0px) + 12px);
    left: 12px;
    margin-left: 0;
    width: calc(100vw - 24px);
    max-height: calc(100% - 24px);
  }
  :global(.phone) .pf {
    display: none;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .pal {
    border-radius: 12px;
  }
  :global(.desk) .pin {
    height: 44px;
  }
  :global(.desk) .pin input {
    font-size: 14px;
  }
  :global(.desk) .po {
    min-height: 30px;
    border-radius: 8px;
  }
</style>
