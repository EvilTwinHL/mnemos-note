<script lang="ts">
  import { confirmBox, promptBox } from '../core/ask.svelte'
  import { tt } from '../core/i18n'
  import { buildTagTree, type TagNode } from '../core/search'
  import { HUES } from '../core/hues'
  import { allTags, app, createTag, deleteTag, notify, renameTag, setTagColor, showTag, tagColor, tagHue } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Керування тегами: усі теги деревом (#проєкт/назва), кількість нотаток, перейменування (або злиття з наявним) і видалення.
  const close = () => (app.tagsOpen = false)
  const tree = $derived(buildTagTree(allTags()))
  let q = $state('')
  let draft = $state('')
  /** Тег, для якого відкрито вибір кольору */
  let coloring = $state<string | null>(null)

  function create() {
    const tag = createTag(draft)
    draft = ''
    if (tag) {
      q = ''
      coloring = tag
    }
  }

  const flat = $derived.by(() => {
    const out: { node: TagNode; depth: number }[] = []
    const walk = (nodes: TagNode[], depth: number) => {
      for (const n of nodes) {
        out.push({ node: n, depth })
        walk(n.children, depth + 1)
      }
    }
    walk(tree, 0)
    const f = q.trim().toLowerCase().replace(/^#/, '')
    return f ? out.filter((x) => x.node.path.toLowerCase().includes(f)) : out
  })

  function show(tag: string) {
    close()
    showTag(tag)
  }
  async function rename(tag: string) {
    const to = await promptBox(tt('Нова назва для #{tag}\n(якщо такий тег уже є, теги об\'єднаються):', { tag }), tag)
    if (to === null) return
    const n = renameTag(tag, to)
    notify(n ? tt('Тег перейменовано в {n} нотатках', { n }) : tt('Нічого не змінилось'))
  }
  async function remove(tag: string, count: number) {
    if (!(await confirmBox(tt('Прибрати тег #{tag} з {count} нотаток? Самі нотатки лишаться.', { tag, count }), { ok: tt('Прибрати'), danger: true }))) return
    deleteTag(tag)
  }
</script>

<svelte:window onkeydown={(e) => app.tagsOpen && e.key === 'Escape' && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" role="dialog" aria-modal="true" aria-label={tt('Теги')}>
  <div class="hd">
    <h2>{tt('Теги')}</h2>
    <button class="x cbtn" aria-label={tt('Закрити')} onclick={close}><Icon name="close" size={20} /></button>
  </div>
  <form class="nw" onsubmit={(e) => (e.preventDefault(), create())}>
    <Icon name="plus" size={16} /><input placeholder={tt('Новий тег (Enter), вкладений: проєкт/ядро')} aria-label={tt('Новий тег')} bind:value={draft} />
  </form>
  <div class="sr"><Icon name="search" size={16} /><input placeholder={tt('Знайти тег')} aria-label={tt('Знайти тег')} bind:value={q} /></div>
  <div class="ls">
    {#each flat as { node, depth } (node.path)}
      <div class="r" style="padding-left:{12 + depth * 18}px">
        <button class="cd" aria-label={tt('Колір тегу #{path}', { path: node.path })} title={tt('Колір')} onclick={() => (coloring = coloring === node.path ? null : node.path)}><i style="background:{tagHue(node.path) || 'var(--ink2)'}"></i></button>
        <button class="nm" onclick={() => show(node.path)} title={tt('Показати нотатки з цим тегом')}><span class="h">#</span>{node.name}<span class="n">{node.count}</span></button>
        <button class="a" aria-label={tt('Перейменувати #{path}', { path: node.path })} title={tt('Перейменувати або об\'єднати')} onclick={() => rename(node.path)}><Icon name="pencil" size={16} /></button>
        <button class="a" aria-label={tt('Прибрати #{path}', { path: node.path })} title={tt('Прибрати тег з усіх нотаток')} onclick={() => remove(node.path, node.count)}><Icon name="trash" size={16} /></button>
      </div>
      {#if coloring === node.path}
        <div class="pal" style="padding-left:{12 + depth * 18}px">
          <button class="sw clear" class:on={!tagColor(node.path)} aria-label={tt('Без кольору')} title={tt('Без кольору')} onclick={() => setTagColor(node.path, '')}></button>
          {#each HUES as h (h.light)}
            <button class="sw" class:on={tagColor(node.path).toLowerCase() === h.light.toLowerCase()} style="background:{app.dark ? h.dark : h.light}" aria-label={h.name} title={h.name} onclick={() => setTagColor(node.path, h.light)}></button>
          {/each}
        </div>
      {/if}
    {:else}
      <p class="none">{q ? tt('Такого тегу немає.') : tt('Тегів ще немає. Додайте тег до нотатки в «Відомостях» чи під заголовком.')}</p>
    {/each}
  </div>
  <p class="ft">{tt('Тег створюється, коли ви додаєте його до нотатки. Вкладені теги пишіть через скісну риску: проєкт/ядро.')}</p>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    width: min(520px, calc(100vw - 24px));
    height: min(580px, calc(100% - 48px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .hd {
    display: flex;
    align-items: center;
    padding: 16px 16px 6px 20px;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: 20px;
  }
  .x {
    width: 34px;
    height: 34px;
    border-radius: 17px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .x:hover {
    background: var(--hv);
  }
  .sr {
    margin: 6px 16px 8px;
    height: 38px;
    border-radius: 19px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
    color: var(--ink2);
  }
  .sr input {
    flex: 1;
    min-width: 0;
    background: none;
    border: 0;
    outline: 0;
    color: var(--ink);
  }
  .ls {
    flex: 1;
    overflow-y: auto;
    padding: 0 8px;
  }
  .r {
    display: flex;
    align-items: center;
    gap: 2px;
    border-radius: 12px;
  }
  .r:hover {
    background: var(--fl2);
  }
  .nm {
    flex: 1;
    min-width: 0;
    height: 38px;
    display: flex;
    align-items: center;
    gap: 4px;
    text-align: left;
  }
  .h {
    color: var(--ink2);
  }
  .n {
    margin-left: auto;
    padding-right: 10px;
    font-size: 12px;
    color: var(--ink2);
  }
  .nw {
    margin: 4px 16px 0;
    height: 38px;
    border-radius: 19px;
    border: 1px dashed var(--ink2);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
    color: var(--ink2);
  }
  .nw input {
    flex: 1;
    min-width: 0;
    background: none;
    border: 0;
    outline: 0;
    color: var(--ink);
  }
  .cd {
    width: 28px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .cd i {
    width: 14px;
    height: 14px;
    border-radius: 50%;
  }
  .pal {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 4px 12px 8px;
  }
  .sw {
    flex: none;
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid transparent;
  }
  .sw.on {
    border-color: var(--ink);
  }
  .sw.clear {
    background: var(--fl2);
    border: 1px dashed var(--ink2);
  }
  .sw.clear.on {
    border: 2px solid var(--ink);
  }
  .a {
    width: 32px;
    height: 32px;
    border-radius: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    flex: none;
  }
  .a:hover {
    background: var(--hv);
    color: var(--ink);
  }
  .none {
    padding: 24px;
    text-align: center;
    color: var(--ink2);
    font-size: 14px;
  }
  .ft {
    padding: 10px 20px 14px;
    font-size: 12px;
    color: var(--ink2);
    border-top: 1px solid var(--bd);
    margin: 0;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 16px;
  }
  :global(.desk) .x {
    height: 28px;
    width: 28px;
    border-radius: 8px;
  }
  :global(.desk) .sr {
    height: 30px;
    border-radius: 8px;
  }
  :global(.desk) .r {
    border-radius: 8px;
  }
  :global(.desk) .nm {
    height: 30px;
  }
  :global(.desk) .nw {
    height: 30px;
    border-radius: 8px;
  }
  :global(.desk) .cd {
    height: 28px;
  }
  :global(.desk) .a {
    height: 28px;
    width: 28px;
    border-radius: 8px;
  }
</style>