<script lang="ts">
  // Список завдань за посиланням. На пристрої нічого не зберігається: кожна дія одразу йде на сервер,
  // а зміни власника підтягуються, поки сторінка відкрита.
  import { onMount, untrack } from 'svelte'
  import { tt } from '../core/i18n'
  import { inline, renderMarkdown } from '../core/markdown'
  import { applyTaskOp, segments, TITLE_MAX, type Task, type TaskOp } from '../core/sharetasks'
  import { pollShare, shareTask, type SharedNote } from '../core/sync.svelte'

  let { token, url, first }: { token: string; url: string; first: SharedNote } = $props()

  const POLL = 10_000
  let title = $state(untrack(() => first.title))
  let text = $state(untrack(() => first.text))
  let images = $state.raw(untrack(() => first.images))
  /** Картинки приходять окремо від тексту: підставляємо їх прямо в нього */
  const md = (part: string) => {
    for (const [id, img] of Object.entries(images)) part = part.split(`(mn:${id})`).join(`(data:${img.mime};base64,${img.data})`)
    return renderMarkdown(part)
  }
  let version = untrack(() => first.updated ?? 0)
  let error = $state('')
  /** Посилання вимкнули чи воно вже не діє */
  let gone = $state(false)
  let pending = $state(0)
  let queue: Promise<unknown> = Promise.resolve()

  let adding = $state('')
  let addingMore = $state('')
  let editing = $state<{ index: number; title: string; next: string; more: string; simple: boolean } | null>(null)
  let confirmRemove = $state(false)

  const parts = $derived(segments(text))
  const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean)
  const isGone = (e: unknown) => [404, 410].includes((e as { status?: number })?.status ?? 0)
  const message = (e: unknown) => tt(e instanceof Error ? e.message : String(e))

  async function refresh(force = false) {
    if (gone || pending) return
    try {
      const n = await pollShare(token, url, force ? 0 : version)
      if (n.same || pending) return
      title = n.title
      text = n.text
      images = n.images
      version = n.updated ?? 0
    } catch (e) {
      if (isGone(e)) {
        gone = true
        error = message(e)
      }
    }
  }

  /** Показуємо зміну одразу, а надсилаємо по черзі; після помилки повертаємо те, що є на сервері */
  function run(op: TaskOp) {
    const guess = applyTaskOp(text, op)
    if (guess === null) return
    text = guess
    error = ''
    pending++
    queue = queue.then(async () => {
      try {
        const n = await shareTask(token, url, op)
        if (pending === 1) {
          title = n.title
          text = n.text
          version = n.updated
        }
        pending--
      } catch (e) {
        pending--
        error = message(e)
        if (isGone(e)) gone = true
        else await refresh(true)
      }
    })
  }

  function add(e: Event) {
    e.preventDefault()
    if (!adding.trim()) return
    run({ type: 'add', title: adding, details: lines(addingMore) })
    adding = ''
    addingMore = ''
  }

  function startEdit(index: number, task: Task) {
    confirmRemove = false
    editing = { index, title: task.title, next: task.title, more: task.details.join('\n'), simple: task.simple }
  }

  function saveEdit(e: Event) {
    e.preventDefault()
    if (!editing || !editing.next.trim()) return
    run({ type: 'edit', index: editing.index, title: editing.title, newTitle: editing.next, details: editing.simple ? lines(editing.more) : undefined })
    editing = null
  }

  function remove() {
    if (!editing) return
    if (!confirmRemove) {
      confirmRemove = true
      return
    }
    run({ type: 'remove', index: editing.index, title: editing.title })
    editing = null
  }

  onMount(() => {
    const tick = () => document.visibilityState === 'visible' && refresh()
    const timer = setInterval(tick, POLL)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  })
</script>

<h1>{title || tt('Без назви')}</h1>
<p class="meta">{tt('Спільний список завдань з Mnemos Note. Зміни зберігаються одразу.')}</p>

{#if error}<p class="err" role="alert">{error}</p>{/if}

{#if !gone}
  {#each parts as part, i (i)}
    {#if part.kind === 'text'}
      <div class="md">{@html md(part.text)}</div>
    {:else if editing && editing.index === part.index}
      <form class="card" onsubmit={saveEdit}>
        <input bind:value={editing.next} maxlength={TITLE_MAX} aria-label={tt('Завдання')} />
        {#if editing.simple}
          <textarea bind:value={editing.more} rows="2" placeholder={tt('Уточнення (необовʼязково)')} aria-label={tt('Уточнення (необовʼязково)')}></textarea>
        {/if}
        <div class="row">
          <button class="pr" type="submit">{tt('Зберегти')}</button>
          <button class="ghost" type="button" onclick={() => (editing = null)}>{tt('Скасувати')}</button>
          <button class="ghost danger" type="button" onclick={remove}>{confirmRemove ? tt('Точно видалити?') : tt('Видалити')}</button>
        </div>
      </form>
    {:else}
      <div class="task" class:done={part.task.done} style:margin-left="{Math.min(part.task.indent, 8) * 12}px">
        <label class="check">
          <input
            type="checkbox"
            checked={part.task.done}
            onchange={(e) => run({ type: 'toggle', index: part.index, title: part.task.title, done: e.currentTarget.checked })}
          />
          <span class="body">
            <span class="name">{@html inline(part.task.title)}</span>
            {#each part.task.details as d, k (k)}<span class="detail">{@html inline(d)}</span>{/each}
          </span>
        </label>
        <button class="pen" aria-label={tt('Змінити завдання')} onclick={() => startEdit(part.index, part.task)}>✎</button>
      </div>
      {#if part.extra.trim()}<div class="md extra">{@html md(part.extra)}</div>{/if}
    {/if}
  {/each}

  <form class="card add" onsubmit={add}>
    <input bind:value={adding} maxlength={TITLE_MAX} placeholder={tt('Нове завдання')} aria-label={tt('Нове завдання')} />
    {#if adding}
      <textarea bind:value={addingMore} rows="2" placeholder={tt('Уточнення (необовʼязково)')} aria-label={tt('Уточнення (необовʼязково)')}></textarea>
    {/if}
    <div class="row">
      <button class="pr" type="submit" disabled={!adding.trim()}>{tt('Додати')}</button>
      <span class="state" aria-live="polite">{pending ? tt('Зберігається…') : ''}</span>
    </div>
  </form>
{/if}

<style>
  h1 {
    font-size: 28px;
    line-height: 36px;
    font-weight: 700;
    letter-spacing: -0.015em;
    margin-bottom: 6px;
  }
  .meta {
    color: var(--ink2);
    font-size: 13px;
    margin-bottom: 18px;
  }
  .err {
    color: var(--dg);
    font-size: 14px;
    margin-bottom: 12px;
  }
  .task {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    border-bottom: 1px solid var(--bd);
  }
  .check {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 12px;
    padding: 12px 0;
    cursor: pointer;
  }
  .check input {
    width: 22px;
    height: 22px;
    flex: none;
    margin-top: 1px;
    accent-color: var(--inv);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .name {
    font-size: 16px;
    line-height: 24px;
  }
  .detail {
    font-size: 14px;
    line-height: 20px;
    color: var(--ink2);
  }
  .done .name,
  .done .detail {
    text-decoration: line-through;
    color: var(--ink2);
  }
  .pen {
    width: 44px;
    height: 44px;
    flex: none;
    border-radius: 12px;
    color: var(--ink2);
    font-size: 18px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 0;
    border-bottom: 1px solid var(--bd);
  }
  .add {
    border-bottom: 0;
    margin-top: 8px;
  }
  .card input,
  .card textarea {
    width: 100%;
    border-radius: 14px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 10px 14px;
    font: inherit;
    font-size: 16px;
    outline: none;
  }
  .card textarea {
    resize: vertical;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .pr,
  .ghost {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  .pr:disabled {
    opacity: 0.5;
  }
  .ghost {
    background: var(--cbtn);
    border: 1px solid var(--cbd);
  }
  .danger {
    color: var(--dg);
    margin-left: auto;
  }
  .state {
    font-size: 13px;
    color: var(--ink2);
  }
  .md {
    margin: 10px 0;
    overflow-wrap: anywhere;
  }
  .md :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: 10px;
  }
  .extra {
    margin-left: 34px;
  }
</style>
