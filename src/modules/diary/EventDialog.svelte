<script lang="ts">
  import { confirmBox, promptBox } from '../../core/ask.svelte'
  import { tt, LOCALE } from '../../core/i18n'
  import { tick, untrack } from 'svelte'
  import { ensureNotifyPermission } from '../../core/reminders'
  import { HUES, hueFor } from '../../core/hues'
  import { loadEmoji, type EmojiGroup } from '../../core/iconset.svelte'
  import { app, noteTitle, peekNote } from '../../core/store.svelte'
  import DateField from '../../ui/DateField.svelte'
  import Icon from '../../ui/Icon.svelte'
  import TimeField from '../../ui/TimeField.svelte'
  import { addEvent, applyPreset, describeRepeat, KIND_COLOR, KINDS, moveEvent, parseIso, presetOf, REMIND_OPTIONS, removeEvent, REPEAT_PRESETS, saveEvent, type DiaryEvent, type EventKind, type Repeat, type RepeatPreset } from './events'
  import { addGroup, colorOfEvent, groups } from './groups'
  import { diaryUi } from './ui.svelte'

  // Вікно події має два стани: перегляд (інформація, кнопки «Редагувати» і «Закрити») і редагування
  // (назва, тип, час, нагадування, повтор, група, пов'язана нотатка, опис). Після збереження повертається перегляд.
  const st = $derived(diaryUi.event)
  const close = () => (diaryUi.event = null)

  let ev = $state<DiaryEvent>({ id: '', title: '', kind: 'event' })
  let iso = $state('')
  let allDay = $state(false)
  let editing = $state(false)
  let input: HTMLInputElement | undefined = $state()
  // Повтор: готовий варіант або власний (кожні N днів/тижнів/місяців/років, дні тижня), закінчення
  let repMode = $state<RepeatPreset>('none')
  let endMode = $state<'never' | 'until' | 'count'>('never')

  function setPreset(p: RepeatPreset) {
    repMode = p
    applyPreset(ev, p)
    if (p === 'none') endMode = 'never'
  }
  function setUnit(u: Repeat) {
    ev.repeat = u
    if (u !== 'weekly') ev.weekdays = undefined
  }
  function setEvery(n: number) {
    ev.every = Number.isFinite(n) && n > 1 ? Math.min(99, Math.floor(n)) : undefined
  }
  function toggleDay(d: number) {
    const s = new Set(ev.weekdays ?? [])
    if (s.has(d)) s.delete(d)
    else s.add(d)
    ev.weekdays = s.size ? [...s].sort() : undefined
  }
  function setEnd(m: 'never' | 'until' | 'count') {
    endMode = m
    if (m !== 'until') ev.until = undefined
    if (m !== 'count') ev.count = undefined
    else ev.count ??= 10
  }
  const DAYS = [tt('Пн'), tt('Вт'), tt('Ср'), tt('Чт'), tt('Пт'), tt('Сб'), tt('Нд')]

  // Вікно змонтоване завжди: щоразу, коли відкривається інша подія, заповнюємо поля заново
  let shown: object | null = null
  $effect(() => {
    const s = diaryUi.event
    if (!s) {
      shown = null
      return
    }
    if (s === shown) return
    shown = s
    emOpen = false
    emQuery = ''
    untrack(() => {
      ev = { ...s.ev }
      iso = s.iso
      allDay = !s.ev.start
      editing = !s.view
      repMode = presetOf(s.ev)
      endMode = s.ev.until ? 'until' : s.ev.count ? 'count' : 'never'
    })
    if (!s.view) {
      void tick().then(() => {
        input?.focus()
        input?.select()
      })
    }
  })

  // Швидкі значки за змістом: свята, робота й навчання, здоров'я, їжа й покупки, дорога й дім, відпочинок
  const PRESET = ['🎂', '🎉', '🎁', '💼', '🤝', '📞', '📝', '🎓', '📚', '🏥', '💊', '🏋️', '🍽️', '☕', '🛒', '✈️', '🚗', '🏠', '🎬', '🎵', '💰', '❤️']

  // Решта смайлів: той самий набір і пошук, що й у значку нотатки
  let emOpen = $state(false)
  let emGroups = $state.raw<EmojiGroup[]>([])
  let emTab = $state(0)
  let emQuery = $state('')
  const emLow = $derived(emQuery.trim().toLowerCase())
  const emList = $derived(emLow ? emGroups.flatMap((g) => g.items.filter(([e, k]) => k.includes(emLow) || e === emLow)).map(([e]) => e) : (emGroups[emTab]?.items.map(([e]) => e) ?? []))
  async function toggleEmoji() {
    emOpen = !emOpen
    if (emOpen && !emGroups.length) emGroups = await loadEmoji()
  }
  function pickEmoji(e: string) {
    ev.emoji = e
    emOpen = false
    emQuery = ''
  }
  const glist = $derived(groups())
  const color = $derived(colorOfEvent(ev, glist))
  const group = $derived(ev.group ? glist.find((g) => g.id === ev.group) : undefined)
  const linked = $derived(ev.noteId ? app.notes.find((n) => n.id === ev.noteId && n.deletedAt === null) : undefined)
  const kindLabel = $derived(KINDS.find((k) => k.key === ev.kind)?.label ?? tt('Подія'))

  async function newGroup() {
    const name = await promptBox(tt('Назва нової групи (наприклад, «Навчання»):'))
    if (!name?.trim()) return
    const g = addGroup(name, HUES[glist.length % HUES.length].light)
    if (g) ev.group = g.id
  }

  function setKind(k: EventKind) {
    // Колір типу міняємо лише якщо користувач не вибрав свій
    const wasDefault = !ev.color || ev.color === KIND_COLOR[ev.kind]
    ev.kind = k
    if (wasDefault) ev.color = KIND_COLOR[k]
    if (k === 'birthday') {
      allDay = true
      ev.repeat ??= 'yearly'
      ev.emoji ??= '🎂'
    }
  }

  async function save() {
    if (!st || !ev.title.trim()) return
    const out: DiaryEvent = { ...ev, title: ev.title.trim() }
    if (allDay) {
      out.start = undefined
      out.end = undefined
    } else if (!out.start) out.start = '09:00'
    if (!out.repeat) {
      out.until = undefined
      out.count = undefined
      out.every = undefined
      out.weekdays = undefined
    }
    if (out.repeat !== 'weekly' || !out.weekdays?.length) out.weekdays = undefined
    if (!out.every || out.every < 2) out.every = undefined
    if (!out.emoji) delete out.emoji
    if (!out.place?.trim()) delete out.place
    if (!out.desc?.trim()) delete out.desc
    if (out.group) delete out.color
    if (out.remind !== undefined) void ensureNotifyPermission()
    out.fired = []
    const day = parseIso(iso)
    if (st.isNew) {
      addEvent(day, out)
      close()
      return
    }
    let noteId = st.noteId
    if (noteId) {
      saveEvent(noteId, out)
      if (iso !== st.iso) noteId = moveEvent(noteId, out, day)
    }
    // Після збереження: назад до перегляду вже зміненої події
    diaryUi.event = { noteId, ev: out, iso, isNew: false, view: true }
  }

  function cancel() {
    if (!st || st.isNew) return close()
    // Скасувати правки: повертаємось до перегляду збереженої події
    diaryUi.event = { ...st, view: true }
  }

  async function remove() {
    const noteId = st?.noteId
    const id = ev.id
    if (noteId && !st?.isNew) {
      // Скасували: вікно події лишається відкритим
      if (!(await confirmBox(tt('Видалити «{title}»?{n}', { title: ev.title, n: ev.repeat ? tt(' Разом з усіма повторами.') : '' }), { ok: tt('Видалити'), danger: true }))) return
      removeEvent(noteId, id)
    }
    close()
  }

  function toggleDone() {
    if (!st?.noteId) return
    ev.done = !ev.done
    saveEvent(st.noteId, { ...ev })
    diaryUi.event = { ...st, ev: { ...ev }, view: true }
  }

  function pickNote() {
    diaryUi.pick = { title: tt('Пов’язати нотатку з подією'), onPick: (id) => (ev.noteId = id) }
  }

  /** Відкриває пов'язану нотатку: календар повертається у вигляд «День», щоб поруч був редактор */
  function openLinked() {
    if (!linked) return
    diaryUi.view = 'day'
    close()
    peekNote(linked.id)
  }

  // ----- опис для перегляду -----
  const dateLong = $derived(iso ? new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(parseIso(iso)) : '')
  const timeLine = $derived(ev.start ? (ev.end ? `${ev.start}–${ev.end}` : ev.start) : tt('весь день'))
  const remindLine = $derived(ev.remind === undefined ? '' : ev.remind === 0 && !ev.start ? tt('О 9:00') : (REMIND_OPTIONS.find((o) => o.v === ev.remind)?.label ?? ''))
  const repeatLine = $derived(describeRepeat(ev))

  function onKey(e: KeyboardEvent) {
    if (!st || diaryUi.pick) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      if (editing && !st.isNew) cancel()
      else close()
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && editing) void save()
  }
</script>

<svelte:window onkeydown={onKey} />

{#if st}
  <button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
  <div class="dlg box" role="dialog" aria-modal="true" aria-label={tt('Подія')}>
    {#if !editing}
      <div class="hd">
        <span class="pv" style="background:{hueFor(color, app.dark)}">{#if ev.emoji}{ev.emoji}{:else}<Icon name={ev.kind === 'reminder' ? 'bell' : ev.kind === 'task' ? 'check' : 'calendar'} size={16} />{/if}</span>
        <div class="vt">
          <b class:done={ev.done}>{ev.title}</b>
          <small>{kindLabel}{#if group} · <i class="gd" style="background:{hueFor(group.color, app.dark)}"></i>{group.name}{/if}</small>
        </div>
      </div>
      <div class="body view">
        <ul class="vl">
          <li><Icon name="calendar" size={14} /><span>{dateLong}<b>{timeLine}</b></span></li>
          {#if remindLine}<li><Icon name="bell" size={14} /><span>{remindLine}</span></li>{/if}
          {#if repeatLine}<li><span class="ri">↻</span><span>{repeatLine}</span></li>{/if}
          {#if ev.place}<li><span class="ri">📍</span><span>{ev.place}</span></li>{/if}
        </ul>
        {#if ev.desc}<div class="vd">{ev.desc}</div>{/if}
        {#if linked}
          <button class="ln2" onclick={openLinked}><Icon name="linknote" size={15} /><span>{tt('Відкрити нотатку «{noteTitle}»', { noteTitle: noteTitle(linked) })}</span></button>
        {/if}
        {#if ev.kind === 'task'}
          <label class="ck"><input type="checkbox" checked={!!ev.done} onchange={toggleDone} />{tt('Виконано')}</label>
        {/if}
      </div>
      <div class="ft">
        {#if st.ext}
          <span class="xt">{tt('З календаря «{name}»: лише перегляд', { name: st.ext.name })}</span>
          <span class="sp"></span>
          <button class="ghost" onclick={close}>{tt('Закрити')}</button>
        {:else}
          <button class="del" onclick={remove}>{tt('Видалити')}</button>
          <span class="sp"></span>
          <button class="ghost" onclick={close}>{tt('Закрити')}</button>
          <button class="ok" onclick={() => (editing = true)}><Icon name="pencil" size={13} />{tt('Редагувати')}</button>
        {/if}
      </div>
    {:else}
      <div class="hd">
        <span class="pv" style="background:{hueFor(color, app.dark)}">{#if ev.emoji}{ev.emoji}{:else}<Icon name={ev.kind === 'reminder' ? 'bell' : ev.kind === 'task' ? 'check' : 'calendar'} size={16} />{/if}</span>
        <input bind:this={input} class="ttl" bind:value={ev.title} placeholder={tt('Назва: обід у ресторані')} aria-label={tt('Назва')} onkeydown={(e) => e.key === 'Enter' && !e.ctrlKey && (e.preventDefault(), void save())} />
      </div>

      <div class="body">
        <div class="seg" role="radiogroup" aria-label={tt('Тип')}>
          {#each KINDS as k (k.key)}
            <button role="radio" aria-checked={ev.kind === k.key} class:on={ev.kind === k.key} onclick={() => setKind(k.key)}>{k.label}</button>
          {/each}
        </div>

        <div class="row">
          <div class="f"><span>{tt('День')}</span><DateField bind:value={iso} label={tt('День')} /></div>
          <label class="ck"><input type="checkbox" bind:checked={allDay} />{tt('Весь день')}</label>
        </div>
        {#if !allDay}
          <div class="row">
            <div class="f"><span>{tt('Початок')}</span><TimeField value={ev.start ?? ''} onchange={(v) => (ev.start = v || undefined)} label={tt('Початок')} /></div>
            <div class="f"><span>{tt('Кінець')}</span><TimeField value={ev.end ?? ''} onchange={(v) => (ev.end = v || undefined)} label={tt('Кінець')} /></div>
          </div>
        {/if}

        <div class="row">
          <label class="f grow"><span>{tt('Нагадування')}</span>
            <select bind:value={ev.remind}>
              {#each REMIND_OPTIONS as o (o.label)}<option value={o.v}>{allDay && o.v === 0 ? tt('О 9:00') : o.label}</option>{/each}
            </select>
          </label>
          <label class="f grow"><span>{tt('Повтор')}</span>
            <select value={repMode} onchange={(e) => setPreset(e.currentTarget.value as RepeatPreset)}>
              {#each REPEAT_PRESETS as o (o.key)}<option value={o.key}>{o.label}</option>{/each}
            </select>
          </label>
        </div>
        {#if repMode === 'custom'}
          <div class="f">
            <span>{tt('Повторювати кожні')}</span>
            <div class="cu">
              <input class="num" type="number" min="1" max="99" value={ev.every ?? 1} oninput={(e) => setEvery(e.currentTarget.valueAsNumber)} aria-label={tt('Кількість')} />
              <select value={ev.repeat ?? 'weekly'} onchange={(e) => setUnit(e.currentTarget.value as Repeat)} aria-label={tt('Одиниця')}>
                <option value="daily">{tt('дні')}</option>
                <option value="weekly">{tt('тижні')}</option>
                <option value="monthly">{tt('місяці')}</option>
                <option value="yearly">{tt('роки')}</option>
              </select>
            </div>
          </div>
          {#if (ev.repeat ?? 'weekly') === 'weekly'}
            <div class="f">
              <span>{tt('У дні тижня (без вибору: у той самий день)')}</span>
              <div class="wd">
                {#each DAYS as d, i (d)}<button class="dchip" class:on={ev.weekdays?.includes(i)} onclick={() => toggleDay(i)}>{d}</button>{/each}
              </div>
            </div>
          {/if}
        {/if}
        {#if repMode !== 'none'}
          <div class="f">
            <span>{tt('Закінчення повтору')}</span>
            <div class="cu">
              <select value={endMode} onchange={(e) => setEnd(e.currentTarget.value as 'never' | 'until' | 'count')}>
                <option value="never">{tt('Ніколи')}</option>
                <option value="until">{tt('До дати')}</option>
                <option value="count">{tt('Після кількості разів')}</option>
              </select>
              {#if endMode === 'until'}<DateField value={ev.until ?? ''} onchange={(v) => (ev.until = v || undefined)} label={tt('Повторювати до')} />{/if}
              {#if endMode === 'count'}<input class="num" type="number" min="2" max="999" value={ev.count ?? 10} oninput={(e) => (ev.count = Math.max(2, Math.floor(e.currentTarget.valueAsNumber) || 2))} aria-label={tt('Скільки разів')} /><span class="hs">{tt('разів разом із першою')}</span>{/if}
            </div>
          </div>
        {/if}

        <label class="f"><span>{tt('Місце')}</span><input type="text" bind:value={ev.place} placeholder={tt('Ресторан «Лаванда»')} /></label>
        <label class="f"><span>{tt('Опис')}</span><textarea rows="3" bind:value={ev.desc} placeholder={tt('Деталі події')}></textarea></label>

        <div class="f">
          <span>{tt('Група')}</span>
          <div class="gr">
            <button class="gb" class:on={!ev.group} onclick={() => (ev.group = undefined)}>{tt('Без групи')}</button>
            {#each glist as g (g.id)}
              <button class="gb" class:on={ev.group === g.id} onclick={() => (ev.group = g.id)}><i style="background:{hueFor(g.color, app.dark)}"></i>{g.name}</button>
            {/each}
            <button class="gb add" onclick={newGroup}><Icon name="plus" size={12} />{tt('Нова')}</button>
          </div>
        </div>

        <div class="f">
          <span>{tt('Пов’язана нотатка')}</span>
          {#if linked}
            <div class="ln"><Icon name="linknote" size={15} /><b>{noteTitle(linked)}</b><button class="x" aria-label={tt('Відв’язати')} onclick={() => (ev.noteId = undefined)}><Icon name="close" size={13} /></button></div>
          {:else}
            <button class="bt" onclick={pickNote}><Icon name="plus" size={15} />{tt('Обрати нотатку…')}</button>
          {/if}
        </div>

        <div class="f">
          <span>{tt('Значок')}</span>
          <div class="em">
            <input class="ein" maxlength="8" bind:value={ev.emoji} placeholder="🙂" aria-label={tt('Емодзі')} />
            {#each PRESET as e (e)}<button class="eb" class:on={ev.emoji === e} onclick={() => (ev.emoji = ev.emoji === e ? undefined : e)}>{e}</button>{/each}
            <button class="gb" class:on={emOpen} aria-expanded={emOpen} onclick={toggleEmoji}><Icon name="smile" size={14} />{tt('Усі смайли')}</button>
          </div>
          {#if emOpen}
            <div class="ep">
              <input type="text" bind:value={emQuery} placeholder={tt('Пошук')} aria-label={tt('Пошук')} />
              {#if !emLow}
                <div class="et">
                  {#each emGroups as g, i (g.name)}<button class="eb" class:on={emTab === i} title={g.name} aria-label={g.name} onclick={() => (emTab = i)}>{g.items[0]?.[0]}</button>{/each}
                </div>
              {/if}
              <div class="eg">
                {#each emList as e (e)}<button class="eb" class:on={ev.emoji === e} onclick={() => pickEmoji(e)}>{e}</button>{/each}
              </div>
            </div>
          {/if}
        </div>

        {#if !ev.group}
          <div class="f">
            <span>{tt('Колір')}</span>
            <div class="cols">
              {#each HUES as h (h.light)}
                <button class="sw" class:on={color.toLowerCase() === h.light.toLowerCase()} style="background:{hueFor(h.light, app.dark)}" aria-label={h.name} title={h.name} onclick={() => (ev.color = h.light)}></button>
              {/each}
            </div>
          </div>
        {/if}
      </div>

      <div class="ft">
        <span class="sp"></span>
        <button class="ghost" onclick={cancel}>{tt('Скасувати')}</button>
        <button class="ok" onclick={save} disabled={!ev.title.trim()}>{tt('Зберегти')}</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .box {
    position: fixed;
    z-index: 62;
    inset: 0;
    margin: auto;
    width: min(520px, calc(100vw - 24px));
    height: fit-content;
    max-height: calc(100% - 32px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px 8px;
  }
  .pv {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    flex: none;
    font-size: 16px;
  }
  .ttl {
    flex: 1;
    min-width: 0;
    height: 34px;
    border: 0;
    outline: 0;
    background: none;
    font-size: 17px;
    font-weight: 600;
  }
  .vt {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .vt b {
    font-size: 17px;
    line-height: 22px;
    overflow-wrap: anywhere;
  }
  .vt b.done {
    text-decoration: line-through;
    opacity: 0.6;
  }
  .vt small {
    color: var(--ink2);
    font-size: 12px;
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .gd {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
  }
  .body {
    padding: 4px 16px 10px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .view {
    gap: 12px;
    padding-top: 6px;
  }
  .vl {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
    font-size: 13.5px;
  }
  .vl li {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  .vl li > :global(.i),
  .vl li .ri {
    color: var(--ink2);
    width: 16px;
    flex: none;
    text-align: center;
    margin-top: 2px;
  }
  .vl li b {
    margin-left: 8px;
    font-weight: 500;
  }
  .vd {
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--fl2);
    font-size: 13px;
    line-height: 19px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-height: 180px;
    overflow-y: auto;
  }
  .ln2 {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--bd);
    font-size: 13px;
    text-align: left;
    min-width: 0;
  }
  .ln2 span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ln2:hover {
    background: var(--hv);
  }
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .seg button {
    height: 28px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    font-size: 13px;
  }
  .seg button.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .row {
    display: flex;
    gap: 10px;
    align-items: flex-end;
  }
  .f {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 12px;
    color: var(--ink2);
  }
  .f.grow {
    flex: 1;
  }
  .f input,
  .f select {
    height: 32px;
    padding: 0 8px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    color: var(--ink);
    font-size: 13px;
    min-width: 0;
  }
  .f textarea {
    padding: 6px 8px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    color: var(--ink);
    font-size: 13px;
    resize: vertical;
    min-height: 54px;
    font-family: inherit;
  }
  .cu {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-wrap: wrap;
  }
  .num {
    width: 64px;
    text-align: center;
  }
  .hs {
    font-size: 12px;
    color: var(--ink2);
  }
  .wd {
    display: flex;
    gap: 3px;
    flex-wrap: wrap;
  }
  .dchip {
    background: var(--cbtn);
  }
  .dchip {
    width: 34px;
    height: 28px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    font-size: 12.5px;
    color: var(--ink);
  }
  .dchip.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .gr {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .gb {
    background: var(--cbtn);
  }
  .gb {
    height: 26px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    font-size: 12.5px;
    color: var(--ink);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .gb i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .gb.on {
    background: var(--hv);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .gb.add {
    border-style: dashed;
    color: var(--ink2);
  }
  .ck {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    font-size: 13px;
  }
  .bt {
    height: 30px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px dashed var(--ink2);
    color: var(--ink2);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    font-size: 13px;
  }
  .ln {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 8px;
    border-radius: 7px;
    background: var(--fl2);
    color: var(--ink);
    font-size: 13px;
  }
  .ln b {
    flex: 1;
    font-weight: 500;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .x {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .x:hover {
    background: var(--hv);
  }
  .em {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    align-items: center;
  }
  .ein {
    width: 54px;
    text-align: center;
    margin-right: 4px;
  }
  .eb {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    font-size: 16px;
    line-height: 1;
  }
  .eb:hover {
    background: var(--hv);
  }
  .eb.on {
    background: var(--hv);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .ep {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 6px;
    padding: 8px;
    border: 1px solid var(--bd);
    border-radius: 12px;
  }
  .et {
    display: flex;
    gap: 2px;
    overflow-x: auto;
  }
  .et .eb {
    flex: none;
  }
  .eg {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(34px, 1fr));
    max-height: 180px;
    overflow-y: auto;
  }
  .eg .eb {
    width: 34px;
    height: 34px;
    font-size: 20px;
  }
  .cols {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sw {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid transparent;
    background-clip: padding-box;
    box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.25);
  }
  .sw.on {
    border-color: var(--ink);
  }
  .ft {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 10px 16px;
    border-top: 1px solid var(--bd);
  }
  .sp {
    flex: 1;
  }
  .xt {
    font-size: 12px;
    color: var(--ink2);
  }
  .del {
    height: 28px;
    padding: 0 10px;
    border-radius: 7px;
    color: var(--dg);
    font-size: 13px;
  }
  .del:hover {
    background: var(--hv);
  }
  .ghost {
    background: var(--cbtn);
  }
  .ghost,
  .ok {
    height: 28px;
    padding: 0 14px;
    border-radius: 7px;
    font-size: 13px;
    font-weight: 500;
    border: 1px solid var(--cbd);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .ok {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .ok:disabled {
    opacity: 0.4;
  }
</style>
