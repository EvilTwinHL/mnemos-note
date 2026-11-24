<script lang="ts">
  import { tt } from '../core/i18n'
  import { ed, goToHeading } from '../core/editing.svelte'
  import { dateTime, longDate } from '../core/format'
  import { hueFor } from '../core/hues'
  import { moveNoteDialog } from '../core/menus'
  import { registry } from '../core/modules.svelte'
  import { isLocalOnly } from '../core/types'
  import { noteSyncState, setNoteSynced } from '../core/sync.svelte'
  import { app, backlinksOf, collectionPath, noteTitle, openNote, tagHue, updateNote } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  const note = $derived(app.notes.find((n) => n.id === app.selectedId))
  const path = $derived(note ? collectionPath(note.collectionId) : [])
  const backlinks = $derived(note ? backlinksOf(note.id) : [])
  const syncState = $derived(note ? noteSyncState(note) : null)
</script>

<div class="dh">
  <span>{tt('Відомості')}</span>
  <button class="ib cbtn" aria-label={tt('Закрити панель')} onclick={() => (app.details = false)}><Icon name="close" size={18} /></button>
</div>

{#if note}
  <div class="body">
    {#if ed.headings.length}
      <div class="ds">
        <h3>{tt('Структура')}</h3>
        <nav class="ol" aria-label={tt('Структура нотатки')}>
          {#each ed.headings as h, i (i)}
            <button style="padding-left:{(h.level - 1) * 12}px" onclick={() => goToHeading(h.pos)}>{h.text || tt('Без назви')}</button>
          {/each}
        </nav>
      </div>
    {/if}
    <div class="ds">
      <h3>{tt('Тека')}</h3>
      <button class="mc" onclick={() => moveNoteDialog(note.id)} disabled={note.deletedAt !== null}>
        <i style="background:{hueFor(path[path.length - 1]?.color, app.dark)}"></i>{path.map((c) => c.name).join(' › ') || tt('Без теки')}
      </button>
    </div>
    <div class="ds">
      <h3>{tt('Зворотні посилання{n}', { n: backlinks.length ? ' · ' + backlinks.length : '' })}</h3>
      {#each backlinks as b (b.id)}
        <button class="bl" onclick={() => openNote(b.id)}>{noteTitle(b)}</button>
      {:else}
        <p class="hint">{note.title.trim() ? tt('Жодна нотатка ще не посилається на цю через [[') + note.title.trim() + ']]' : tt('Дайте нотатці назву, щоб на неї можна було посилатися')}</p>
      {/each}
    </div>
    <div class="ds">
      <h3>{tt('Теги')}</h3>
      <div class="chips">
        {#each note.tags as t (t)}
          <span class="chip" style="--tc:{tagHue(t)}">#{t}<button aria-label={tt('Прибрати тег {t}', { t })} onclick={() => updateNote(note.id, { tags: note.tags.filter((x) => x !== t) })}><Icon name="close" size={12} /></button></span>
        {/each}
        <button class="chip ad" aria-label={tt('Додати тег')} onclick={() => (app.tagPicker = note.id)}><Icon name="plus" size={12} />{tt('тег')}</button>
      </div>
    </div>    <div class="ds">
      <h3>{tt('Джерело')}</h3>
      <div class="src">
        <Icon name="globe" size={18} />
        <input placeholder={tt('Сайт або месенджер')} aria-label={tt('Джерело')} value={note.source} oninput={(e) => updateNote(note.id, { source: e.currentTarget.value })} />
      </div>
    </div>
    <div class="ds">
      <h3>{tt('Дати')}</h3>
      <div class="kv"><span>{tt('Створено')}</span><span>{longDate(note.created)}</span></div>
      <div class="kv"><span>{tt('Змінено')}</span><span>{dateTime(note.updated)}</span></div>
    </div>
    {#if syncState}
      <div class="ds">
        <h3>{tt('Синхронізація')}</h3>
        <div class="sy" class:bad={syncState.kind === 'error'}>
          <i class="dot {syncState.kind}"></i><span>{syncState.label}</span>
        </div>
        <label class="swr">
          <span>{tt('Синхронізувати з сервером')}</span>
          <input type="checkbox" class="sw" role="switch" checked={!isLocalOnly(note)} disabled={note.deletedAt !== null} onchange={(e) => setNoteSynced(note.id, e.currentTarget.checked)} aria-label={tt('Синхронізувати цю нотатку з сервером')} />
        </label>
        {#if isLocalOnly(note)}<p class="hint">{tt('Нотатка не надсилається на сервер і не оновлюється з нього. Копія, яка вже була на сервері й на інших пристроях, там лишається, але більше не змінюється.')}</p>{/if}
      </div>
    {/if}
    {#each registry.details as s (s.moduleId + s.id)}
      <div class="ds">
        <h3>{s.title}</h3>
        {#each s.rows(note) as r (r.label)}
          <div class="kv"><span>{r.label}</span><span>{r.value}</span></div>
        {/each}
      </div>
    {/each}
  </div>
{:else}
  <p class="empty">{tt('Відкрийте нотатку, щоб побачити її відомості.')}</p>
{/if}

<style>
  .dh {
    height: 52px;
    flex: none;
    display: flex;
    align-items: center;
    padding: 0 8px 0 18px;
    font-weight: 600;
    font-size: 16px;
  }
  .dh span {
    flex: 1;
  }
  .ib {
    width: 40px;
    height: 40px;
    border-radius: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .body {
    overflow-y: auto;
    min-height: 0;
  }
  .ds {
    padding: 14px 18px;
    border-top: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h3 {
    font-size: 12px;
    line-height: 16px;
    font-weight: 600;
    color: var(--ink2);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .mc {
    align-self: flex-start;
    height: 28px;
    padding: 0 12px;
    border-radius: 14px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    max-width: 100%;
  }
  .mc i {
    width: 8px;
    height: 8px;
    border-radius: 4px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chip {
    height: 28px;
    padding: 0 10px;
    border-radius: 14px;
    background: var(--fl2);
    font-size: 12px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .chip button {
    display: flex;
    color: var(--ink2);
  }
  .chip[style*='--tc:#'],
  .chip[style*='--tc:rgb'] {
    background: color-mix(in srgb, var(--tc) 20%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tc) 55%, transparent);
  }
  .sy {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--ink2);
    flex: none;
  }
  .dot.ok {
    background: #4f9a5f;
  }
  .dot.pending {
    background: #d9954a;
  }
  .dot.error {
    background: #d4584a;
  }
  .swr {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    cursor: pointer;
  }
  .swr span {
    flex: 1;
  }
  .sw {
    appearance: none;
    width: 40px;
    height: 24px;
    border-radius: 12px;
    background: var(--fl2);
    border: 1px solid var(--bd);
    position: relative;
    flex: none;
    margin: 0;
    cursor: pointer;
    transition: background 160ms;
  }
  .sw::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 8px;
    background: var(--ink2);
    transition: left 160ms;
  }
  .sw:checked {
    background: var(--mk);
    border-color: var(--ink);
  }
  .sw:checked::after {
    left: 19px;
    background: var(--onmk);
  }
  .chip.ad {
    background: none;
    border: 1px dashed var(--ink2);
    gap: 3px;
    color: var(--ink2);
    padding: 0 10px;
  }
  .src {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .src input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: none;
    font-size: 14px;
  }
  .kv {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
    line-height: 18px;
  }
  .kv span:first-child {
    color: var(--ink2);
  }
  .kv span:last-child {
    text-align: right;
  }
  .ol {
    display: flex;
    flex-direction: column;
  }
  .ol button {
    text-align: left;
    min-height: 28px;
    border-radius: 8px;
    font-size: 13px;
    line-height: 18px;
    padding-top: 4px;
    padding-bottom: 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ol button:hover {
    background: var(--hv);
  }
  .empty {
    padding: 14px 18px;
    color: var(--ink2);
    font-size: 13px;
  }
  .bl {
    text-align: left;
    min-height: 28px;
    padding: 4px 8px;
    border-radius: 8px;
    font-size: 13px;
    line-height: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bl:hover {
    background: var(--hv);
  }
  .hint {
    font-size: 12px;
    line-height: 17px;
    color: var(--ink2);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) .dh {
    height: 38px;
    font-size: 14px;
  }
  :global(.desk) .ib {
    height: 30px;
    width: 30px;
    border-radius: 8px;
  }
  :global(.desk) .mc {
    border-radius: 7px;
  }
  :global(.desk) .chip {
    border-radius: 7px;
  }
</style>
