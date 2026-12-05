<script lang="ts">
  import { confirmBox } from '../core/ask.svelte'
  import { tt, LOCALE } from '../core/i18n'
  import { dlgx } from './dlgclose'
  import { onDestroy, onMount } from 'svelte'
  import { dateTime } from '../core/format'
  import { renderGoogleButton } from '../core/google'
  import { app, notify } from '../core/store.svelte'
  import QrCode from './QrCode.svelte'
  import {
    approveBrowserLogin,
    authConfig,
    claimPairing,
    clearLinkRequest,
    configureSync,
    createPairing,
    DEFAULT_URL,
    disableSync,
    fullResync,
    isTauri,
    listDevices,
    readLinkRequest,
    revokeDevice,
    signInWithGoogle,
    startBrowserLogin,
    account,
    sync,
    syncNow,
    waitBrowserLogin,
    type DeviceInfo,
  } from '../core/sync.svelte'

  const inApp = isTauri()
  // Сторінку відкрито за посиланням із Windows-застосунку: треба лише підтвердити його вхід
  const linkReq = readLinkRequest()
  let googleEl = $state<HTMLElement>()
  let googleState = $state<'loading' | 'ready' | 'off' | 'error'>('loading')
  let googleError = $state('')
  let approved = $state(false)
  let login = $state<{ userCode: string; link: string; expires: number } | null>(null)
  let loginAbort: AbortController | null = null

  async function openBrowser(link: string) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener')
      await openUrl(link)
    } catch {
      notify(tt('Не вдалося відкрити браузер. Скопіюйте посилання й відкрийте вручну'))
    }
  }

  async function startLogin() {
    busy = true
    formError = ''
    try {
      const res = await startBrowserLogin(url.trim() || DEFAULT_URL)
      login = { userCode: res.userCode, link: res.link, expires: res.expires }
      await openBrowser(res.link)
      loginAbort = new AbortController()
      const ok = await waitBrowserLogin(res.deviceCode, res.expires, url.trim() || DEFAULT_URL, loginAbort.signal)
      if (ok) await loadDevices()
      else if (!loginAbort.signal.aborted) formError = tt('Час очікування вийшов. Спробуйте ще раз')
    } catch (e) {
      formError = e instanceof Error ? e.message : String(e)
    } finally {
      login = null
      busy = false
    }
  }

  function cancelLogin() {
    loginAbort?.abort()
  }

  async function onGoogleToken(idToken: string) {
    busy = true
    googleError = ''
    try {
      if (linkReq) {
        await approveBrowserLogin(linkReq.code, idToken, linkReq.url)
        approved = true
        clearLinkRequest()
      } else {
        await signInWithGoogle(idToken, url.trim() || DEFAULT_URL)
        await loadDevices()
      }
    } catch (e) {
      googleError = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function prepareGoogle() {
    if (inApp) return
    try {
      const cfg = await authConfig(linkReq?.url ?? (sync.url || DEFAULT_URL))
      if (!cfg.enabled || !cfg.googleClientId) {
        googleState = 'off'
        return
      }
      googleState = 'ready'
      await Promise.resolve()
      if (googleEl) await renderGoogleButton(googleEl, cfg.googleClientId, onGoogleToken)
    } catch (e) {
      googleState = 'error'
      googleError = e instanceof Error ? e.message : String(e)
    }
  }

  onDestroy(() => loginAbort?.abort())

  let url = $state(sync.url || DEFAULT_URL)
  let token = $state('')
  let code = $state('')
  let busy = $state(false)
  let formError = $state('')
  let advanced = $state(false)
  let pairing = $state<{ code: string; expires: number; link: string } | null>(null)
  let devices = $state<DeviceInfo[]>([])
  let currentDevice = $state<string | null>(null)
  let devicesError = $state('')

  const close = () => (app.syncOpen = false)
  const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })

  const statusText = $derived(
    sync.status === 'syncing'
      ? tt('Синхронізація…')
      : sync.status === 'error'
        ? tt('Помилка: {error}', { error: sync.error })
        : !sync.configured && sync.error
          ? sync.error
          : sync.configured
          ? sync.last
            ? tt('Синхронізовано {dateTime} · надіслано {sent}, отримано {received}', { dateTime: dateTime(sync.last), sent: sync.sent, received: sync.received })
            : tt('Підключено')
          : tt('Не підключено'),
  )

  async function loadDevices() {
    devicesError = ''
    try {
      const res = await listDevices()
      devices = res.devices
      currentDevice = res.current
    } catch (e) {
      devicesError = e instanceof Error ? e.message : String(e)
    }
  }

  onMount(() => {
    if (sync.configured) loadDevices()
    if (!sync.configured || !account.id || linkReq) prepareGoogle()
  })

  const checkText = $derived(
    sync.check
      ? sync.check.serverNotes === sync.check.localNotes && sync.check.serverCollections === sync.check.localCollections
        ? tt('Збігається з сервером: нотаток {localNotes}, тек {localCollections}', { localNotes: sync.check.localNotes, localCollections: sync.check.localCollections })
        : tt('На сервері: нотаток {serverNotes}, тек {serverCollections}. Тут: нотаток {localNotes}, тек {localCollections}', { serverNotes: sync.check.serverNotes, serverCollections: sync.check.serverCollections, localNotes: sync.check.localNotes, localCollections: sync.check.localCollections })
      : '',
  )

  async function resync() {
    if (!(await confirmBox(tt('Завантажити все з сервера й надіслати все локальне заново? Дані не пропадуть: новіша версія кожної нотатки перемагає.'), { ok: tt('Завантажити') }))) return
    busy = true
    await fullResync()
    busy = false
  }

  async function connectByCode() {
    if (!code.trim()) return
    busy = true
    formError = ''
    try {
      await claimPairing(code.trim(), url.trim() || DEFAULT_URL)
      code = ''
      await loadDevices()
    } catch (e) {
      formError = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function connectByKey() {
    if (!url.trim() || !token.trim()) return
    busy = true
    configureSync(url, token)
    token = ''
    await syncNow()
    await loadDevices()
    busy = false
  }

  async function newPairing() {
    busy = true
    formError = ''
    try {
      pairing = await createPairing()
    } catch (e) {
      formError = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function share(link: string) {
    try {
      await navigator.share({ title: 'Mnemos Note', text: tt('Підключити Mnemos Note до синхронізації'), url: link })
    } catch {
      /* користувач закрив вікно «Поділитися» */
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      notify(tt('Скопійовано'))
    } catch {
      notify(tt('Не вдалося скопіювати. Виділіть і скопіюйте вручну'))
    }
  }

  async function revoke(d: DeviceInfo) {
    if (!(await confirmBox(tt('Відключити «{name}»? Йому знадобиться новий код.', { name: d.name }), { ok: tt('Відключити'), danger: true }))) return
    try {
      await revokeDevice(d.id)
      await loadDevices()
    } catch (e) {
      devicesError = e instanceof Error ? e.message : String(e)
    }
  }
</script>

<svelte:window onkeydown={(e) => app.syncOpen && e.key === 'Escape' && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
{#snippet loginBlock()}
      {#if inApp}
        <p class="hint">{tt('Відкриється браузер: увійдіть у ньому через Google, і застосунок підключиться сам. Нічого вводити не треба.')}</p>
        {#if login}
          <p class="hint">{tt('Код підтвердження:')} <b class="mono">{login.userCode}</b>{tt('. Він має збігатися з тим, що покаже браузер. Чекаємо на підтвердження…')}</p>
          <div class="linkrow">
            <input readonly value={login.link} aria-label={tt('Посилання для входу')} onfocus={(e) => e.currentTarget.select()} />
            <button class="ghost" onclick={() => copy(login!.link)}>{tt('Копіювати')}</button>
          </div>
          <button class="ghost" onclick={cancelLogin}>{tt('Скасувати')}</button>
        {:else}
          <button class="pr" onclick={startLogin} disabled={busy}>{tt('Увійти через браузер')}</button>
        {/if}
      {:else}
        <p class="hint">{tt('Увійдіть тим акаунтом Google, якому ви дозволили доступ. Нотатки з усіх пристроїв зберуться разом.')}</p>
        <div class="gbtn" bind:this={googleEl}></div>
        {#if googleState === 'loading'}<p class="hint">{tt('Завантажуємо вхід Google…')}</p>{/if}
        {#if googleState === 'off'}<div class="st err">{tt('Вхід через Google ще не налаштований на сервері. Використайте код підключення нижче.')}</div>{/if}
        {#if googleError}<div class="st err">{googleError}</div>{/if}
      {/if}
      {#if formError}<div class="st err">{formError}</div>{/if}
{/snippet}

<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Синхронізація')}>
  <div class="hd">
    <h2>{tt('Синхронізація')}</h2>
    <p>{tt('Нотатки зберігаються на вашому сервері Cloudflare й оновлюються на всіх пристроях автоматично, приблизно кожні 8 секунд. Без інтернету все працює, зміни надішлються пізніше.')}</p>
  </div>

  <div class="sec">
    <div class="st" class:err={sync.status === 'error'} role="status">{statusText}</div>
    {#if sync.configured}
      <button class="ghost" onclick={() => syncNow({ verify: true })} disabled={sync.status === 'syncing'}>{tt('Синхронізувати зараз')}</button>
    {/if}
  </div>

  {#if linkReq}
    <div class="sec col">
      <h3>{tt('Підтвердити вхід Windows-застосунку')}</h3>
      {#if approved}
        <div class="st ok">{tt('Готово. Поверніться до Windows-застосунку: він підключиться за кілька секунд. Цю вкладку можна закрити.')}</div>
      {:else}
        <p class="hint">{tt('Код у застосунку:')} <b class="mono">{linkReq.code}</b>{tt('. Якщо він збігається, увійдіть через Google, щоб дозволити цьому застосунку доступ до ваших нотаток.')}</p>
        <p class="st err">{tt('Продовжуйте, лише якщо ви самі щойно натиснули вхід у застосунку. Інакше закрийте цю сторінку: сторонній отримав би доступ до всіх ваших нотаток.')}</p>
        <div class="gbtn" bind:this={googleEl}></div>
        {#if googleState === 'off'}<div class="st err">{tt('Вхід через Google ще не налаштований на сервері.')}</div>{/if}
        {#if googleError}<div class="st err">{googleError}</div>{/if}
      {/if}
    </div>
  {:else if !sync.configured}
    <div class="sec col">
      <h3>{tt('Увійти')}</h3>
      {@render loginBlock()}
    </div>

    <div class="sec col">
      <button class="link" onclick={() => (advanced = !advanced)}>{advanced ? tt('Сховати') : tt('Додатково: код підключення чи головний ключ')}</button>
      {#if advanced}
        <p class="hint">{tt('Код: на вже підключеному пристрої відкрийте Синхронізація → Додати пристрій → Показати код.')}</p>
        <label>
          <span>{tt('Код підключення')}</span>
          <input bind:value={code} placeholder={tt('Наприклад, K7M2P9QX4T')} autocomplete="off" spellcheck="false" autocapitalize="characters" onkeydown={(e) => e.key === 'Enter' && connectByCode()} />
        </label>
        <button class="pr" onclick={connectByCode} disabled={busy || !code.trim()}>{tt('Підключити кодом')}</button>
        <label>
          <span>{tt('Адреса сервера')}</span>
          <input type="url" bind:value={url} autocomplete="off" spellcheck="false" />
        </label>
        <label>
          <span>{tt('Головний ключ')}</span>
          <input type="password" bind:value={token} placeholder={tt('Із файлу sync-token.txt')} autocomplete="off" spellcheck="false" />
        </label>
        <button class="pr" onclick={connectByKey} disabled={busy || !url.trim() || !token.trim()}>{tt('Підключити ключем')}</button>
      {/if}
    </div>
  {:else}
    {#if !account.id}
      <div class="sec col">
        <h3>{tt('Перейти на профіль Google')}</h3>
        <p class="hint">{tt('Цей пристрій підключено старим ключем, без профілю. Увійдіть через Google: нотатки цього пристрою потраплять у ваш профіль, а ім\'я, фото й налаштування синхронізуватимуться на всі пристрої.')}</p>
        {@render loginBlock()}
      </div>
    {/if}
    <div class="sec col">
      <h3>{tt('Перевірка даних')}</h3>
      <p class="hint">{checkText || tt('Натисніть «Синхронізувати зараз», щоб звірити кількість нотаток із сервером.')}</p>
      <button class="ghost" onclick={resync} disabled={busy || sync.status === 'syncing'}>{tt('Завантажити й надіслати все заново')}</button>
    </div>

    <div class="sec col">
      <h3>{tt('Додати пристрій')}</h3>
      {#if pairing}
        <div class="qrbox"><QrCode value={pairing.link} /></div>
        <div class="code" aria-live="polite">{pairing.code}</div>
        <p class="hint">{tt('Код діє до {format} і спрацьовує один раз.', { format: time.format(pairing.expires) })}</p>
        <ol class="steps">
          <li><b>{tt('Телефон:')}</b> {tt('наведіть камеру на QR-код і відкрийте посилання. Пристрій підключиться сам.')}</li>
          <li><b>{tt('Інший браузер чи комп\'ютер:')}</b> {tt('скопіюйте посилання й відкрийте його там.')}</li>
          <li><b>{tt('Windows-застосунок:')}</b> {tt('у вікні «Синхронізація…» введіть код вище.')}</li>
        </ol>
        <div class="linkrow">
          <input readonly value={pairing.link} aria-label={tt('Посилання для підключення')} onfocus={(e) => e.currentTarget.select()} />
          <button class="ghost" onclick={() => copy(pairing!.link)}>{tt('Копіювати')}</button>
          {#if canShare}<button class="ghost" onclick={() => share(pairing!.link)}>{tt('Поділитися')}</button>{/if}
        </div>
      {:else}
        <p class="hint">{tt('Натисніть кнопку, щоб створити одноразовий код підключення. Код створюється щоразу заново, довгий ключ вводити не потрібно.')}</p>
      {/if}
      <button class="pr" onclick={newPairing} disabled={busy}>{pairing ? tt('Створити новий код') : tt('Показати код')}</button>
      {#if formError}<div class="st err">{formError}</div>{/if}
    </div>

    <div class="sec col">
      <h3>{tt('Підключені пристрої')}</h3>
      {#each devices as d (d.id)}
        <div class="dev">
          <div class="di">
            <b>{d.name}{d.id === currentDevice ? tt(' (цей пристрій)') : ''}</b>
            <small>{tt('Остання активність: {dateTime}', { dateTime: dateTime(d.last_seen) })}</small>
          </div>
          {#if d.id !== currentDevice}<button class="ghost danger" onclick={() => revoke(d)}>{tt('Відключити')}</button>{/if}
        </div>
      {:else}
        <p class="hint">{devicesError || tt('Пристроїв із власним ключем поки немає.')}</p>
      {/each}
      {#if devices.length && devicesError}<div class="st err">{devicesError}</div>{/if}
    </div>
  {/if}

  <div class="ft">
    {#if sync.configured}<button class="ghost danger" onclick={() => disableSync()}>{tt('Вимкнути на цьому пристрої')}</button>{/if}
    <button class="ghost" onclick={close}>{tt('Закрити')}</button>
  </div>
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
    padding: 22px 24px 8px;
  }
  h2 {
    font-size: 24px;
    line-height: 30px;
    font-weight: 700;
  }
  h3 {
    font-size: 15px;
    line-height: 20px;
    font-weight: 600;
  }
  .hd p {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .sec {
    padding: 12px 24px;
    border-top: 1px solid var(--bd);
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .sec.col {
    flex-direction: column;
    align-items: stretch;
  }
  .hint {
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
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
    min-width: 0;
  }
  input:focus {
    border-color: var(--ink2);
  }
  .st {
    flex: 1;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .st.err {
    color: var(--dg);
  }
  .st.ok {
    color: var(--ink);
    font-weight: 600;
  }
  .mono {
    font-family: ui-monospace, Consolas, monospace;
    letter-spacing: 0.1em;
    color: var(--ink);
  }
  .gbtn {
    display: flex;
    justify-content: center;
    min-height: 44px;
  }
  .code {
    font-size: 30px;
    line-height: 36px;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-align: center;
    padding: 10px;
    border-radius: 16px;
    background: var(--fl2);
    user-select: all;
  }
  .steps {
    margin: 0;
    padding-left: 20px;
    font-size: 13px;
    line-height: 19px;
    color: var(--ink2);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .steps b {
    color: var(--ink);
    font-weight: 600;
  }
  .qrbox {
    display: flex;
    justify-content: center;
  }
  .linkrow {
    display: flex;
    gap: 8px;
  }
  .linkrow input {
    flex: 1;
    font-size: 12px;
    height: 40px;
  }
  .ghost {
    background: var(--cbtn);
  }
  .pr,
  .ghost {
    height: 44px;
    padding: 0 18px;
    border-radius: 22px;
    font-weight: 600;
    border: 1px solid var(--cbd);
    white-space: nowrap;
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  .ghost.danger {
    color: var(--dg);
  }
  .link {
    align-self: flex-start;
    font-size: 13px;
    color: var(--ink2);
    text-decoration: underline;
    padding: 4px 0;
  }
  .dev {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
    border-top: 1px solid var(--bd);
  }
  .dev:first-of-type {
    border-top: 0;
  }
  .di {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .di small {
    font-size: 12px;
    color: var(--ink2);
  }
  .dev .ghost {
    height: 36px;
    padding: 0 14px;
    font-size: 13px;
  }
  .ft {
    display: flex;
    gap: 8px;
    justify-content: space-between;
    padding: 14px 24px 20px;
    border-top: 1px solid var(--bd);
  }

  /* Комп'ютер: компактні розміри */
  :global(.desk) h2 {
    font-size: 18px;
  }
  :global(.desk) h3 {
    font-size: 13.5px;
  }
  :global(.desk) input {
    height: 30px;
    border-radius: 7px;
    font-size: 13.5px;
  }
  :global(.desk) .gbtn {
    min-height: 30px;
  }
  :global(.desk) .code {
    border-radius: 8px;
  }
  :global(.desk) .linkrow input {
    height: 30px;
  }
  :global(.desk) .pr,
  :global(.desk) .ghost {
    height: 30px;
    border-radius: 8px;
  }
  :global(.desk) .dev .ghost {
    height: 28px;
  }
</style>
