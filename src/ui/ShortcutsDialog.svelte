<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { app } from '../core/store.svelte'
  import { registry } from '../core/modules.svelte'
  import { keyLabel, shortcutGroups } from '../core/shortcuts'

  const groups = $derived(shortcutGroups(!!registry.enabled['diary']))
  const close = () => (app.keysOpen = false)
</script>

<svelte:window onkeydown={(e) => app.keysOpen && e.key === 'Escape' && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Гарячі клавіші')}>
  <div class="hd"><h2>{tt('Гарячі клавіші')}</h2></div>
  <div class="cols">
    {#each groups as g (g.title)}
      <section>
        <h3>{g.title}</h3>
        <dl>
          {#each g.items as [keys, what] (keys + what)}
            <div><dt>{what}</dt><dd><kbd>{keyLabel(keys)}</kbd></dd></div>
          {/each}
        </dl>
      </section>
    {/each}
  </div>
  <div class="ft"><button class="pr" onclick={close}>{tt('Закрити')}</button></div>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
    max-height: calc(100% - 48px);
    width: min(760px, calc(100vw - 24px));
    display: flex;
    flex-direction: column;
  }
  .hd {
    padding: 20px 24px 8px;
    flex: none;
  }
  h2 {
    font-size: 22px;
    line-height: 28px;
    font-weight: 700;
  }
  .cols {
    overflow-y: auto;
    padding: 4px 24px 12px;
    columns: 2 300px;
    column-gap: 28px;
  }
  section {
    break-inside: avoid;
    margin-bottom: 16px;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 4px 0;
    border-bottom: 1px solid var(--bd);
  }
  dt {
    font-size: 13px;
    line-height: 18px;
  }
  dd {
    margin: 0;
    flex: none;
    text-align: right;
  }
  kbd {
    font: inherit;
    font-size: 12px;
    padding: 1px 7px;
    border-radius: 6px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    white-space: nowrap;
  }
  .ft {
    flex: none;
    display: flex;
    justify-content: flex-end;
    padding: 8px 24px 18px;
  }
</style>
