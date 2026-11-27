<script lang="ts">
  import { folderOpen, type AiFolder } from '../../core/ai-access'
  import { tt } from '../../core/i18n'
  import { app, notify } from '../../core/store.svelte'
  import { ai, saveAi } from './state.svelte'

  // «Доступ для ШІ» для однієї нотатки чи теки: як усюди, відкрито або закрито
  const t = $derived(ai.target!)
  const folders = $derived(new Map<string, AiFolder>(app.collections.map((c) => [c.id, c])))
  const current = $derived(ai.config ? (t.kind === 'note' ? ai.config.notes[t.id] : ai.config.folders[t.id]) : undefined)
  const inherited = $derived.by(() => {
    if (!ai.config) return false
    const parent = t.kind === 'note' ? app.notes.find((n) => n.id === t.id)?.collectionId : folders.get(t.id)?.parentId
    return parent ? folderOpen(ai.config, parent, folders) : ai.config.all
  })
  const close = () => (ai.target = null)

  async function choose(value: boolean | undefined) {
    const ok = await saveAi((c) => {
      const map = t.kind === 'note' ? c.notes : c.folders
      if (value === undefined) delete map[t.id]
      else map[t.id] = value
    })
    if (ok) {
      notify(tt('Доступ для ШІ збережено'))
      close()
    }
  }
</script>

<svelte:window onkeydown={(e) => ai.target && e.key === 'Escape' && close()} />
{#if ai.target}
<div class="ov" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
  <div class="box" role="dialog" aria-modal="true" aria-label={tt('Доступ для ШІ')}>
    <b>{tt('Доступ для ШІ')}: {t.name}</b>
    {#if ai.error}
      <p>{ai.error}</p>
    {:else if !ai.config}
      <p>{tt('Завантаження…')}</p>
    {:else}
      {#if !ai.config.on}<p class="hint">{tt('Конектор зараз вимкнений: вибір запам’ятається й почне діяти, коли ви його ввімкнете.')}</p>{/if}
      <button class:on={current === undefined} onclick={() => choose(undefined)}>
        {t.kind === 'note' ? tt('Як у теки') : tt('Як у теки вище')} <small>{inherited ? tt('зараз відкрито') : tt('зараз закрито')}</small>
      </button>
      <button class:on={current === true} onclick={() => choose(true)}>{tt('Відкрити для ШІ')}</button>
      <button class:on={current === false} onclick={() => choose(false)}>{tt('Закрити для ШІ')}</button>
      <p class="hint">{tt('Відкрите ШІ може читати, а за наявності відповідних прав і змінювати.')}</p>
    {/if}
    <button onclick={close}>{tt('Скасувати')}</button>
  </div>
</div>
{/if}

<style>
  .ov {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(0, 0, 0, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .box {
    width: min(360px, 100%);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 18px;
    border-radius: 16px;
    background: var(--bg);
    border: 1px solid var(--bd);
    box-shadow: var(--sh2);
  }
  button {
    min-height: 40px;
    padding: 6px 12px;
    border-radius: 10px;
    border: 1px solid var(--cbd);
    background: var(--cbtn);
    text-align: left;
  }
  button.on {
    background: var(--inv);
    color: var(--oninv);
  }
  small {
    opacity: 0.7;
    margin-left: 6px;
  }
  p {
    margin: 0;
    font-size: 13px;
  }
  .hint {
    color: var(--ink2);
  }
</style>
