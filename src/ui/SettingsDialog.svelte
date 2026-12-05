<script lang="ts">
  import { docScrolls } from '../core/docscroll'
  import { pill } from './pill'
  import { alertBox, confirmBox } from '../core/ask.svelte'
  import { tt, LOCALE, lang, LANGS, setLang } from '../core/i18n'
  import { onMount } from 'svelte'
  import { importDialog, safely } from '../core/menus'
  import { registry, toggleModule } from '../core/modules.svelte'
  import { notifyState, testNotification, type NotifyState } from '../core/reminders'
  import { app, notify, setFont, setNoteFont, setProfile, setRemindUi, setTheme, UI_FONTS } from '../core/store.svelte'
  import { PREF_GROUPS, prefsState, setSyncGroup } from '../core/prefs.svelte'
  import { e2e } from '../core/e2e.svelte'
  import Backups from './Backups.svelte'
  import { bookmarklet } from '../core/clip'
  import { WEB_URL } from '../core/sync.svelte'
  import ServerUsage from './ServerUsage.svelte'
  import { cleanTrash, expiredTrash, setTrashDays, trash, TRASH_OPTIONS } from '../core/trash.svelte'
  import { touchPref } from '../core/prefs.svelte'
  import { account, deleteAccount, disablePush, enablePush, pushActive, pushSupported, signOut, sync } from '../core/sync.svelte'
  import { exportFullBackup, exportJson, exportZip } from '../core/transfer'
  import { checkForUpdate, installUpdate, updater } from '../core/updater.svelte'
  import { buildDate, isTauri, webVersion, windowsVersion } from '../core/version'
  import AdminPanel from './AdminPanel.svelte'
  import Avatar from './Avatar.svelte'
  import Logo from './Logo.svelte'
  import Icon from './Icon.svelte'

  // Одне вікно налаштувань: тема, дані (експорт, копія, імпорт), синхронізація, модулі, про застосунок.
  // На комп'ютері зліва розділи, справа вміст; на телефоні вікно відкривається одразу на потрібному розділі.
  const BASE = [
    { id: 'profile', label: tt('Профіль'), icon: 'pencil' },
    { id: 'view', label: tt('Вигляд'), icon: 'sliders' },
    { id: 'notify', label: tt('Сповіщення'), icon: 'bell' },
    { id: 'data', label: tt('Дані'), icon: 'save' },
    { id: 'sync', label: tt('Синхронізація'), icon: 'restore' },
    { id: 'modules', label: tt('Модулі'), icon: 'module' },
    { id: 'about', label: tt('Про застосунок'), icon: 'info' },
  ] as const
  // Адміністрування бачить лише адміністратор сервера
  const SECTIONS = $derived(account.admin ? [...BASE.slice(0, 6), { id: 'admin', label: tt('Адміністрування'), icon: 'sliders' }, ...BASE.slice(6)] : [...BASE])
  // На телефоні налаштування як в iOS: спершу список розділів, потім сторінка розділу з кнопкою «Назад»
  let cur = $state<string>(app.settingsOpen && app.settingsOpen !== 'list' ? app.settingsOpen : 'view')
  let page = $state<'list' | 'detail'>(app.settingsOpen === 'list' ? 'list' : 'detail')
  const close = () => (app.settingsOpen = null)

  // Веб-кліпер. У браузері кнопка веде на цей самий застосунок, у Windows-застосунку: на веб-версію того ж сервера
  const clipper = bookmarklet(isTauri ? WEB_URL : location.origin + location.pathname)
  /** href задаємо тут: таку кнопку можна перетягнути на панель закладок, а клік у застосунку нічого не виконує */
  const asBookmark = (a: HTMLAnchorElement) => a.setAttribute('href', clipper)
  async function copyClipper() {
    try {
      await navigator.clipboard.writeText(clipper)
      notify(tt('Скопійовано. Створіть закладку й вставте це замість адреси.'))
    } catch {
      notify(tt('Не вдалося скопіювати'))
    }
  }
  $effect(() => {
    const to = app.settingsOpen
    if (to?.startsWith('mod:')) {
      cur = to
      page = 'detail'
    }
  })
  let q = $state('')
  async function fullBackup() {
    const missing = await exportFullBackup()
    if (missing) notify(tt('У копію не потрапили файли, яких немає на пристрої та сервері: {n}', { n: missing }))
  }
  async function chooseTrash(days: number) {
    // Новий строк одразу зачепив би старі нотатки: спершу питаємо
    const n = expiredTrash(days).length
    if (n && !(await confirmBox(tt('У кошику є нотатки, старші за цей строк: {n}. Видалити їх назавжди?', { n }), { ok: tt('Видалити'), danger: true }))) return
    setTrashDays(days)
    touchPref('settings.trashDays')
    cleanTrash()
  }
  const optional = $derived(registry.list.filter((m) => !m.core))
  // Підключені (увімкнені) модулі: окремі пункти під «Про застосунок»
  const connected = $derived(optional.filter((m) => registry.enabled[m.id]))
  const curMod = $derived(cur.startsWith('mod:') ? optional.find((m) => m.id === cur.slice(4)) : undefined)
  const title = $derived(curMod ? curMod.name : q.trim() ? tt('Пошук') : (SECTIONS.find((s) => s.id === cur)?.label ?? tt('Налаштування')))

  // Пошук налаштувань: за назвою й описом пунктів та модулів
  const INDEX = [
    { s: 'profile', t: tt('Акаунт, вхід через Google, вихід'), k: tt('профіль google гугл вхід вийти акаунт') },
    { s: 'profile', t: tt('Ім\'я'), k: tt('імя ім\'я name') },
    { s: 'profile', t: tt('Фото профілю'), k: tt('фото аватар зображення') },
    { s: 'view', t: tt('Тема (світла, темна)'), k: tt('тема світла темна колір вигляд') },
    { s: 'view', t: tt('Шрифт інтерфейсу'), k: tt('шрифт font вигляд') },
    { s: 'notify', t: tt('Системні сповіщення, пробне сповіщення'), k: tt('сповіщення нагадування дозвіл') },
    { s: 'notify', t: tt('Нагадування в нотатці, зворотний відлік'), k: tt('чип відлік нагадування') },
    { s: 'data', t: tt('Експорт усіх нотаток (ZIP)'), k: tt('експорт zip markdown word docx txt') },
    { s: 'data', t: tt('Резервна копія (JSON)'), k: tt('копія бекап backup json') },
    { s: 'data', t: tt('Імпорт файлів і папки'), k: tt('імпорт keep evernote obsidian notion') },
    { s: 'data', t: tt('Веб-кліпер'), k: tt('кліпер закладка зберегти сторінку виділене clipper') },
    { s: 'sync', t: tt('Синхронізація, підключення й пристрої'), k: tt('сервер пристрої sync') },
    { s: 'sync', t: tt('Що синхронізувати з профілем'), k: tt('групи налаштування синхронізація профіль') },
    { s: 'modules', t: tt('Увімкнення й вимкнення модулів'), k: tt('модулі ядро перемикач') },
    { s: 'about', t: tt('Версія, оновлення, журнал змін'), k: tt('версія оновити оновлення changelog') },
  ]
  const hits = $derived.by(() => {
    const w = q.trim().toLowerCase()
    if (!w) return []
    const secs = INDEX.filter((i) => (i.t + ' ' + i.k).toLowerCase().includes(w)).map((i) => ({ id: i.s, text: i.t, where: SECTIONS.find((s) => s.id === i.s)?.label ?? '' }))
    const mods = optional.filter((m) => (m.name + ' ' + m.description).toLowerCase().includes(w)).map((m) => ({ id: registry.enabled[m.id] ? 'mod:' + m.id : 'modules', text: m.name, where: tt('Модулі') }))
    return [...secs, ...mods]
  })
  function go(id: string) {
    cur = id
    q = ''
    page = 'detail'
  }

  const themes = [
    { key: 'auto', label: tt('Як у системі') },
    { key: 'light', label: tt('Світла «Папір»') },
    { key: 'dark', label: tt('Темна «Чорнило»') },
  ] as const
  /** Фото профілю: обрізаємо до квадрата й стискаємо до 128 px, щоб воно легко влізло в сховище */
  function pickPhoto() {
    const inp = document.createElement('input')
    inp.type = 'file'
    inp.accept = 'image/*'
    inp.onchange = async () => {
      const file = inp.files?.[0]
      if (!file) return
      try {
        const bmp = await createImageBitmap(file)
        const side = Math.min(bmp.width, bmp.height)
        const cv = document.createElement('canvas')
        cv.width = cv.height = 128
        cv.getContext('2d')?.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 128, 128)
        setProfile({ photo: cv.toDataURL('image/jpeg', 0.85) })
      } catch {
        void alertBox(tt('Не вдалося прочитати це зображення.'))
      }
    }
    inp.click()
  }
  const hm = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })
  const syncText = $derived(
    !sync.configured
      ? tt('Сервер не підключено. Нотатки зберігаються лише на цьому пристрої.')
      : sync.status === 'error'
        ? tt('Помилка синхронізації: {error}', { error: sync.error })
        : sync.status === 'syncing'
          ? tt('Синхронізація…')
          : sync.pending > 0
            ? tt('Не надіслано нотаток: {pending}', { pending: sync.pending })
            : sync.last
              ? tt('Синхронізовано о {format}', { format: hm.format(sync.last) })
              : tt('Підключено'),
  )
  let winVersion = $state<string | null>(null)
  onMount(() => void windowsVersion().then((v) => (winVersion = v)))

  // Системні сповіщення: стан дозволу й пробне сповіщення
  let ns = $state<NotifyState | null>(null)
  const refreshNs = () => void notifyState().then((s) => (ns = s))
  onMount(refreshNs)
  const nsText = $derived(
    !ns
      ? tt('Перевіряю…')
      : ns.state === 'granted'
        ? tt('Сповіщення дозволено')
        : ns.state === 'denied'
          ? ns.where === 'windows'
            ? tt('Windows блокує сповіщення для Mnemos Note')
            : tt('Браузер заблокував сповіщення для цього сайту')
          : ns.state === 'unsupported'
            ? tt('Цей браузер не підтримує системні сповіщення')
            : tt('Дозвіл ще не надано: натисніть «Надіслати пробне сповіщення»'),
  )
  let delMsg = $state('')
  async function removeProfile() {
    if (!(await confirmBox(tt('Видалити профіль «{email}» і всі його дані на сервері (нотатки, теки, картинки, версії, посилання)? Це не можна скасувати. Нотатки на цьому пристрої лишаться.', { email: account.email }), { ok: tt('Видалити'), danger: true }))) return
    if (!(await confirmBox(tt('Остаточно видалити профіль на сервері?'), { ok: tt('Видалити назавжди'), danger: true }))) return
    delMsg = (await deleteAccount()) ?? ''
  }
  let pushOn = $state(pushActive())
  let pushBusy = $state(false)
  let pushMsg = $state('')
  async function togglePush() {
    pushBusy = true
    pushMsg = ''
    if (pushOn) {
      await disablePush()
      pushOn = false
    } else {
      const why = await enablePush()
      pushOn = !why
      pushMsg = why ?? ''
    }
    pushBusy = false
  }
  async function testNotify() {
    const why = await testNotification()
    refreshNs()
    notify(why ?? tt('Пробне сповіщення надіслано'))
  }
  const fmt = [
    { key: 'md', label: 'Markdown (.md)' },
    { key: 'docx', label: 'Word (.docx)' },
    { key: 'txt', label: tt('Текст (.txt)') },
  ] as const

  // Коли прокручується вся сторінка, новий розділ починається зверху
  $effect(() => {
    void [page, cur]
    if (docScrolls()) window.scrollTo(0, 0)
  })
</script>

<svelte:window onkeydown={(e) => app.settingsOpen && e.key === 'Escape' && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" class:navkeep={app.phone} role="dialog" aria-modal="true" aria-label={tt('Налаштування')}>
  <nav class="nav" aria-label={tt('Розділи налаштувань')}>
    <h2>{tt('Налаштування')}</h2>
    {#each SECTIONS as s (s.id)}
      <button class="si" class:on={cur === s.id && !q.trim()} onclick={() => go(s.id)}><Icon name={s.icon} size={20} /><span>{s.label}</span></button>
    {/each}
    {#if connected.length}
      <span class="nl">{tt('Підключені модулі')}</span>
      {#each connected as m (m.id)}
        <button class="si sub" class:on={cur === 'mod:' + m.id && !q.trim()} onclick={() => go('mod:' + m.id)}><Icon name="module" size={16} /><span>{m.name}</span></button>
      {/each}
    {/if}
  </nav>
  <section class="pane">
    <div class="ph">
      {#if app.phone && page === 'detail' && !q.trim()}
        <button class="bk" onclick={() => (page = 'list')}><Icon name="chev-l" size={22} />{tt('Налаштування')}</button>
        <h3 class="mid">{title}</h3>
      {:else}
        <h3>{app.phone ? tt('Налаштування') : title}</h3>
      {/if}
      <input class="srch" type="search" bind:value={q} placeholder={tt('Пошук налаштувань')} aria-label={tt('Пошук налаштувань')} />
      {#if !app.phone}<button class="x cbtn" aria-label={tt('Закрити')} onclick={close}><Icon name="close" size={20} /></button>{/if}
    </div>
    <div class="pb">
    {#if app.phone && (page === 'list' || q.trim())}
      <input class="srch2" type="search" bind:value={q} placeholder={tt('Пошук налаштувань')} aria-label={tt('Пошук налаштувань')} />
    {/if}
    {#if app.phone && page === 'list' && !q.trim()}
      <div class="gl">
        {#each SECTIONS as s (s.id)}
          <button class="gr" onclick={() => go(s.id)}><span class="gi"><Icon name={s.icon} size={18} /></span><span class="gt">{s.label}</span><Icon name="chev-r" size={16} /></button>
        {/each}
      </div>
      {#if connected.length}
        <span class="lb">{tt('Підключені модулі')}</span>
        <div class="gl">
          {#each connected as m (m.id)}
            <button class="gr" onclick={() => go('mod:' + m.id)}><span class="gi"><Icon name="module" size={18} /></span><span class="gt">{m.name}</span><Icon name="chev-r" size={16} /></button>
          {/each}
        </div>
      {/if}
    {:else if q.trim()}
      <div class="grp">
        {#if hits.length}
          {#each hits as h (h.id + h.text)}
            <button class="hit" onclick={() => go(h.id)}><b>{h.text}</b><small>{h.where}</small></button>
          {/each}
        {:else}
          <p class="hint">{tt('Нічого не знайдено за запитом «{trim}».', { trim: q.trim() })}</p>
        {/if}
      </div>
    {:else if curMod}
      {@const S = curMod.settings}
      <div class="grp">
        <label class="mr">
          <span class="mt"><b>{curMod.name}</b><small>{curMod.description}</small></span>
          <input type="checkbox" class="sw" role="switch" checked={registry.enabled[curMod.id]} onchange={(e) => toggleModule(curMod.id, e.currentTarget.checked)} aria-label={curMod.name} />
        </label>
      </div>
      {#if S && registry.enabled[curMod.id]}
        <div class="mbox"><S /></div>
      {:else if !registry.enabled[curMod.id]}
        <p class="hint">{tt('Модуль вимкнено. Увімкніть його, щоб бачити налаштування.')}</p>
      {:else}
        <div class="stub">
          <Icon name="module" size={28} />
          <b>{tt('У цього модуля немає налаштувань')}</b>
          <small>{tt('Він працює одразу після ввімкнення. Тут з\'являться параметри, коли вони будуть потрібні.')}</small>
        </div>
      {/if}
    {:else if cur === 'profile'}
      <div class="grp">
        <span class="lb">{tt('Акаунт')}</span>
        {#if account.id}
          <div class="acc">
            <Avatar size={36} google />
            <div class="ai"><b>{app.profile.name || account.gname || account.email}</b><small>{account.email}{account.admin ? tt(' · адміністратор') : ''}</small></div>
            <button class="bt" onclick={async () => (await confirmBox(tt('Вийти з профілю? Нотатки профілю лишаться на цьому пристрої й знову підтягнуться, коли ви увійдете.'), { ok: tt('Вийти') })) && signOut()}>{tt('Вийти')}</button>
          </div>
          <p class="hint">{tt('Нотатки, щоденник, ім\'я, фото й налаштування належать цьому профілю й синхронізуються між вашими пристроями.')}</p>
          <div class="row"><button class="bt dng" onclick={removeProfile}>{tt('Видалити профіль і дані на сервері…')}</button></div>
          {#if delMsg}<p class="hint" role="alert">{delMsg}</p>{/if}
        {:else}
          <div class="row"><button class="bt pr2" onclick={() => ((app.syncOpen = true), close())}>{tt('Увійти через Google')}</button></div>
          <p class="hint">{tt('Без входу нотатки лишаються лише на цьому пристрої. Після входу вони потраплять у ваш профіль на сервері й з\'являться на інших пристроях.')}</p>
        {/if}
      </div>
      {#if account.id}
        <div class="grp">
          <span class="lb">{tt('Шифрування')}</span>
          <p class="st"><i class="dot" class:ok={e2e.status === 'on'}></i>{e2e.status === 'on' ? tt('Наскрізне шифрування ввімкнено: сервер не бачить ваших нотаток.') : e2e.status === 'locked' ? tt('Профіль зашифровано, але на цьому пристрої немає ключа.') : tt('Вимкнено: нотатки на сервері лежать у відкритому вигляді.')}</p>
          <div class="row"><button class="bt" onclick={() => (app.e2eOpen = true)}>{e2e.status === 'on' ? tt('Ключ відновлення…') : e2e.status === 'locked' ? tt('Ввести фразу…') : tt('Увімкнути шифрування…')}</button></div>
        </div>
      {/if}
      <div class="grp">
        <span class="lb">{tt('Ім\'я')}</span>
        <input class="in" value={app.profile.name} placeholder={tt('Як вас звати')} aria-label={tt('Ім\'я')} oninput={(e) => setProfile({ name: e.currentTarget.value })} />
      </div>
      <div class="grp">
        <span class="lb">{tt('Фото')}</span>
        <div class="row pf">
          <Avatar size={48} />
          <button class="bt" onclick={pickPhoto}>{tt('Обрати фото…')}</button>
          {#if app.profile.photo}<button class="bt" onclick={() => setProfile({ photo: '' })}>{tt('Прибрати')}</button>{/if}
        </div>
        <p class="hint">{account.id ? tt('Ім\'я й фото синхронізуються з профілем. Спершу беруться з Google, потім можна змінити.') : tt('Профіль зберігається лише на цьому пристрої й показується внизу бічної панелі.')}</p>
      </div>
    {:else if cur === 'view'}
      <div class="grp">
        <span class="lb">{tt('Тема')}</span>
        <div use:pill class="seg" role="radiogroup" aria-label={tt('Тема')}>
          {#each themes as t (t.key)}
            <button role="radio" aria-checked={app.theme === t.key} class:on={app.theme === t.key} onclick={() => setTheme(t.key)}>{t.label}</button>
          {/each}
        </div>
      </div>
      <div class="grp">
        <span class="lb">{tt('Шрифт інтерфейсу')}</span>
        <div use:pill class="seg" role="radiogroup" aria-label={tt('Шрифт')}>
          {#each UI_FONTS as f (f.key)}
            <button role="radio" aria-checked={app.font === f.key} class:on={app.font === f.key} onclick={() => setFont(f.key)}>{f.label}</button>
          {/each}
        </div>
        <p class="hint">{tt('Це меню, списки й підписи.')}</p>
      </div>
      <div class="grp">
        <span class="lb">{tt('Мова')}</span>
        <div use:pill class="seg" role="radiogroup" aria-label={tt('Мова')}>
          {#each LANGS as l (l.key)}
            <button role="radio" aria-checked={lang === l.key} class:on={lang === l.key} onclick={() => lang !== l.key && setLang(l.key)}>{l.label}</button>
          {/each}
        </div>
        <p class="hint">{tt('Застосунок перезавантажиться після зміни мови.')}</p>
      </div>
      <div class="grp">
        <span class="lb">{tt('Шрифт нотаток')}</span>
        <div use:pill class="seg" role="radiogroup" aria-label={tt('Шрифт нотаток')}>
          <button role="radio" aria-checked={app.noteFont === 'ui'} class:on={app.noteFont === 'ui'} onclick={() => setNoteFont('ui')}>{tt('Як в інтерфейсі')}</button>
          <button role="radio" aria-checked={app.noteFont === 'serif'} class:on={app.noteFont === 'serif'} onclick={() => setNoteFont('serif')}>{tt('З засічками')}</button>
        </div>
      </div>
    {:else if cur === 'data'}
      <Backups />
      <div class="grp">
        <span class="lb">{tt('Очищення кошика')}</span>
        <div class="seg">
          {#each TRASH_OPTIONS as d (d)}<button class:on={trash.days === d} aria-pressed={trash.days === d} onclick={() => chooseTrash(d)}>{d ? tt('Через {d} днів', { d }) : tt('Ніколи')}</button>{/each}
        </div>
        <p class="hint">{tt('Нотатки, що лежать у кошику довше, видаляються назавжди на всіх пристроях.')}</p>
      </div>
      <div class="grp">
        <span class="lb">{tt('Експорт усіх нотаток (архів ZIP)')}</span>
        <div class="seg">
          {#each fmt as f (f.key)}<button onclick={() => safely(() => exportZip(f.key))}>{f.label}</button>{/each}
        </div>
      </div>
      <div class="grp">
        <span class="lb">{tt('Резервна копія')}</span>
        <div class="row">
          <button class="bt" onclick={() => safely(exportJson)}><Icon name="archive" size={18} />{tt('Лише нотатки (JSON)')}</button>
          <button class="bt" onclick={() => safely(fullBackup)}><Icon name="image" size={18} />{tt('З медіа (ZIP)')}</button>
        </div>
        <p class="hint">{tt('Копія нотаток і тек для відновлення в Mnemos Note через «Імпорт файлів…». «З медіа» додає картинки, аудіозаписи й прикріплені файли.')}</p>
        {#if e2e.status !== 'off'}<p class="hint">{tt('Увага: файл копії не зашифрований. Зберігайте його в надійному місці.')}</p>{/if}
      </div>
      <div class="grp">
        <span class="lb">{tt('Імпорт')}</span>
        <div class="row">
          <button class="bt" onclick={() => importDialog()}><Icon name="restore" size={18} />{tt('Імпорт файлів…')}</button>
          <button class="bt" onclick={() => importDialog(true)}><Icon name="folder" size={18} />{tt('Імпорт папки…')}</button>
        </div>
        <p class="hint">{tt('Google Keep, Evernote, Obsidian, Notion, Apple Notes (.md, .html, .txt), Word, копія Mnemos Note. Файли потрапляють у відкриту теку.')}</p>
      </div>
      <div class="grp">
        <span class="lb">{tt('Веб-кліпер')}</span>
        <div class="row">
          {#if !app.phone}
            <a class="bt" href="#clipper" draggable="true" use:asBookmark onclick={(e) => (e.preventDefault(), notify(tt('Перетягніть цю кнопку на панель закладок браузера')))}><Icon name="globe" size={18} />{tt('У Mnemos Note')}</a>
          {/if}
          <button class="bt" onclick={copyClipper}><Icon name="save" size={18} />{tt('Скопіювати код закладки')}</button>
        </div>
        <p class="hint">{tt('Зберігає виділений текст і адресу сторінки в нотатку. Перетягніть кнопку на панель закладок, а на будь-якій сторінці виділіть текст і натисніть цю закладку: відкриється «Швидка нотатка». Розширення не потрібне.')}</p>
      </div>
    {:else if cur === 'sync'}
      <div class="grp">
        <p class="st"><i class="dot" class:ok={sync.configured && sync.status !== 'error'} class:err={sync.status === 'error'}></i>{syncText}</p>
        <div class="row"><button class="bt" onclick={() => ((app.syncOpen = true), close())}><Icon name="restore" size={18} />{tt('Підключення й пристрої…')}</button></div>
        <p class="hint">{tt('Окрему нотатку можна залишити лише на цьому пристрої: «Відомості» → «Синхронізація».')}</p>
      </div>
      {#if sync.configured}<ServerUsage />{/if}
      {#if account.id}
        <div class="grp">
          <span class="lb">{tt('Що синхронізувати з профілем на цьому пристрої')}</span>
          {#each PREF_GROUPS as g (g.key)}
            <label class="mr">
              <span class="mt"><b>{g.label}</b><small>{g.hint}</small></span>
              <input type="checkbox" class="sw" role="switch" checked={prefsState.groups[g.key]} onchange={(e) => setSyncGroup(g.key, e.currentTarget.checked)} aria-label={g.label} />
            </label>
          {/each}
          <p class="hint">{tt('Нотатки синхронізуються завжди. Вимкнена група не надсилається на сервер і не змінюється зі сторони інших пристроїв.')}</p>
        </div>
      {/if}
    {:else if cur === 'admin'}
      <AdminPanel />
    {:else if cur === 'notify'}
      <div class="grp">
        <span class="lb">{tt('Системні сповіщення')}</span>
        <p class="st"><i class="dot" class:ok={ns?.state === 'granted'} class:err={ns?.state === 'denied'}></i>{nsText}</p>
        <div class="row"><button class="bt" onclick={testNotify}><Icon name="bell" size={16} />{tt('Надіслати пробне сповіщення')}</button></div>
        <p class="hint">{tt('Нагадування показуються на пристрої, де застосунок відкритий. У Windows сповіщення йдуть через систему: перевірте, що не ввімкнено режим «Не турбувати» чи «Фокусування».')}</p>
        <p class="hint">{tt('На iPhone сповіщення працюють у застосунку, доданому на екран «Початок». Щоб нагадування приходили й із закритим застосунком, увімкніть push нижче.')}</p>
      </div>
      {#if pushSupported()}
        <div class="grp">
          <span class="lb">{tt('Push-сповіщення (iPhone, коли застосунок закрито)')}</span>
          <p class="st"><i class="dot" class:ok={pushOn}></i>{pushOn ? tt('Push увімкнено: нагадування прийде, навіть коли застосунок закрито.') : tt('Push вимкнено на цьому пристрої.')}</p>
          <div class="row">
            {#if pushOn}
              <button class="bt" onclick={togglePush}>{tt('Вимкнути push на цьому пристрої')}</button>
            {:else}
              <button class="bt" onclick={togglePush} disabled={pushBusy}><Icon name="bell" size={16} />{tt('Увімкнути push на цьому пристрої')}</button>
            {/if}
          </div>
          {#if pushMsg}<p class="hint" role="alert">{pushMsg}</p>{/if}
          <p class="hint">{tt('Сервер надсилає нагадування нотаток; події щоденника поки нагадують лише коли застосунок відкрито.')}</p>
        </div>
      {/if}
      <div class="grp">
        <span class="lb">{tt('Нагадування в нотатці')}</span>
        <label class="mr">
          <span class="mt"><b>{tt('Показувати нагадування в нотатці')}</b><small>{tt('Помаранчевий чип із часом поруч із текою й датою зміни')}</small></span>
          <input type="checkbox" class="sw" role="switch" checked={app.remindChip} onchange={(e) => setRemindUi({ chip: e.currentTarget.checked })} aria-label={tt('Показувати нагадування в нотатці')} />
        </label>
        <label class="mr">
          <span class="mt"><b>{tt('Зворотний відлік')}</b><small>{tt('«через 12 хв» у чипі нагадування')}</small></span>
          <input type="checkbox" class="sw" role="switch" checked={app.remindCountdown} disabled={!app.remindChip} onchange={(e) => setRemindUi({ countdown: e.currentTarget.checked })} aria-label={tt('Зворотний відлік')} />
        </label>
      </div>
    {:else if cur === 'modules'}
      <div class="grp">
        <span class="lb">{tt('Додаткові модулі')}</span>
        {#each optional as m (m.id)}
          <div class="mod">
            <label class="mr">
              <span class="mt"><b>{m.name}</b><small>{m.description}</small></span>
              <input type="checkbox" class="sw" role="switch" checked={registry.enabled[m.id]} onchange={(e) => toggleModule(m.id, e.currentTarget.checked)} aria-label={m.name} />
            </label>
            {#if registry.enabled[m.id]}
              <button class="mset" onclick={() => go('mod:' + m.id)}><Icon name="chev-r" size={13} />{m.settings ? tt('Налаштування модуля') : tt('Про модуль')}</button>
            {/if}
          </div>
        {/each}
        {#if app.phone}
          <div class="row"><button class="bt" onclick={() => ((app.pane = 'views'), close())}><Icon name="graph" size={18} />{tt('Інструменти: дошка, граф та інші')}</button></div>
        {/if}
        <div class="row"><button class="bt" onclick={() => ((app.modulesOpen = true), close())}><Icon name="module" size={18} />{tt('Усі модулі й ядро…')}</button></div>
      </div>
    {:else}
      <div class="ab">
        <Logo size={64} />
        <b class="nm">Mnemos Note</b>
        <p class="vr">{tt('Версія {webVersion}', { webVersion })}{#if isTauri && winVersion} · Windows {winVersion}{/if}</p>
        <p class="bd">{tt('Збірка від {toLocaleDateString}', { toLocaleDateString: buildDate.toLocaleDateString(LOCALE) })}</p>
        <p class="us" role="status" class:er={updater.status === 'error'}>
          {#if !isTauri}{tt('Веб-версія оновлюється сама: достатньо оновити сторінку')}
          {:else if updater.status === 'checking'}{tt('Перевірка оновлень…')}
          {:else if updater.status === 'available'}{tt('Доступна версія {version}', { version: updater.version })}
          {:else if updater.status === 'downloading'}{tt('Завантаження {round}%', { round: Math.round(updater.progress * 100) })}
          {:else if updater.status === 'none'}{tt('У вас остання версія')}
          {:else if updater.status === 'error'}{updater.error}
          {:else}{tt('Оновлення перевіряються автоматично')}{/if}
        </p>
        {#if !isTauri}
          <button class="sm" onclick={() => location.reload()}>{tt('Оновити сторінку')}</button>
        {:else if updater.status === 'available'}
          <button class="sm pr" onclick={installUpdate}>{tt('Оновити зараз')}</button>
        {:else}
          <button class="sm" onclick={() => checkForUpdate(true)} disabled={updater.status === 'checking' || updater.status === 'downloading'}>{tt('Перевірити оновлення')}</button>
        {/if}
        <button class="ln" onclick={() => ((app.aboutOpen = true), close())}>{tt('Журнал змін')}</button>
      </div>
    {/if}
    </div>
  </section>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    width: min(1000px, calc(100vw - 24px));
    height: min(760px, calc(100% - 48px));
    display: flex;
    overflow: hidden;
  }
  .nav {
    width: 210px;
    flex: none;
    padding: 18px 10px;
    border-right: 1px solid var(--bd);
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 10px 10px;
    font-size: 18px;
  }
  .si {
    height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 12px;
    text-align: left;
  }
  .si:hover {
    background: var(--fl2);
  }
  .si.on {
    background: var(--hv);
    font-weight: 600;
  }
  .pane {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  /* Шапка з назвою, пошуком і кнопкою «Закрити» стоїть на місці, прокручується лише вміст */
  .ph {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 60px;
    flex: none;
    padding: 0 22px;
    border-bottom: 1px solid var(--bd);
  }
  .pb {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 18px 22px 22px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .srch {
    width: 200px;
    max-width: 45%;
    height: 32px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 13px;
  }
  .nl {
    margin: 12px 0 2px 10px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  .si.sub {
    padding-left: 18px;
  }
  .hit {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 8px 10px;
    border-radius: 8px;
    text-align: left;
  }
  .hit:hover {
    background: var(--hv);
  }
  .hit small {
    color: var(--ink2);
    font-size: 12px;
  }
  .stub {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 28px 12px;
    text-align: center;
    color: var(--ink2);
  }
  .stub b {
    color: var(--ink);
  }
  h3 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 20px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .x {
    width: 36px;
    height: 36px;
    border-radius: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .x:hover {
    background: var(--hv);
  }
  /* Кожен пункт налаштувань окремим блоком */
  .grp {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 16px;
    border-radius: 12px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  .lb {
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .bt {
    background: var(--cbtn);
  }
  .seg button,
  .bt {
    height: 38px;
    padding: 0 16px;
    border-radius: 19px;
    border: 1px solid var(--cbd);
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .seg button:hover,
  a.bt {
    color: var(--ink);
    text-decoration: none;
    cursor: grab;
  }
  .bt:hover {
    background: var(--hv);
  }
  .seg button.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .hint {
    margin: 0;
    font-size: 13px;
    color: var(--ink2);
  }
  .st {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--ink2);
    flex: none;
  }
  .dot.ok {
    background: #4f9a5f;
  }
  .dot.err {
    background: var(--dg);
  }
  .mr {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    cursor: pointer;
  }
  .mt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .mt small {
    color: var(--ink2);
    font-size: 12px;
  }
  .sw {
    appearance: none;
    width: 44px;
    height: 26px;
    border-radius: 13px;
    background: var(--fl2);
    border: 1px solid var(--cbd);
    position: relative;
    flex: none;
    margin: 0;
    cursor: pointer;
  }
  .sw::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 9px;
    background: var(--ink2);
    transition: left 160ms;
  }
  .sw:checked {
    background: var(--mk);
    border-color: var(--ink);
  }
  .sw:checked::after {
    left: 21px;
    background: var(--onmk);
  }
  /* Телефон: на весь екран, як налаштування iOS: список розділів, потім сторінка розділу */
  :global(.phone) .box {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100%;
    max-height: none;
    margin: 0;
    border-radius: 0;
    border: 0;
    flex-direction: column;
    animation: none;
    padding-top: env(safe-area-inset-top, 0px);
  }
  :global(.phone) .box.box {
    background: var(--bg);
    animation: enter 260ms var(--ease);
  }
  :global(.phone) .pb > :global(*) {
    animation: enter 240ms var(--ease);
  }
  @keyframes enter {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }
  :global(.phone) .gl.gl,
  :global(.phone) .srch2.srch2 {
    background: var(--fl);
  }
  :global(.phone) .nav {
    display: none;
  }
  :global(.phone) .srch {
    display: none;
  }
  :global(.phone) .ph {
    height: 56px;
    gap: 6px;
  }
  :global(.phone) .bk {
    display: flex;
    align-items: center;
    gap: 2px;
    height: 40px;
    padding: 0 10px 0 2px;
    border-radius: 20px;
    font-size: 16px;
    color: var(--ink);
    flex: none;
  }
  :global(.phone) h3.mid {
    flex: 1;
    text-align: center;
    font-size: 16px;
  }
  :global(.phone) .pb {
    padding-bottom: max(24px, env(safe-area-inset-bottom));
  }
  .srch2 {
    height: 40px;
    padding: 0 14px;
    border-radius: 12px;
    border: 0;
    background: var(--fl2);
    font-size: 16px;
  }
  .gl {
    background: var(--fl2);
    border-radius: 14px;
    overflow: hidden;
  }
  .gr {
    width: 100%;
    height: 52px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 14px;
    text-align: left;
    border-top: 1px solid var(--bd);
    color: var(--ink);
  }
  .gl .gr:first-child {
    border-top: 0;
  }
  .gt {
    flex: 1;
    font-size: 16px;
  }
  .gi {
    width: 26px;
    height: 30px;
    background: none;
    color: var(--ink2);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .gr :global(.i:last-child) {
    color: var(--ink2);
  }
  .bk,
  h3.mid {
    display: none;
  }
  :global(.phone) .bk {
    display: flex;
  }
  :global(.phone) h3.mid {
    display: block;
  }
  :global(.phone) .nl {
    display: none;
  }
  :global(.phone) .srch {
    width: 120px;
  }
  :global(.phone) .ph {
    padding: 0 14px;
  }
  /* Списки не стискаються й не обрізаються: прокручується все вікно */
  :global(.phone) .pb > :global(*) {
    flex-shrink: 0;
  }
  /* Низ списку не ховається під плаваючим меню */
  :global(.phone) .pb {
    padding: 14px 14px calc(96px + env(safe-area-inset-bottom, 0px));
  }
  :global(.phone) h2 {
    display: none;
  }
  :global(.phone) .si span {
    white-space: nowrap;
  }
  .ab {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: 28px 0 8px;
    gap: 4px;
  }
  .ab :global(.logo) {
    margin-bottom: 10px;
  }
  .ab .nm {
    font-size: 20px;
    line-height: 26px;
    font-weight: 650;
  }
  .ab .vr {
    font-size: 14px;
    color: var(--ink);
  }
  .ab .bd {
    font-size: 12px;
    color: var(--ink2);
  }
  .ab .us {
    margin-top: 16px;
    font-size: 13px;
    color: var(--ink2);
  }
  .ab .us.er {
    color: var(--dg);
  }
  .ab .sm {
    height: 32px;
    padding: 0 16px;
    margin-top: 8px;
    border-radius: 16px;
    border: 1px solid var(--bd);
    font-size: 13px;
  }
  .ab .sm:hover:not(:disabled) {
    background: var(--hv);
  }
  .ab .sm.pr {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
    font-weight: 500;
  }
  .ab .ln {
    margin-top: 10px;
    font-size: 13px;
    color: var(--ink2);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .ab .ln:hover {
    color: var(--ink);
  }

  /* Комп'ютер: компактні розміри; перемикач увімкнено світлим, без кольору */
  :global(.desk) .box {
    width: min(1000px, calc(100vw - 48px));
    height: min(760px, calc(100% - 48px));
  }
  :global(.desk) .nav {
    width: 230px;
    padding: 14px 8px;
  }
  :global(.desk) h2 {
    font-size: 15px;
    margin: 0 0 8px 8px;
  }
  :global(.desk) .si {
    height: 34px;
    border-radius: 8px;
    padding: 0 10px;
    font-size: 14px;
    gap: 8px;
  }
  :global(.desk) .pb {
    padding: 14px 20px 18px;
    gap: 14px;
  }
  :global(.desk) .ph {
    height: 46px;
    padding: 0 20px;
  }
  :global(.desk) h3 {
    font-size: 18px;
  }
  :global(.desk) .x {
    width: 28px;
    height: 28px;
    border-radius: 7px;
  }
  :global(.desk) .seg button,
  :global(.desk) .bt {
    height: 28px;
    padding: 0 12px;
    border-radius: 7px;
    font-size: 13px;
    gap: 6px;
  }
  :global(.desk) .hint {
    font-size: 12.5px;
  }
  :global(.desk) .lb {
    font-size: 11px;
  }
  :global(.desk) .sw {
    width: 32px;
    height: 18px;
    border-radius: 9px;
  }
  :global(.desk) .sw::after {
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 6px;
  }
  :global(.desk) .sw:checked::after {
    left: 16px;
  }
  .sw:checked {
    background: var(--inv);
    border-color: var(--inv);
  }
  .sw:checked::after {
    background: var(--oninv);
  }
  :global(.desk) .ab .sm {
    height: 28px;
    border-radius: 7px;
  }  .in {
    height: 36px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--bd);
    background: var(--fl2);
    max-width: 320px;
  }
  .pf {
    align-items: center;
  }
  .mset {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin: 0 0 4px 0;
    height: 26px;
    padding: 0 8px;
    border-radius: 7px;
    font-size: 12.5px;
    color: var(--ink2);
  }
  .mset:hover {
    background: var(--hv);
    color: var(--ink);
  }
  .mbox {
    margin: 0;
  }
  .mod + .mod {
    border-top: 1px solid var(--bd);
    margin-top: 4px;
    padding-top: 4px;
  }
  :global(.desk) .in {
    height: 28px;
    border-radius: 7px;
    font-size: 13px;
  }  .acc {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--fl2);
  }
  .ai {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .ai small {
    color: var(--ink2);
    font-size: 12px;
  }
  .bt.dng {
    color: var(--dg);
  }
  .bt.pr2 {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }</style>
