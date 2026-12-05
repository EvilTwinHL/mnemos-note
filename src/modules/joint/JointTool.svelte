<script lang="ts">
  // Модуль «Спільні» у власника: той самий день і календар, а ще постійне посилання та імена.
  import { tt } from '../../core/i18n'
  import { listOf, SPACE_ID } from '../../core/joint'
  import { e2e } from '../../core/e2e.svelte'
  import { jointFiles } from './files'
  import { app, notify, updateNote } from '../../core/store.svelte'
  import { serverRequest } from '../../core/sync.svelte'
  import { createJointShare, jointLink, revokeShare, sync, type ShareInfo } from '../../core/sync.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { saveFile } from '../../core/save'
  import JointView from './JointView.svelte'
  import { ownDays, ownPut, setCities, setNames, spaceData } from './owner'
  import { prefs } from './prefs.svelte'

  // close передає оболонка інструмента; свій хрестик у неї вже є
  let {}: { close: () => void } = $props()

  const files = jointFiles(
    (id, mime, data) => serverRequest('/files/put', { id, mime, data }),
    (id) => serverRequest<{ mime: string; data: string }>('/files/get', { id }),
  )

  const days = $derived(ownDays())
  const space = $derived(spaceData())
  const recipes = $derived(listOf(space.items, 'recipe'))
  const note = $derived(app.notes.find((n) => n.id === SPACE_ID))
  const share = $derived(note?.meta?.share as ShareInfo | undefined)

  // Міста власника людина за посиланням бачить, доки не вибере власні
  $effect(() => {
    if (note && !space.cities && prefs.cities.length) setCities($state.snapshot(prefs.cities))
  })

  let open = $state(false)
  let mine = $state('')
  let theirs = $state('')
  let busy = $state(false)
  let error = $state('')
  let confirmOff = $state(false)

  function toggle() {
    open = !open
    mine = space.names?.o ?? ''
    theirs = space.names?.g ?? ''
    error = ''
    confirmOff = false
  }

  const saveNames = () => setNames(mine, theirs)

  async function create() {
    busy = true
    error = ''
    try {
      saveNames()
      const s = await createJointShare()
      const n = app.notes.find((x) => x.id === SPACE_ID)
      if (n) updateNote(SPACE_ID, { meta: { ...n.meta, share: s } })
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function off() {
    if (!confirmOff) {
      confirmOff = true
      return
    }
    busy = true
    error = ''
    try {
      await revokeShare(SPACE_ID)
      const n = app.notes.find((x) => x.id === SPACE_ID)
      if (n) {
        const { share: _gone, ...rest } = n.meta
        updateNote(SPACE_ID, { meta: rest })
      }
      confirmOff = false
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(jointLink(share!.token))
      notify(tt('Посилання скопійовано'))
    } catch {
      notify(tt('Не вдалося скопіювати: виділіть посилання вручну'))
    }
  }
</script>

<div class="jt">
  <button class="ghost linkbtn" aria-expanded={open} onclick={toggle}><Icon name="link" size={16} />{share ? tt('Посилання увімкнене') : tt('Поділитися з людиною')}</button>

  {#if open}
    <div class="panel">
      <div class="two">
        <label><span>{tt('Ваше імʼя')}</span><input bind:value={mine} maxlength="40" onchange={saveNames} /></label>
        <label><span>{tt('Імʼя людини')}</span><input bind:value={theirs} maxlength="40" onchange={saveNames} /></label>
      </div>
      {#if !sync.configured}
        <p class="hint">{tt('Щоб ділитися, спершу підключіть синхронізацію: посилання зберігається на вашому сервері.')}</p>
      {:else if e2e.status === 'on' || e2e.status === 'locked'}
        <p class="hint">{tt('У зашифрованому профілі спільний простір за посиланням недоступний')}</p>
      {:else if share}
        <label><span>{tt('Постійне посилання')}</span><input readonly value={jointLink(share.token)} onfocus={(e) => e.currentTarget.select()} /></label>
        <p class="hint">{tt('Хто має посилання, бачить і змінює всі спільні дні та рецепти. Інших ваших нотаток там немає.')}</p>
        <div class="row">
          <button class="pr" onclick={copy}>{tt('Копіювати')}</button>
          <button class="ghost danger" onclick={off} disabled={busy}>{confirmOff ? tt('Точно вимкнути?') : tt('Вимкнути')}</button>
        </div>
      {:else}
        <p class="hint">{tt('Хто має посилання, бачить і змінює всі спільні дні та рецепти. Інших ваших нотаток там немає.')}</p>
        <div class="row"><button class="pr" onclick={create} disabled={busy}>{tt('Створити посилання')}</button></div>
      {/if}
      {#if error}<p class="err">{error}</p>{/if}
    </div>
  {/if}

  <JointView {days} {recipes} ledger={space.items} names={space.names ?? null} me="o" put={ownPut} {files} {notify} shared={space.cities?.list ?? []} share={setCities} download={(blob, name) => void saveFile(blob, name)} />
</div>

<style>
  .jt {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 6px 16px calc(32px + env(safe-area-inset-bottom, 0px));
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  :global(.phone) .jt {
    padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
  }
  .linkbtn {
    align-self: flex-end;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  /* Широке вікно з мишкою: кнопка посилання стає в один рядок із вкладками */
  @media (min-width: 900px) and (pointer: fine) {
    .jt {
      position: relative;
    }
    .ghost.linkbtn {
      position: absolute;
      top: 7px;
      right: 16px;
      z-index: 1;
      height: 36px;
      font-size: 13px;
    }
    .panel {
      margin-top: 44px;
    }
  }
  .panel {
    border: 1px solid var(--bd);
    background: var(--fl);
    border-radius: 18px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ink2);
    min-width: 0;
  }
  input {
    height: 40px;
    border-radius: 12px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    padding: 0 12px;
    font-size: 15px;
    font-weight: 400;
    color: var(--ink);
    min-width: 0;
    outline: none;
  }
  .hint {
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
    margin: 0;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .pr,
  .ghost {
    height: 38px;
    padding: 0 16px;
    border-radius: 19px;
    font-weight: 600;
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  .ghost {
    background: var(--cbtn);
    border: 1px solid var(--cbd);
  }
  .danger,
  .err {
    color: var(--dg);
  }
  .err {
    font-size: 13px;
    margin: 0;
  }
</style>
