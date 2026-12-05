<script lang="ts">
  import { tt, LOCALE } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { onMount } from 'svelte'
  import { renderMarkdown } from '../core/markdown'
  import { app } from '../core/store.svelte'
  import { sync, WEB_URL } from '../core/sync.svelte'
  import { buildDate, changelogs, codenameOf, freshChangelog, isNewerLog, isTauri, serverInfo, webVersion, windowsVersion } from '../core/version'

  let winVersion = $state<string | null>(null)
  let tab = $state<'web' | 'windows' | 'server'>(isTauri ? 'windows' : 'web')
  let srvVersion = $state<string | null>(null)
  // Журнали, вбудовані в збірку; у Windows-застосунку їх замінюють свіжі з веб-хоста
  let logs = $state({ ...changelogs })

  onMount(() => {
    if (isTauri) {
      for (const part of ['web', 'windows', 'server'] as const) void freshChangelog(WEB_URL, part).then((t) => t && (logs[part] = t))
    }
    windowsVersion().then((v) => (winVersion = v))
    if (sync.url) void serverInfo(sync.url).then((s) => (srvVersion = s?.version ?? null))
  })
  const webName = codenameOf(changelogs.web, webVersion)
  const winName = $derived(codenameOf(changelogs.windows, winVersion))

  const close = () => (app.aboutOpen = false)
  const date = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const html = $derived(renderMarkdown(logs[tab]))
  const ahead = $derived(isTauri && tab === 'web' && isNewerLog(logs.web, changelogs.web))
</script>

<svelte:window onkeydown={(e) => app.aboutOpen && e.key === 'Escape' && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Про застосунок')}>
  <div class="hd">
    <h2>Mnemos Note</h2>
    <div class="vers">
      <div><span>{tt('Веб-частина')}</span><b>v{webVersion}{#if webName} «{webName}»{/if}</b><small>{tt('збірка {format}', { format: date.format(buildDate) })}</small></div>
      {#if isTauri}
        <div><span>{tt('Windows-застосунок')}</span><b>{winVersion ? `v${winVersion}` : '…'}{#if winName} «{winName}»{/if}</b></div>
      {/if}
      {#if srvVersion}
        <div><span>{tt('Сервер синхронізації')}</span><b>v{srvVersion}</b></div>
      {/if}
    </div>
  </div>

  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === 'web'} class:on={tab === 'web'} onclick={() => (tab = 'web')}>{tt('Журнал веб-версії')}</button>
    <button role="tab" aria-selected={tab === 'windows'} class:on={tab === 'windows'} onclick={() => (tab = 'windows')}>{tt('Журнал Windows')}</button>
    <button role="tab" aria-selected={tab === 'server'} class:on={tab === 'server'} onclick={() => (tab = 'server')}>{tt('Журнал сервера')}</button>
  </div>

  <div class="log md">
    {#if ahead}<p class="ahead">{tt('Записи, новіші за {v}, поки є лише у веб-версії: у застосунок вони потраплять з новим інсталятором.', { v: webVersion })}</p>{/if}
    {@html html}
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
    display: flex;
    flex-direction: column;
    width: min(520px, calc(100vw - 24px));
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
    max-height: 86%;
  }
  .hd {
    padding: 22px 24px 8px;
    flex: none;
  }
  h2 {
    font-size: 24px;
    line-height: 30px;
    font-weight: 700;
  }
  .vers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
    margin-top: 10px;
  }
  .vers div {
    display: flex;
    flex-direction: column;
  }
  .vers span {
    font-size: 12px;
    color: var(--ink2);
  }
  .vers b {
    font-size: 20px;
    line-height: 26px;
  }
  .vers small {
    font-size: 12px;
    color: var(--ink2);
  }
  .tabs {
    display: flex;
    gap: 6px;
    padding: 8px 24px;
    border-top: 1px solid var(--bd);
    flex: none;
  }
  .tabs button {
    height: 34px;
    padding: 0 14px;
    border-radius: 17px;
    border: 1px solid var(--bd);
    font-size: 13px;
  }
  .tabs button.on {
    background: var(--mk);
    color: var(--onmk);
    border-color: transparent;
    font-weight: 600;
  }
  .log {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 4px 24px 12px;
    font-family: var(--ui);
    font-size: 14px;
    line-height: 21px;
  }
  .ahead {
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .log :global(h2) {
    font-size: 16px;
    margin: 16px 0 2px;
  }
  .log :global(h3) {
    font-size: 12px;
    color: var(--ink2);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin: 8px 0 2px;
  }
  .log :global(ul) {
    margin: 0 0 4px;
    padding-left: 20px;
  }
  .log :global(li) {
    margin: 2px 0;
  }
  .ft {
    padding: 12px 24px 20px;
    border-top: 1px solid var(--bd);
    flex: none;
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
  :global(.desk) .vers b {
    font-size: 16px;
  }
  :global(.desk) .tabs button {
    height: 28px;
    border-radius: 8px;
  }
  :global(.desk) .log :global(h2) {
    font-size: 14px;
  }
  :global(.desk) .pr {
    height: 30px;
    border-radius: 8px;
  }
</style>
