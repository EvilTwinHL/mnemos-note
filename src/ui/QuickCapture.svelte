<script lang="ts">
  import { onMount } from 'svelte'
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { app, createNote, notify, openNote } from '../core/store.svelte'
  import { INBOX_ID } from '../core/types'

  // Швидка нотатка: одне поле, без вибору теки. Перший рядок стає назвою, решта текстом.
  // Нотатка лягає в «Без теки», розкласти її можна потім.
  let text = $state(app.captureText)
  let box: HTMLTextAreaElement
  const empty = $derived(!text.trim())

  const close = () => {
    app.captureOpen = false
    app.captureText = ''
  }

  function save(open = false) {
    const raw = text.trim()
    if (!raw) return
    const [first, ...rest] = raw.split('\n')
    const note = createNote({ collectionId: INBOX_ID, title: first.trim().slice(0, 120), text: rest.join('\n').trim() })
    close()
    if (open) openNote(note.id)
    else notify(tt('Збережено в «Без теки»'))
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') return close()
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      save(e.shiftKey)
    }
  }

  onMount(() => {
    box.focus()
    box.setSelectionRange(text.length, text.length)
  })
</script>

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Швидка нотатка')}>
  <div class="hd">
    <h2>{tt('Швидка нотатка')}</h2>
    <p>{tt('Перший рядок стане назвою. Ctrl+Enter, щоб зберегти.')}</p>
  </div>
  <div class="sec">
    <textarea bind:this={box} bind:value={text} onkeydown={onKey} rows="5" placeholder={tt('Що у вас на думці?')} aria-label={tt('Текст нотатки')}></textarea>
    <div class="row">
      <button type="button" class="ghost" onclick={close}>{tt('Скасувати')}</button>
      <button type="button" class="ghost" disabled={empty} onclick={() => save(true)}>{tt('Зберегти й відкрити')}</button>
      <button type="button" class="pr" disabled={empty} onclick={() => save()}>{tt('Зберегти')}</button>
    </div>
  </div>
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
    top: max(10px, env(safe-area-inset-top));
    bottom: auto;
    margin: 0 auto;
  }
  .hd {
    padding: 20px 22px 6px;
  }
  h2 {
    font-size: 20px;
    line-height: 26px;
    font-weight: 700;
  }
  .hd p {
    margin-top: 2px;
    font-size: 13px;
    color: var(--ink2);
  }
  .sec {
    padding: 10px 22px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  textarea {
    width: 100%;
    resize: vertical;
    min-height: 110px;
    max-height: 50vh;
    border-radius: 14px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 12px 14px;
    font: inherit;
    font-size: 16px;
    line-height: 1.45;
    outline: none;
  }
  .row {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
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
    border: 1.5px solid var(--ink);
  }
  button:disabled {
    opacity: 0.45;
  }
  :global(.desk) h2 {
    font-size: 17px;
  }
  :global(.desk) textarea {
    font-size: 13.5px;
    border-radius: 8px;
  }
  :global(.desk) .ghost,
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
</style>
