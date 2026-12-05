<script lang="ts">
  import { showDayTitle } from '../core/daytitle'
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { dateTime } from '../core/format'
  import { app, notify, updateNote } from '../core/store.svelte'
  import { e2e } from '../core/e2e.svelte'
  import { createShare, revokeShare, shareLink, sync, type ShareInfo } from '../core/sync.svelte'

  // Поділитися нотаткою: знімок тексту для читання або «Список завдань», де людина відмічає й додає завдання в живій нотатці.
  // Посилання діє обмежений час, його можна оновити свіжою версією або вимкнути.
  const note = $derived(app.notes.find((n) => n.id === app.shareFor))
  const info = $derived((note?.meta?.share as ShareInfo | undefined) ?? undefined)
  const link = $derived(info ? shareLink(info.token) : '')
  const expired = $derived(!!info?.expires && info.expires < Date.now())

  let ttl = $state<string>('7')
  let mode = $state<'read' | 'tasks'>('read')
  /** У зашифрованому профілі сервер не читає нотаток, тож список завдань неможливий */
  const canEdit = $derived(e2e.status !== 'on' && e2e.status !== 'locked')
  let busy = $state(false)
  let error = $state('')

  const close = () => (app.shareFor = null)

  async function create() {
    if (!note) return
    busy = true
    error = ''
    try {
      const edit = info && !expired ? !!info.edit : mode === 'tasks' && canEdit
      const s = await createShare(note.id, note.meta?.diary ? showDayTitle(note.title) : note.title, note.text, ttl === 'none' ? null : Number(ttl), edit)
      updateNote(note.id, { meta: { ...note.meta, share: s } })
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function stop() {
    if (!note) return
    busy = true
    error = ''
    try {
      await revokeShare(note.id)
      const { share: _gone, ...rest } = note.meta
      updateNote(note.id, { meta: rest })
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      notify(tt('Посилання скопійовано'))
    } catch {
      notify(tt('Не вдалося скопіювати: виділіть посилання вручну'))
    }
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && app.shareFor && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Поділитися нотаткою')}>
  <div class="hd">
    <h2>{tt('Поділитися нотаткою')}</h2>
    {#if (info && !expired ? info.edit : mode === 'tasks')}
      <p>{tt('Той, хто має посилання на нотатку «{n}», бачить її всю й може відмічати, додавати, змінювати та видаляти завдання. Решту тексту змінити не можна. Входити не треба.', { n: note?.title || tt('Без назви') })}</p>
    {:else}
      <p>{tt('Створюється знімок нотатки «{n}» для читання за посиланням. Входити не треба, редагувати чужі не зможуть. Картинки показуються теж, прикріплені файли не передаються.', { n: note?.title || tt('Без назви') })}</p>
    {/if}
  </div>

  {#if !sync.configured}
    <div class="sec"><p class="hint">{tt('Щоб ділитися, спершу підключіть синхронізацію: посилання зберігається на вашому сервері.')}</p></div>
  {:else}
    {#if info && !expired}
      <div class="sec col">
        <label>
          <span>{info.edit ? tt('Посилання на список завдань') : tt('Посилання для читання')}</span>
          <input readonly value={link} onfocus={(e) => e.currentTarget.select()} />
        </label>
        <p class="hint">
          {#if info.edit}
            {tt('Зміни з обох боків зʼявляються самі{n}. Попередні варіанти тексту є в історії версій.', { n: info.expires ? tt(', діє до {dateTime}', { dateTime: dateTime(info.expires) }) : tt(', без обмеження терміну') })}
          {:else}
            {tt('Знімок від {dateTime}{n}. Після змін у нотатці натисніть «Оновити знімок».', { dateTime: dateTime(info.at), n: info.expires ? tt(', діє до {dateTime}', { dateTime: dateTime(info.expires) }) : tt(', без обмеження терміну') })}
          {/if}
        </p>
        <div class="row">
          <button class="pr" onclick={copy}>{tt('Копіювати')}</button>
          {#if !info.edit}<button class="ghost" onclick={create} disabled={busy}>{tt('Оновити знімок')}</button>{/if}
          <button class="ghost danger" onclick={stop} disabled={busy}>{tt('Вимкнути')}</button>
        </div>
      </div>
    {:else}
      <div class="sec col">
        {#if expired}<p class="hint">{tt('Попереднє посилання вже не діє.')}</p>{/if}
        {#if canEdit}
          <label>
            <span>{tt('Що зможе людина')}</span>
            <select bind:value={mode}>
              <option value="read">{tt('Лише читати')}</option>
              <option value="tasks">{tt('Вести список завдань')}</option>
            </select>
          </label>
        {/if}
        <label>
          <span>{tt('Скільки діє посилання')}</span>
          <select bind:value={ttl}>
            <option value="1">{tt('1 день')}</option>
            <option value="7">{tt('7 днів')}</option>
            <option value="30">{tt('30 днів')}</option>
            <option value="none">{tt('Без обмеження')}</option>
          </select>
        </label>
        <button class="pr" onclick={create} disabled={busy}>{tt('Створити посилання')}</button>
      </div>
    {/if}
    {#if error}<div class="sec"><p class="err">{error}</p></div>{/if}
  {/if}

  <div class="ft"><button class="ghost" onclick={close}>{tt('Закрити')}</button></div>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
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
    font-size: 22px;
    line-height: 28px;
    font-weight: 700;
  }
  .hd p,
  .hint {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .sec {
    padding: 12px 24px;
    border-top: 1px solid var(--bd);
  }
  .sec.col {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
  }
  input,
  select {
    height: 44px;
    border-radius: 14px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 0 14px;
    font-size: 15px;
    font-weight: 400;
    outline: none;
    min-width: 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .ft {
    display: flex;
    justify-content: flex-end;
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
  .ghost.danger {
    color: var(--dg);
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  .err {
    color: var(--dg);
    font-size: 13px;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 17px;
  }
  :global(.desk) input,
  :global(.desk) select {
    height: 30px;
    border-radius: 7px;
    font-size: 13.5px;
  }
  :global(.desk) .ghost,
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
</style>
