<script lang="ts">
  import { notify } from './core/store.svelte'
  import { syncNow } from './core/sync.svelte'
  import { tt } from './core/i18n'
  import { onMount } from 'svelte'
  import { initModalFocus } from './ui/modalfocus'
  import { parseClip } from './core/clip'
  import {
    app,
    createNote,
    flushPending,
    init,
    openNote,
    retrySave,
    updateNote,
  } from './core/store.svelte'
  import { registerBuiltinModules } from './modules'
  import { registry } from './core/modules.svelte'
  import AboutDialog from './ui/AboutDialog.svelte'
  import { toastPlace } from './ui/toastplace'
  import ShortcutsDialog from './ui/ShortcutsDialog.svelte'
  import ContextMenu from './ui/ContextMenu.svelte'
  import Desktop from './ui/Desktop.svelte'
  import EmojiPopover from './ui/EmojiPopover.svelte'
  import ImageDialog from './ui/ImageDialog.svelte'
  import { imageEdit } from './core/imageedit.svelte'
  import Icon from './ui/Icon.svelte'
  import ModulesDialog from './ui/ModulesDialog.svelte'
  import Palette from './ui/Palette.svelte'
  import Phone from './ui/Phone.svelte'
  import Picker from './ui/Picker.svelte'
  import SyncBadge from './ui/SyncBadge.svelte'
  import SyncDialog from './ui/SyncDialog.svelte'
  import LockDialog from './ui/LockDialog.svelte'
  import Recorder from './ui/Recorder.svelte'
  import AskDialog from './ui/AskDialog.svelte'
  import QuickCapture from './ui/QuickCapture.svelte'
  import E2EDialog from './ui/E2EDialog.svelte'
  import ReminderDialog from './ui/ReminderDialog.svelte'
  import ScanDialog from './ui/ScanDialog.svelte'
  import ToolsDialog from './ui/ToolsDialog.svelte'
  import PhoneDock from './ui/PhoneDock.svelte'
  import { iosBrowser } from './core/docscroll'
  import SettingsDialog from './ui/SettingsDialog.svelte'
  import TagManager from './ui/TagManager.svelte'
  import IconPicker from './ui/IconPicker.svelte'
  import TagPicker from './ui/TagPicker.svelte'
  import LinkPicker from './ui/LinkPicker.svelte'
  import ShareDialog from './ui/ShareDialog.svelte'
  import VersionsDialog from './ui/VersionsDialog.svelte'
  import TitleBar from './ui/TitleBar.svelte'
  import Tooltips from './ui/Tooltips.svelte'
  import UpdateBanner from './ui/UpdateBanner.svelte'
  import LoginBanner from './ui/LoginBanner.svelte'
  import { startReminders } from './core/reminders'
  import { startTrashCleanup } from './core/trash.svelte'
  import { startBackups } from './core/backup'
  import { startUpdateChecks } from './core/updater.svelte'
  import { startWebUpdateChecks } from './core/webupdate.svelte'

  // Модулі реєструємо до запуску, щоб вони встигли отримати подію app:ready
  registerBuiltinModules()

  // Усередині Windows-застосунку (Tauri) показуємо власну смугу вікна
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

  // Запуск із посилання: ?capture=1 (ярлик на значку застосунку, Shortcuts на iPhone)
  // або ?title=…&text=…&url=… (меню «Поділитися» в Android): відкриваємо «Швидку нотатку»
  function launchCapture() {
    // Веб-кліпер: «#clip=…» з кнопки-закладки
    const clip = parseClip(location.hash)
    if (clip !== null) {
      app.captureText = clip
      app.captureOpen = true
      history.replaceState(null, '', location.pathname + location.search)
      return
    }
    const q = new URLSearchParams(location.search)
    const parts = [q.get('title'), q.get('text'), q.get('url')].filter((s): s is string => !!s?.trim())
    if (!q.has('capture') && !parts.length) return
    app.captureText = [...new Set(parts)].join('\n')
    app.captureOpen = true
    history.replaceState(null, '', location.pathname + location.hash)
  }

  onMount(initModalFocus)
  onMount(() => {
    const onHash = () => location.hash.startsWith('#clip=') && launchCapture()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  })

  onMount(() => {
    void Promise.resolve(init()).then(launchCapture)
    const stopReminders = startReminders()
    const stopTrash = startTrashCleanup()
    const stopBackups = startBackups()
    // Швидка нотатка: Ctrl+Alt+N у Windows (глобальне сполучення) піднімає вікно й створює нову нотатку
    let unlistenQuick: (() => void) | undefined
    if (isTauri) {
      import('@tauri-apps/api/event')
        .then(({ listen }) => listen('quick-note', () => openNote(createNote({ collectionId: 'inbox' }).id)))
        .then((off) => (unlistenQuick = off))
        .catch(() => {})
    }

    // Вузький екран = телефон; широкий = вистачає місця на список і «Відомості» разом
    const mqPhone = window.matchMedia('(max-width: 900px)')
    const mqWide = window.matchMedia('(min-width: 1360px)')
    const syncMq = () => {
      app.phone = mqPhone.matches
      app.wide = mqWide.matches
    }
    syncMq()
    mqPhone.addEventListener('change', syncMq)
    mqWide.addEventListener('change', syncMq)
    // Запасний шлях: у фоновій вкладці медіазапити можуть не спрацювати вчасно
    window.addEventListener('resize', syncMq)

    // Застосунок слідує за видимою областю: на iPhone клавіатура не закриває нижні панелі
    const vv = window.visualViewport
    const syncViewport = () => {
      const root = document.documentElement.style
      root.setProperty('--app-h', `${vv ? vv.height : window.innerHeight}px`)
      root.setProperty('--app-top', `${vv ? vv.offsetTop : 0}px`)
      // Висота клавіатури: у режимі прокрутки сторінки панель редагування має стояти над нею
      const kb = vv ? window.innerHeight - vv.height - vv.offsetTop : 0
      root.setProperty('--kb', `${kb > 80 ? kb : 0}px`)
      // Повна висота клавіатури (не залежить від того, чи Safari зсунув видиму область)
      const full = vv ? window.innerHeight - vv.height : 0
      root.setProperty('--kbh', `${full > 80 ? full : 0}px`)
      document.documentElement.classList.toggle('kbd', full > 80)
    }
    syncViewport()
    vv?.addEventListener('resize', syncViewport)
    vv?.addEventListener('scroll', syncViewport)
    window.addEventListener('resize', syncViewport)

    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      // Клавіші за фізичним положенням (KeyN…): гарячі клавіші працюють і з кириличною розкладкою
      const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase()
      if (e.altKey && e.shiftKey && k === 'n') {
        e.preventDefault()
        app.captureOpen = !app.captureOpen
      } else if (e.altKey && k === 'n') {
        e.preventDefault()
        openNote(createNote().id)
      } else if (e.altKey && k === 'd') {
        e.preventDefault()
        if (registry.enabled['diary']) app.tool = 'diary'
      } else if (mod && k === 'k') {
        e.preventDefault()
        app.paletteOpen = !app.paletteOpen
      } else if (mod && e.shiftKey && k === 'p') {
        e.preventDefault()
        const cur = app.notes.find((n) => n.id === app.selectedId)
        if (cur && cur.deletedAt === null) updateNote(cur.id, { pinned: !cur.pinned })
      } else if (mod && e.shiftKey && k === 'l') {
        e.preventDefault()
        if (app.selectedId) app.linkPicker = true
      } else if (mod && e.key === ',') {
        e.preventDefault()
        app.modulesOpen = true
      } else if (mod && !e.shiftKey && k === 's') {
        e.preventDefault()
        // Нотатки зберігаються самі; Ctrl+S лише одразу дописує набране й запускає синхронізацію
        flushPending()
        void syncNow()
        notify(tt('Збережено'))
      }
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushPending()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pagehide', flushPending)
    document.addEventListener('visibilitychange', onHide)
    // Підвантажуємо редактор у фоні, щоб перша нотатка відкривалась миттєво й без інтернету
    const warm = setTimeout(() => void import('./core/tiptap'), 2500)
    const stopUpdates = startUpdateChecks()
    const stopWebUpdates = startWebUpdateChecks()
    return () => {
      clearTimeout(warm)
      stopReminders()
      stopTrash()
      stopBackups()
      unlistenQuick?.()
      stopUpdates()
      stopWebUpdates()
      mqPhone.removeEventListener('change', syncMq)
      mqWide.removeEventListener('change', syncMq)
      window.removeEventListener('resize', syncMq)
      vv?.removeEventListener('resize', syncViewport)
      vv?.removeEventListener('scroll', syncViewport)
      window.removeEventListener('resize', syncViewport)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pagehide', flushPending)
      document.removeEventListener('visibilitychange', onHide)
    }
  })

  // Safari на iPhone: прокручується сама сторінка, щоб вміст було видно під панеллю адреси.
  // Граф і дошка мають власний рух по екрану, тож лишаються як є
  const flows = iosBrowser()
  $effect(() => {
    const sheet = !!app.settingsOpen || app.tool === 'diary' || app.tool === 'joint'
    const on = flows && app.phone && app.ready && (!app.tool || app.tool === 'diary' || app.tool === 'joint')
    const root = document.documentElement.classList
    root.toggle('docscroll', on)
    // Щоденник, Планер і Налаштування стають самою сторінкою
    root.toggle('docsheet', on && sheet)
  })
  $effect(() => {
    // Новий екран починається зверху
    void [app.pane, app.view, app.selectedId, app.tool, app.settingsOpen]
    if (flows) window.scrollTo(0, 0)
  })
</script>

<div class="app" class:phone={app.phone} class:desk={!app.phone}>
  {#if isTauri}<TitleBar />{/if}
  {#if app.ready}
    <div class="content" class:bar={isTauri}>
      {#if app.phone}<Phone />{:else}<Desktop />{/if}
    </div>
    {#if app.phone && app.pane !== 'editor' && (!app.tool || app.tool === 'diary' || app.tool === 'joint')}<PhoneDock />{/if}
    <ContextMenu />
    <Picker />
    {#each registry.overlays as o (o.moduleId + o.id)}{@const Overlay = o.component}<Overlay />{/each}
    <EmojiPopover />
    {#if app.paletteOpen}<Palette />{/if}
    {#if app.modulesOpen}<ModulesDialog />{/if}
    {#if app.syncOpen}<SyncDialog />{/if}
    {#if app.aboutOpen}<AboutDialog />{/if}
    {#if app.keysOpen}<ShortcutsDialog />{/if}
    {#if app.versionsFor}<VersionsDialog />{/if}
    {#if app.shareFor}<ShareDialog />{/if}
    {#if app.remindFor}<ReminderDialog />{/if}
    {#if app.scanFor}<ScanDialog />{/if}
    {#if imageEdit.open}<ImageDialog />{/if}
    {#if app.lockFor}<LockDialog />{/if}
    {#if app.captureOpen}<QuickCapture />{/if}
    {#if app.recordFor}<Recorder />{/if}
    {#if app.e2eOpen}<E2EDialog />{/if}
    {#if app.tool && app.phone}{#key app.tool}<ToolsDialog />{/key}{/if}
    {#if app.settingsOpen}<SettingsDialog />{/if}
    {#if app.tagsOpen}<TagManager />{/if}
    {#if app.tagPicker}<TagPicker />{/if}
    {#if app.iconPicker}<IconPicker />{/if}
    {#if app.linkPicker}<LinkPicker />{/if}
    {#if app.phone}<SyncBadge />{/if}
    <Tooltips />
    <UpdateBanner />
    <LoginBanner />
  {:else}
    <div class="skel" aria-label={tt('Завантаження')}>
      <div class="sk t"></div>
      <div class="card"><div class="sk a"></div><div class="sk b"></div><div class="sk c"></div></div>
      <div class="card"><div class="sk a"></div><div class="sk b"></div><div class="sk c"></div></div>
    </div>
  {/if}

  <AskDialog />

  {#if app.error}
    <div class="slot" use:toastPlace>
      <div class="toast" role="alert">
        <Icon name="warn" size={22} />
        <div>{tt('Не вдалося зберегти. Нотатка лишилась на пристрої.')}</div>
        <button onclick={retrySave}>{tt('Повторити')}</button>
      </div>
    </div>
  {:else if app.notice}
    <div class="slot" use:toastPlace>
      <div class="toast" role="status"><div>{app.notice}</div></div>
    </div>
  {/if}
</div>

<style>
  .content {
    position: absolute;
    inset: 0;
  }
  .content.bar {
    top: 32px;
  }
  /* Смуга, в якій повідомлення стоїть по центру; точне місце задає toastPlace */
  .slot {
    position: fixed;
    z-index: 70;
    left: 0;
    right: 0;
    bottom: max(96px, env(safe-area-inset-bottom));
    display: flex;
    justify-content: center;
    padding: 0 16px;
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    width: fit-content;
    max-width: min(420px, 100%);
    padding: 10px 18px;
    border-radius: 24px;
    background: var(--inv);
    color: var(--oninv);
    display: flex;
    align-items: center;
    gap: 12px;
    box-shadow: var(--sh);
    animation: pop 160ms ease-out;
  }
  .toast div {
    min-width: 0;
    font-size: 13px;
    line-height: 18px;
  }
  .toast button {
    height: 36px;
    padding: 0 14px;
    border-radius: 18px;
    background: var(--mk);
    color: var(--onmk);
    font-weight: 600;
    font-size: 13px;
  }
  .toast[role='alert'] {
    padding-right: 10px;
  }
  :global(.desk) .slot {
    bottom: 32px;
  }
  .skel {
    padding: 72px 16px 0;
    max-width: 640px;
    margin: 0 auto;
  }
  .sk {
    height: 12px;
    border-radius: 6px;
    background: var(--fl2);
  }
  .sk.t {
    height: 32px;
    width: 40%;
    margin: 0 4px 24px;
  }
  .card {
    background: var(--fl);
    border: 1px solid var(--bd);
    border-radius: 20px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 10px;
  }
  .a {
    width: 58%;
    height: 16px;
  }
  .b {
    width: 92%;
  }
  .c {
    width: 46%;
  }
</style>
