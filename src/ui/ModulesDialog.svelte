<script lang="ts">
  import { tt } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { registry, toggleModule } from '../core/modules.svelte'
  import { app } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  const close = () => (app.modulesOpen = false)
  const optional = $derived(registry.list.filter((m) => !m.core))
  const core = $derived(registry.list.filter((m) => m.core))

  // Модулі з дорожньої карти: ще не готові, показуємо чесно
  const planned = [
    { name: tt('Вхідна скринька'), desc: tt('Telegram-бот, пошта, браузер'), slots: [tt('Розділ'), tt('Палітра')] },
    { name: tt('Переклад'), desc: tt('Оригінал і переклад поруч'), slots: [tt('Панель'), tt('Меню')] },
    { name: tt('AI-теги'), desc: tt('Пропонує теги за змістом'), slots: [tt('Відомості'), tt('Меню')] },
  ]
</script>

<svelte:window onkeydown={(e) => app.modulesOpen && e.key === 'Escape' && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Модулі')}>
  <div class="hd">
    <h2>{tt('Модулі')}</h2>
    <p>{tt('Вимкнені модулі не завантажуються й не займають місця в інтерфейсі.')}</p>
  </div>
  {#each optional as m (m.id)}
    <label class="mr">
      <span class="mi"><Icon name="module" size={22} /></span>
      <span class="mt">
        <b>{m.name}</b>
        <span class="ds">{m.description}</span>
        <span class="tgs">{#each m.slots as s (s)}<span class="tg">{s}</span>{/each}</span>
      </span>
      <input type="checkbox" class="sw" role="switch" checked={registry.enabled[m.id]} onchange={(e) => toggleModule(m.id, e.currentTarget.checked)} aria-label={m.name} />
    </label>
  {/each}
  <div class="sec">{tt('У ядрі: завжди увімкнено')}</div>
  {#each core as m (m.id)}
    <div class="mr off">
      <span class="mi"><Icon name="module" size={22} /></span>
      <span class="mt">
        <b>{m.name}</b>
        <span class="ds">{m.description}</span>
        <span class="tgs">{#each m.slots as s (s)}<span class="tg">{s}</span>{/each}<span class="tg">{tt('Ядро')}</span></span>
      </span>
    </div>
  {/each}  {#each planned as m (m.name)}
    <div class="mr off">
      <span class="mi"><Icon name="module" size={22} /></span>
      <span class="mt">
        <b>{m.name}</b>
        <span class="ds">{m.desc}</span>
        <span class="tgs">{#each m.slots as s (s)}<span class="tg">{s}</span>{/each}<span class="tg">{tt('Незабаром')}</span></span>
      </span>
    </div>
  {/each}
  <div class="ft"><button class="pr" onclick={close}>{tt('Закрити')}</button></div>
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
    padding: 22px 24px 12px;
  }
  h2 {
    font-size: 24px;
    line-height: 30px;
    font-weight: 700;
  }
  .hd p {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .mr {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 12px 24px;
    border-top: 1px solid var(--bd);
    cursor: pointer;
  }
  .mr.off {
    opacity: 0.6;
    cursor: default;
  }
  .sec {
    padding: 12px 24px 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    border-top: 1px solid var(--bd);
  }
  .mi {
    width: 44px;
    height: 44px;
    border-radius: 14px;
    background: var(--fl2);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .mt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .mt b {
    font-size: 15px;
    line-height: 20px;
    font-weight: 600;
  }
  .ds {
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .tgs {
    display: flex;
    gap: 4px;
    margin-top: 6px;
    flex-wrap: wrap;
  }
  .tg {
    height: 20px;
    padding: 0 8px;
    border-radius: 10px;
    background: var(--fl2);
    font-size: 11px;
    line-height: 20px;
    color: var(--ink2);
  }
  .sw {
    appearance: none;
    width: 52px;
    height: 32px;
    border-radius: 16px;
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
    width: 24px;
    height: 24px;
    border-radius: 12px;
    background: var(--ink2);
    transition: left 160ms;
  }
  .sw:checked {
    background: var(--mk);
    border-color: var(--ink);
  }
  .sw:checked::after {
    left: 23px;
    background: var(--onmk);
  }
  .ft {
    padding: 16px 24px;
    border-top: 1px solid var(--bd);
  }
  .pr {
    width: 100%;
    height: 44px;
    border-radius: 22px;
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
    font-weight: 600;
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 18px;
  }
  :global(.desk) .mi {
    height: 30px;
    width: 30px;
    border-radius: 7px;
  }
  :global(.desk) .mt b {
    font-size: 13.5px;
  }
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
  :global(.desk) .hd {
    padding: 16px 20px 8px;
  }
  :global(.desk) .mr {
    padding: 9px 20px;
    gap: 12px;
  }
  :global(.desk) .sec {
    padding: 9px 20px 4px;
    font-size: 11px;
  }
  :global(.desk) .ft {
    padding: 10px 20px;
  }
  :global(.desk) .ds {
    font-size: 12px;
    line-height: 17px;
  }
  :global(.desk) .tgs {
    margin-top: 4px;
  }
  :global(.desk) .tg {
    height: 18px;
    line-height: 18px;
    border-radius: 6px;
    font-size: 10.5px;
  }</style>
