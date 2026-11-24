<script lang="ts">
  import { tt, LOCALE } from '../core/i18n'
  import { registry } from '../core/modules.svelte'
  import { app } from '../core/store.svelte'
  import { sync } from '../core/sync.svelte'

  // inline: у підвалі бічної панелі (комп'ютер); без нього: крапка в куті екрана (телефон)
  let { inline = false }: { inline?: boolean } = $props()
  // Стан синхронізації завжди на виду: видно, що працює, коли востаннє, і чи є помилка
  const hm = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })
  const kind = $derived(!sync.configured ? 'off' : sync.status === 'error' ? 'err' : sync.status === 'syncing' ? 'busy' : 'ok')
  const label = $derived(
    kind === 'off'
      ? tt('Не синхронізується')
      : kind === 'err'
        ? tt('Помилка синхронізації')
        : kind === 'busy'
          ? tt('Синхронізація…')
          : sync.pending > 0
            ? tt('Не надіслано: {pending}', { pending: sync.pending })
            : sync.last
              ? tt('Синхронізовано {format}', { format: hm.format(sync.last) })
              : tt('Підключено'),
  )
  /** Короткий підпис для вузької бічної панелі: лише час, лічильник чи стан */
  const short = $derived(kind === 'off' ? tt('Офлайн') : kind === 'err' ? tt('Помилка') : kind === 'busy' ? '…' : sync.pending > 0 ? `↑${sync.pending}` : sync.last ? hm.format(sync.last) : tt('ОК'))
</script>

{#if registry.enabled['sync']}
  <button class="badge {kind}" class:inline title={kind === 'err' ? sync.error : label} aria-label={label} onclick={() => (app.syncOpen = true)}>
    <span class="dot"></span>
    <span class="txt">{label}</span>
    <span class="short">{short}</span>
  </button>
{/if}

<style>
  .badge {
    position: fixed;
    z-index: 30;
    left: 12px;
    bottom: 12px;
    height: 28px;
    padding: 0 12px 0 10px;
    border-radius: 14px;
    border: 1px solid var(--bd);
    background: var(--fl);
    color: var(--ink2);
    font-size: 12px;
    display: flex;
    align-items: center;
    gap: 7px;
    box-shadow: var(--sh);
  }
  .badge.inline {
    position: static;
    height: 22px;
    padding: 0 6px;
    margin-left: -6px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    box-shadow: none;
    font-size: 11px;
    min-width: 0;
    max-width: 100%;
  }
  .badge.inline:hover {
    background: var(--hv);
  }
  .badge.inline .txt {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .short {
    display: none;
  }
  @container (max-width: 215px) {
    .badge.inline .txt {
      display: none;
    }
    .badge.inline .short {
      display: inline;
    }
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ink2);
  }
  .ok .dot {
    background: #2e9e5b;
  }
  .busy .dot {
    background: #d9a400;
    animation: pulse 1s ease-in-out infinite;
  }
  .err {
    color: var(--dg);
    border-color: var(--dg);
  }
  .err .dot {
    background: var(--dg);
  }
  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }
  /* На телефоні лишається лише крапка в куті, щоб не займати місце */
  :global(.phone) .badge {
    left: auto;
    right: 10px;
    bottom: auto;
    top: calc(env(safe-area-inset-top, 0px) + 6px);
    width: 22px;
    height: 22px;
    padding: 0;
    justify-content: center;
    background: transparent;
    border: 0;
    box-shadow: none;
  }
  /* Світлофор лише показує стан: не перехоплює дотики, щоб не заважати кнопці «Ще» під ним */
  :global(.phone) .badge {
    pointer-events: none;
  }
  :global(.phone) .txt {
    display: none;
  }
</style>
