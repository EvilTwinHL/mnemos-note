<script lang="ts">
  import { tt } from '../core/i18n'
  import { ed } from '../core/editing.svelte'
  import { dateTime } from '../core/format'
  import { hueFor } from '../core/hues'
  import { registry } from '../core/modules.svelte'
  import { remindOf } from '../core/reminders'
  import { moveNoteDialog } from '../core/menus'
  import { app, collectionPath, restoreNote, showTag, tagHue, updateNote } from '../core/store.svelte'
  import CollIcon from './CollIcon.svelte'
  import Icon from './Icon.svelte'
  import RichEditor from './RichEditor.svelte'
  import { needsPassword, plainOf, refreshFromRemote, unlockNote } from '../core/lock.svelte'

  const note = $derived(app.notes.find((n) => n.id === app.selectedId))
  const locked = $derived(note?.deletedAt != null)
  const path = $derived(note ? collectionPath(note.collectionId) : [])
  const dot = $derived(hueFor(path[path.length - 1]?.color, app.dark))
  const locked_ = $derived(!!note && needsPassword(note))
  // Сторінка щоденника: замість тегів у рядку властивостей чипи модуля (час, курс)
  const isDiaryPage = $derived(!!note?.meta?.diary)
  const rem = $derived(note ? remindOf(note) : undefined)
  let now = $state(Date.now())
  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 20_000)
    return () => clearInterval(t)
  })
  /** «через 12 хв», «через 2 год 5 хв», «через 3 дн» */
  function left(at: number): string {
    const m = Math.round((at - now) / 60_000)
    if (m <= 0) return tt('зараз')
    if (m < 60) return tt('через {m} хв', { m })
    const h = Math.floor(m / 60)
    if (h < 24) return tt('через {h} год{n}', { h, n: m % 60 ? tt(' {n} хв', { n: m % 60 }) : '' })
    return tt('через {floor} дн', { floor: Math.floor(h / 24) })
  }
  let pass = $state('')
  let wrong = $state(false)
  let busy = $state(false)

  async function unlock() {
    if (!note || !pass) return
    busy = true
    wrong = !(await unlockNote(note.id, pass))
    busy = false
    if (!wrong) pass = ''
  }

  $effect(() => {
    void note?.id
    pass = ''
    wrong = false
  })

  // Нотатку, розблоковану тут, змінили з іншого пристрою: підтягуємо нову версію
  $effect(() => {
    if (note) void refreshFromRemote(note)
  })

  /**
   * Заголовок росте разом із текстом. Висоту перераховуємо не лише при вводі, а й коли змінилась
   * ширина, завантажились шрифти або поле щойно з'явилось.
   */
  function autosize(node: HTMLTextAreaElement, _text: string) {
    let lastWidth = -1
    const fit = () => {
      node.style.height = 'auto'
      node.style.height = `${node.scrollHeight}px`
    }
    const later = () => {
      fit()
      queueMicrotask(fit)
      requestAnimationFrame(fit)
    }
    const ro = new ResizeObserver(() => {
      if (node.clientWidth !== lastWidth) {
        lastWidth = node.clientWidth
        fit()
      }
    })
    ro.observe(node)
    document.fonts?.ready.then(fit)
    later()
    return {
      update: later,
      destroy: () => ro.disconnect(),
    }
  }

  /** Enter у заголовку переносить курсор у текст, а не додає новий рядок */
  function titleKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      ed.editor?.commands.focus('start')
    }
  }
</script>

{#if note}
  {#key note.id}
  <div class="eb float-scroll">
    <div class="col">
      {#if locked}
        <div class="trash-note">
          <Icon name="info" size={18} />
          <span>{tt('Нотатка в кошику. Редагувати можна після відновлення.')}</span>
          <button class="rs" onclick={() => restoreNote(note.id)}><Icon name="restore" size={16} />{tt('Відновити')}</button>
        </div>
      {/if}
      <!-- Сторінка щоденника: назва з датою вже у верхньому лівому куті, окремого заголовка в тексті не показуємо -->
      {#if !isDiaryPage}
        <div class="trow">
        <button class="ni" class:has={!!note.icon} disabled={locked} aria-label={note.icon ? tt('Змінити значок нотатки') : tt('Додати значок нотатки')} title={note.icon ? tt('Змінити значок') : tt('Додати емодзі чи значок')} onclick={() => (app.iconPicker = 'note:' + note.id)}>{#if note.icon}<CollIcon col={{ icon: note.icon }} size={34} />{:else}<Icon name="smile" size={20} />{/if}</button>
        <textarea
          class="et"
          rows="1"
          placeholder={tt('Заголовок')}
          aria-label={tt('Заголовок нотатки')}
          value={note.title}
          readonly={locked}
          use:autosize={note.title}
          oninput={(e) => updateNote(note.id, { title: e.currentTarget.value.replace(/\n/g, ' ') })}
          onkeydown={titleKey}
        ></textarea>
        </div>
      {/if}
      <div class="meta">
        {#if !isDiaryPage}
          <button class="mc" onclick={() => moveNoteDialog(note.id)} disabled={locked} aria-label={tt('Змінити теку')}>
          <i style="background:{dot}"></i>{path.map((c) => c.name).join(' › ') || tt('Без теки')}
        </button>
        {/if}
        {#each isDiaryPage ? [] : note.tags as t (t)}
          <span class="mc tg" style="--tc:{tagHue(t)}"><button class="tn" onclick={() => showTag(t)} title={tt('Показати нотатки з цим тегом')}>#{t}</button>{#if !locked}<button class="tx" aria-label={tt('Прибрати тег {t}', { t })} onclick={() => updateNote(note.id, { tags: note.tags.filter((x) => x !== t) })}><Icon name="close" size={12} /></button>{/if}</span>
        {/each}
        {#if !locked && !isDiaryPage}<button class="mc ad" aria-label={tt('Додати тег')} onclick={() => (app.tagPicker = note.id)}><Icon name="plus" size={12} />{tt('тег')}</button>{/if}
        {#if app.remindChip && rem}
          <button class="mc rm" class:past={!!rem.fired} onclick={() => (app.remindFor = note.id)} title={tt('Змінити нагадування')}>
            <Icon name="bell" size={12} />{dateTime(rem.at)}{#if rem.fired} {tt('· спрацювало')}{:else if app.remindCountdown} · {left(rem.at)}{/if}
          </button>
        {/if}
        {#each registry.chips as c (c.moduleId + c.id)}
          {#each c.items(note) as it, i (i)}
            {#if it.run}<button class="mc ch act" title={it.title} onclick={it.run}>{it.text}</button>{:else}<span class="mc ch" title={it.title}>{it.text}</span>{/if}
          {/each}
        {/each}
        {#if note.source}<span class="mc">{note.source}</span>{/if}
        <span class="mc dt">{tt('Змінено {dateTime}', { dateTime: dateTime(note.updated) })}</span>
      </div>

      {#each registry.panels as p (p.moduleId + p.id)}
        {@const Panel = p.component}
        <Panel {note} />
      {/each}

      {#if locked_}
        <form class="lk" onsubmit={(e) => (e.preventDefault(), unlock())}>
          <div class="li"><Icon name="lock" size={26} /></div>
          <b>{tt('Нотатка захищена паролем')}</b>
          <span>{tt('Введіть пароль, щоб побачити й змінювати текст. Пароль не відновлюється.')}</span>
          <input type="password" bind:value={pass} placeholder={tt('Пароль')} aria-label={tt('Пароль нотатки')} autocomplete="current-password" />
          {#if wrong}<span class="lw" role="alert">{tt('Неправильний пароль')}</span>{/if}
          <button class="lb" type="submit" disabled={busy || !pass}>{busy ? tt('Перевіряю…') : tt('Розблокувати')}</button>
        </form>
      {:else}
        <RichEditor id={note?.id ?? ''} text={note ? (plainOf(note.id) ?? note.text) : ''} editable={!locked && !app.preview} />
      {/if}
    </div>
  </div>
  {/key}
{:else}
  <div class="none">
    <div class="big"><Icon name="note" size={34} /></div>
    <b>{tt('Нотатку не вибрано')}</b>
    <span>{tt('Виберіть нотатку зі списку або створіть нову.')}</span>
  </div>
{/if}

<style>
  .eb {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 4px 14px 24px;
  }
  .col {
    max-width: 880px;
    margin: 0 auto;
    /* Запас під текстом: останній рядок можна підняти вище, тож він не липне до нижньої панелі */
    padding-bottom: 32vh;
  }
  .trow {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  .trow .et {
    flex: 1;
    min-width: 0;
    width: auto;
  }
  .ni {
    flex: none;
    width: 38px;
    height: 42px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    opacity: 0;
    transition: opacity 120ms;
  }
  .trow:hover .ni,
  .ni:focus-visible,
  .ni.has {
    opacity: 1;
  }
  .ni:hover {
    background: var(--hv);
  }
  .et {
    display: block;
    width: 100%;
    border: 0;
    background: none;
    outline: none;
    resize: none;
    overflow: hidden;
    font-family: var(--ui);
    padding: 0;
    margin: 0 0 8px;
    font-size: 28px;
    line-height: 34px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .et::placeholder {
    color: var(--ink2);
    opacity: 0.7;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 8px;
    margin-bottom: 14px;
  }
  .mc {
    height: 28px;
    padding: 0 10px;
    border-radius: 14px;
    background: var(--fl);
    border: 1px solid var(--bd);
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    line-height: 16px;
    white-space: nowrap;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mc.tg {
    padding: 0 4px 0 10px;
    gap: 2px;
  }
  .tn {
    font-size: 12px;
  }
  .tx {
    width: 20px;
    height: 20px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .tx:hover {
    background: var(--hv);
  }
  .mc.ad {
    color: var(--ink2);
    gap: 3px;
  }
  .mc.ad:hover {
    background: var(--hv);
  }
  /* Нагадування: помаранчевий чип з часом і зворотним відліком; після спрацювання тьмяний */
  .mc.rm {
    background: color-mix(in srgb, #e0792e 20%, transparent);
    border-color: color-mix(in srgb, #e0792e 55%, transparent);
    gap: 5px;
  }
  .mc.ch.act:hover {
    background: var(--hv);
  }
  .mc.rm.past {
    opacity: 0.6;
  }
  .mc.rm:hover {
    background: color-mix(in srgb, #e0792e 30%, transparent);
  }
  .mc.tg[style*='--tc:#'],
  .mc.tg[style*='--tc:rgb'] {
    background: color-mix(in srgb, var(--tc) 20%, transparent);
    border-color: color-mix(in srgb, var(--tc) 55%, transparent);
  }
  .mc i {
    width: 8px;
    height: 8px;
    border-radius: 4px;
    flex: none;
  }
  .trash-note {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    margin-bottom: 14px;
    border-radius: 14px;
    background: var(--hv);
    font-size: 13px;
    line-height: 18px;
  }
  .trash-note span {
    flex: 1;
  }
  .rs {
    height: 32px;
    padding: 0 14px;
    border-radius: 16px;
    border: 1px solid var(--bd);
    background: var(--fl);
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    font-size: 13px;
  }
  .none {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    text-align: center;
    padding: 0 48px;
    color: var(--ink2);
  }
  .none b {
    color: var(--ink);
    font-size: 20px;
    line-height: 26px;
  }
  .big {
    width: 72px;
    height: 72px;
    border-radius: 36px;
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  :global(.desk) .eb {
    padding: 18px 24px 0;
  }
  :global(.desk) .et {
    font-size: 34px;
    line-height: 42px;
    letter-spacing: -0.015em;
  }
  :global(.desk) .meta {
    gap: 8px;
    margin: 10px 0 20px;
  }
  /* Комп'ютер: компактні чипи, як решта інтерфейсу */
  :global(.desk) .mc {
    height: 24px;
    padding: 0 10px;
    border-radius: 7px;
    font-size: 12px;
  }
  :global(.desk) .meta {
    gap: 5px;
  }
    :global(.phone) .mc.dt {
    display: none;
  }
  .lk {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
    padding: 40px 16px;
    color: var(--ink2);
  }
  .lk b {
    color: var(--ink);
    font-size: 18px;
  }
  .li {
    width: 56px;
    height: 56px;
    border-radius: 28px;
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .lk input {
    width: min(280px, 100%);
    height: 44px;
    border-radius: 14px;
    border: 1px solid var(--bd);
    background: var(--fl2);
    padding: 0 14px;
    font-size: 15px;
    outline: none;
    color: var(--ink);
  }
  .lw {
    color: var(--dg);
    font-size: 13px;
  }
  .lb {
    height: 40px;
    padding: 0 22px;
    border-radius: 20px;
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
    font-weight: 600;
  }
</style>
