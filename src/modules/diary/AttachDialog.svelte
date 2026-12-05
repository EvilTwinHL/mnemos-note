<script lang="ts">
  import { tt, LOCALE } from '../../core/i18n'
  import { dlgx } from '../../ui/dlgclose'
  import { app, noteTitle, notify } from '../../core/store.svelte'
  import DateField from '../../ui/DateField.svelte'
  import { isoDay } from './daily'
  import { attachNote, parseIso } from './events'
  import { diaryUi } from './ui.svelte'

  // «Прикріпити до дня…» з меню нотатки: вибір дати, нотатка з'являється на сторінці цього дня в щоденнику.
  const id = $derived(diaryUi.attach)
  const note = $derived(app.notes.find((n) => n.id === id))
  let iso = $state(isoDay(new Date()))
  const close = () => (diaryUi.attach = null)
  $effect(() => {
    if (diaryUi.attach) iso = isoDay(new Date())
  })

  function save() {
    if (!id) return
    attachNote(parseIso(iso), id)
    notify(tt('Прикріплено до {toLocaleDateString}', { toLocaleDateString: parseIso(iso).toLocaleDateString(LOCALE) }))
    close()
  }
</script>

<svelte:window onkeydown={(e) => id && e.key === 'Escape' && close()} />

{#if id && note}
  <button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
  <div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Прикріпити до дня')}>
    <h3>{tt('Прикріпити до дня')}</h3>
    <p class="nt">«{noteTitle(note)}»</p>
    <DateField bind:value={iso} label={tt('День')} />
    <div class="ft">
      <button class="ghost" onclick={close}>{tt('Скасувати')}</button>
      <button class="ok" onclick={save}>{tt('Прикріпити')}</button>
    </div>
  </div>
{/if}

<style>
  .box {
    position: fixed;
    z-index: 62;
    inset: 0;
    margin: auto;
    width: min(520px, calc(100vw - 24px));
    height: fit-content;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  h3 {
    font-size: 16px;
  }
  .nt {
    color: var(--ink2);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ft {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost,
  .ok {
    height: 30px;
    padding: 0 14px;
    border-radius: 8px;
    border: 1px solid var(--cbd);
    font-size: 13px;
    font-weight: 500;
  }
  .ok {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
</style>
