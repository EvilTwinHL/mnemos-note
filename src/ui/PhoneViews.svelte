<script lang="ts">
  import { tt } from '../core/i18n'
  import { registry } from '../core/modules.svelte'
  import { app } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Екран «Модулі» на телефоні: інструменти плитками (їх дають модулі й граф). Налаштування мають окрему кнопку внизу.
  const tiles = $derived([
    ...registry.tools.map((t) => ({ icon: t.icon, label: t.title, run: () => (app.tool = t.id) })),
    { icon: 'graph', label: tt('Граф зв\'язків'), run: () => (app.tool = 'graph') },
  ])
</script>

<div class="scr">
  <div class="hd">
    <span class="sp"></span>
    <button class="rb" aria-label={tt('Пошук')} onclick={() => (app.paletteOpen = true)}><Icon name="search" size={22} /></button>
  </div>
  <h1>{tt('Модулі')}</h1>
  <div class="h2">{tt('Підключені інструменти')}</div>
  <div class="grid">
    {#each tiles as t (t.label)}
      <button class="tile" onclick={t.run}>
        <Icon name={t.icon} size={28} />
        <b>{t.label}</b>
      </button>
    {/each}
  </div>
  <div class="set">
    <button class="srow" onclick={() => (app.modulesOpen = true)}>
      <Icon name="module" size={20} /><span>{tt('Увімкнути чи вимкнути модулі')}</span><small>{tt('{length} увімкнено', { length: registry.list.filter((m) => !m.core && registry.enabled[m.id]).length })}</small>
      <Icon name="chev-r" size={16} />
    </button>
  </div>
</div>

<style>
  .scr {
    position: absolute;
    inset: 0;
    padding: 12px 16px 110px;
    overflow-y: auto;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 48px;
  }
  .sp {
    flex: 1;
  }
  .rb {
    width: 44px;
    height: 44px;
    border-radius: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  h1 {
    margin: 4px 4px 12px;
    font-size: 28px;
  }
  .h2 {
    margin: 14px 6px 8px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .tile {
    min-height: 96px;
    padding: 16px;
    border-radius: 20px;
    background: var(--fl);
    border: 1px solid var(--bd);
    text-align: left;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
  }
  .set {
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 20px;
    overflow: hidden;
  }
  .srow {
    width: 100%;
    height: 52px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 16px;
    text-align: left;
    border-bottom: 1px solid var(--bd);
  }
  .srow:last-child {
    border-bottom: 0;
  }
  .srow span {
    flex: 1;
  }
  .srow small {
    color: var(--ink2);
    font-size: 13px;
  }
</style>