<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { onMount } from 'svelte'
  import { dateTime } from '../core/format'
  import { app, notify, updateNote } from '../core/store.svelte'
  import { getVersion, listVersions, saveVersion, type VersionInfo } from '../core/sync.svelte'

  // Попередні версії нотатки: сервер зберігає знімки тексту (до 50, не старші за 90 днів).
  // Відновлення спершу зберігає поточний вміст як версію, тож його можна скасувати.
  const id = $derived(app.versionsFor)
  const note = $derived(app.notes.find((n) => n.id === id))

  let list = $state<VersionInfo[] | null>(null)
  let error = $state('')
  let busy = $state(false)
  let open = $state<{ id: number; saved: number; title: string; text: string } | null>(null)

  const close = () => (app.versionsFor = null)

  onMount(async () => {
    if (!id) return
    try {
      list = await listVersions(id)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
  })

  async function show(v: VersionInfo) {
    if (!id) return
    busy = true
    error = ''
    try {
      open = { id: v.id, ...(await getVersion(id, v.id)) }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function restore() {
    if (!open || !note) return
    busy = true
    error = ''
    try {
      // Поточний вміст теж лишається в історії
      await saveVersion(note.id, note.title, note.text)
      updateNote(note.id, { text: open.text, title: open.title })
      notify(tt('Версію відновлено. Попередній текст лишився в історії'))
      close()
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (open ? (open = null) : close())} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Попередні версії')}>
  <div class="hd">
    <h2>{open ? tt('Перегляд версії') : tt('Попередні версії')}</h2>
    <p>
      {#if open}
        {tt('Збережено {dateTime}. Відновлення замінить поточний текст, але він теж лишиться в історії.', { dateTime: dateTime(open.saved) })}
      {:else}
        {tt('Сервер зберігає знімки тексту «{n}» під час правок: до 50 останніх, не старші за 90 днів.', { n: note?.title || tt('Без назви') })}
      {/if}
    </p>
  </div>

  <div class="body">
    {#if error}<div class="err" role="alert">{error}</div>{/if}
    {#if open}
      {#if open.title}<h3>{open.title}</h3>{/if}
      <pre class="txt">{open.text || tt('(порожньо)')}</pre>
    {:else if list === null && !error}
      <p class="hint">{tt('Завантаження…')}</p>
    {:else if list && list.length === 0}
      <p class="hint">{tt('Версій поки немає. Вони з\'являються, коли нотатку змінюють і вона синхронізується.')}</p>
    {:else if list}
      {#each list as v (v.id)}
        <button class="row" onclick={() => show(v)} disabled={busy}>
          <b>{dateTime(v.saved)}</b>
          <small>{tt('{len} симв.{n}', { len: v.len, n: v.title ? ` · ${v.title}` : '' })}</small>
          <span>{v.preview || tt('(порожньо)')}</span>
        </button>
      {/each}
    {/if}
  </div>

  <div class="ft">
    {#if open}
      <button class="ghost" onclick={() => (open = null)}>{tt('Назад')}</button>
      <button class="pr" onclick={restore} disabled={busy}>{tt('Відновити цю версію')}</button>
    {:else}
      <button class="ghost" onclick={close}>{tt('Закрити')}</button>
    {/if}
  </div>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
    max-height: calc(100% - 48px);
    display: flex;
    flex-direction: column;
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  .hd {
    padding: 22px 24px 8px;
  }
  h2 {
    font-size: 24px;
    line-height: 30px;
    font-weight: 700;
  }
  h3 {
    font-size: 16px;
    margin-bottom: 8px;
  }
  .hd p,
  .hint {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .body {
    padding: 8px 16px;
    overflow: auto;
    min-height: 80px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .row {
    text-align: left;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 12px;
    padding: 10px 12px;
    border-radius: 14px;
  }
  .row:hover {
    background: var(--hv);
  }
  .row b {
    font-size: 14px;
  }
  .row small {
    color: var(--ink2);
    font-size: 12px;
    align-self: center;
  }
  .row span {
    grid-column: 1 / -1;
    color: var(--ink2);
    font-size: 13px;
    line-height: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .txt {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: var(--serif);
    font-size: 15px;
    line-height: 22px;
    background: var(--fl2);
    border-radius: 14px;
    padding: 12px 14px;
    max-height: 50vh;
    overflow: auto;
  }
  .err {
    color: var(--dg);
    font-size: 13px;
    padding: 4px 12px;
  }
  .ft {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 20px 18px;
  }
  .ghost,
  .pr {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost {
    border: 1px solid var(--cbd);
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 18px;
  }
  :global(.desk) h3 {
    font-size: 14px;
  }
  :global(.desk) .row {
    border-radius: 7px;
  }
  :global(.desk) .txt {
    border-radius: 7px;
    font-size: 13.5px;
  }
  :global(.desk) .ghost,
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
</style>
