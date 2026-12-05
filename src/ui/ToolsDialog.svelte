<script lang="ts">
  import { tt } from '../core/i18n'
  import type { Component } from 'svelte'
  import { registry } from '../core/modules.svelte'
  import { app } from '../core/store.svelte'
  import GraphTool from './GraphTool.svelte'
  import Icon from './Icon.svelte'

  // Оболонка інструмента: заголовок і закриття. Сам екран малює інструмент (граф у ядрі, решту дають модулі).
  // inline: на комп'ютері інструмент займає місце списку, на телефоні відкривається на весь екран.
  let { inline = false }: { inline?: boolean } = $props()
  const def = $derived(
    app.tool === 'graph'
      ? { id: 'graph', title: tt('Граф зв\'язків'), icon: 'graph', component: GraphTool as unknown as Component<{ close: () => void }> }
      : registry.tools.find((t) => t.id === app.tool),
  )
  const close = () => (app.tool = null)
  /** На телефоні під цими інструментами лишається нижнє меню, тож окрема кнопка «Закрити» не потрібна */
  const docked = $derived(!inline && (app.tool === 'diary' || app.tool === 'joint'))
</script>

<svelte:window onkeydown={(e) => app.tool && e.key === 'Escape' && !e.defaultPrevented && close()} />

{#if def}
  {@const Tool = def.component}
  {#if !inline}<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>{/if}
  <div class="box {inline ? 'island inl' : 'dlg'}" class:navkeep={docked} role={inline ? 'region' : 'dialog'} aria-modal={inline ? undefined : true} aria-label={def.title}>
    <div class="hd">
      <h2><Icon name={def.icon} size={22} />{def.title}</h2>
      {#if !docked}<button class="x cbtn" aria-label={tt('Закрити')} onclick={close}><Icon name="close" size={20} /></button>{/if}
    </div>
    <Tool {close} />
  </div>
{/if}

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    width: min(880px, calc(100vw - 24px));
    height: min(720px, calc(100% - 48px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  /* На телефоні інструмент займає весь екран, а не плаває вікном */
  :global(.phone) .box {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100%;
    max-height: none;
    margin: 0;
    border-radius: 0;
    border: 0;
    padding-top: env(safe-area-inset-top, 0px);
    /* Той самий колір, що й поле браузера внизу: без видимої межі */
    background: var(--bg);
    animation: enter 260ms var(--ease);
  }
  @keyframes enter {
    from {
      opacity: 0;
      transform: translateY(14px);
    }
  }
  .box.inl {
    position: static;
    /* Інакше (елемент сітки) вбудований інструмент лежить поверх затемнення вікон, відкритих над ним */
    z-index: auto;
    inset: auto;
    margin: 0;
    width: auto;
    height: auto;
    min-height: 0;
    min-width: 0;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 16px 6px 18px;
    flex: none;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 10px;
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

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 15px;
  }
  :global(.desk) .x {
    height: 28px;
    width: 28px;
    border-radius: 8px;
  }
</style>
