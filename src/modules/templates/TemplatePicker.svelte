<script lang="ts">
  import { tt } from '../../core/i18n'
  import { dlgx } from '../../ui/dlgclose'
  import { createFromTemplate, manageTemplates, picker, templateEntries } from './templates.svelte'
  import { app, notify, openNote } from '../../core/store.svelte'
  import Icon from '../../ui/Icon.svelte'

  // «Нова з шаблону»: вибрати шаблон, за потреби дати назву й створити.
  // Шаблон-нотатка створює одну нотатку, шаблон-набір створює теку з усіма нотатками.
  const req = $derived(picker.req)
  const entries = $derived(req ? templateEntries() : [])

  let selected = $state<string | null>(null)
  let name = $state('')
  let nameEl = $state<HTMLInputElement>()
  const chosen = $derived(entries.find((e) => e.id === selected))

  function choose(id: string) {
    selected = id
    name = ''
    queueMicrotask(() => nameEl?.focus())
  }

  const close = () => {
    picker.req = null
    selected = null
    name = ''
  }

  function create() {
    if (!req || !chosen) return
    const id = createFromTemplate(chosen.id, name, req.parentId)
    close()
    if (id) openNote(id)
    else notify(chosen.kind === 'set' ? tt('Набір створено') : tt('Не вдалося створити нотатку'))
  }
</script>

<svelte:window onkeydown={(e) => req && e.key === 'Escape' && close()} />

{#if req}
  <button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
  <div class="dlg wrap pop" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Нова з шаблону')}>
    <h2>{tt('Нова з шаблону')}</h2>
    <div class="list">
      {#each entries as e (e.id)}
        <button class="row" class:on={e.id === selected} onclick={() => choose(e.id)}>
          <span class="ic"><Icon name={e.kind === 'set' ? 'folder' : 'note'} size={20} /></span>
          <span class="tx">
            <b>{e.name}</b>
            <small>{e.kind === 'set' ? tt('Набір: {count} нот. · {summary}', { count: e.count, summary: e.summary }) : e.summary || tt('Порожній шаблон')}</small>
          </span>
        </button>
      {:else}
        <p class="hint">{tt('Шаблонів поки немає. Створіть їх із будь-якої нотатки: «Ще» → «Зберегти як шаблон».')}</p>
      {/each}
    </div>

    {#if chosen}
      <div class="make">
        <label>
          <span>{chosen.kind === 'set' ? tt('Назва нової теки (для {{назва}} у шаблоні)') : tt('Назва нотатки (необов’язково)')}</span>
          <input
            bind:this={nameEl}
            bind:value={name}
            placeholder={chosen.name}
            autocomplete="off"
            onkeydown={(e) => e.key === 'Enter' && create()}
          />
        </label>
      </div>
    {/if}

    <div class="foot">
      <button class="link" onclick={manageTemplates}>{tt('Керувати шаблонами')}</button>
      <span class="grow"></span>
      <button class="cancel" onclick={close}>{tt('Скасувати')}</button>
      <button class="go" onclick={create} disabled={!chosen}>{tt('Створити')}</button>
    </div>
  </div>
{/if}

<style>
  .wrap {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
    max-height: calc(100% - 48px);
    padding: 20px 12px 12px;
    display: flex;
    flex-direction: column;
  }
  :global(.phone) .wrap {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  h2 {
    font-size: 20px;
    line-height: 26px;
    font-weight: 700;
    padding: 0 12px 10px;
  }
  .list {
    overflow-y: auto;
    max-height: 46vh;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .row {
    min-height: 52px;
    padding: 8px 12px;
    border-radius: 14px;
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
  }
  .row:hover {
    background: var(--hv);
  }
  .row.on {
    background: var(--mk);
    color: var(--onmk);
  }
  .ic {
    display: flex;
    flex: none;
  }
  .tx {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .tx b {
    font-weight: 600;
  }
  .tx small {
    font-size: 12px;
    line-height: 16px;
    color: var(--ink2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row.on small {
    color: inherit;
    opacity: 0.8;
  }
  .hint {
    padding: 8px 12px;
    font-size: 13px;
    color: var(--ink2);
  }
  .make {
    padding: 10px 12px 0;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
  }
  input {
    height: 44px;
    border-radius: 14px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 0 14px;
    font-size: 15px;
    font-weight: 400;
    outline: none;
  }
  .foot {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 12px 0;
  }
  .grow {
    flex: 1;
  }
  .link {
    font-size: 13px;
    color: var(--ink2);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .cancel,
  .go {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .cancel {
    background: var(--cbtn);
  }
  .cancel {
    border: 1px solid var(--cbd);
  }
  .go {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 16px;
  }
  :global(.desk) .row {
    min-height: 38px;
    border-radius: 7px;
  }
  :global(.desk) input {
    height: 30px;
    border-radius: 7px;
    font-size: 13.5px;
  }
  :global(.desk) .cancel,
  :global(.desk) .go {
    height: 30px;
    border-radius: 8px;
  }
</style>
