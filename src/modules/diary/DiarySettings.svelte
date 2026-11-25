<script lang="ts">
  import { confirmBox } from '../../core/ask.svelte'
  import { tt } from '../../core/i18n'
  import { HUES, hueFor } from '../../core/hues'
  import { app, menuAt } from '../../core/store.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { ensureYearPages, setYearPages, yearPagesOn } from './daily'
  import { diaryUi, setSoonDays } from './ui.svelte'
  import CalendarImport from './CalendarImport.svelte'
  import { addGroup, groups, recolorGroup, removeGroup, renameGroup, seedGroups } from './groups'
  import { touchPref } from '../../core/prefs.svelte'
  import { loadHeaderOpts, saveHeaderOpts } from './header'
  import { onDestroy } from 'svelte'
  import { addHabit, diaryOpts, removeHabit, renameHabit, setOption } from './options.svelte'

  const welcome = diaryUi.welcome
  onDestroy(() => (diaryUi.welcome = false))
  let habit = $state('')
  function newHabit() {
    addHabit(habit)
    habit = ''
  }

  // Налаштування щоденника в «Налаштування» → «Модулі»: групи подій і дані в заголовку нових днів
  const list = $derived(groups())
  let name = $state('')
  let opts = $state(loadHeaderOpts())
  $effect(() => {
    if (app.ready) seedGroups()
  })

  let pages = $state(yearPagesOn())
  function togglePages(on: boolean) {
    pages = on
    setYearPages(on)
    if (on) void ensureYearPages()
  }
  const setOpt = (k: 'time' | 'rates', v: boolean) => {
    opts = { ...opts, [k]: v }
    saveHeaderOpts(opts)
    touchPref('settings.diaryHeader')
  }
  function add() {
    if (!name.trim()) return
    addGroup(name, HUES[list.length % HUES.length].light)
    name = ''
  }
  function pickColor(e: MouseEvent & { currentTarget: HTMLElement }, id: string, current: string) {
    menuAt(e.currentTarget, [{ swatches: HUES.map((h) => h.light), current, onSwatch: (hex) => recolorGroup(id, hex) }])
  }
  async function remove(id: string, n: string) {
    if (await confirmBox(tt('Видалити групу «{n}»? Події лишаться, але втратять колір групи.', { n }), { ok: tt('Видалити'), danger: true })) removeGroup(id)
  }
</script>

<div class="ds">
  {#if welcome}
    <section class="blk">
      <h5>{tt('Налаштуйте щоденник')}</h5>
      <p class="hint">{tt('Підключіть свої календарі й свята та оберіть, що показувати. Усе це можна змінити пізніше: Налаштування → Модулі → Щоденник.')}</p>
    </section>
    <CalendarImport />
  {/if}
  <section class="blk">
    <h5>{tt('Додаткові можливості')}</h5>
    <label class="ck"><input type="checkbox" checked={diaryOpts.mood} onchange={(e) => setOption('mood', e.currentTarget.checked)} />{tt('Трекер настрою')}</label>
    <label class="ck"><input type="checkbox" checked={diaryOpts.habits} onchange={(e) => setOption('habits', e.currentTarget.checked)} />{tt('Трекер звичок')}</label>
    {#if diaryOpts.habits}
      {#each diaryOpts.list as h (h.id)}
        <div class="gr">
          <input value={h.name} aria-label={tt('Назва звички')} onchange={(e) => renameHabit(h.id, e.currentTarget.value)} />
          <button class="x" aria-label={tt('Видалити звичку {name}', { name: h.name })} onclick={() => removeHabit(h.id)}><Icon name="trash" size={14} /></button>
        </div>
      {/each}
      <div class="gr add">
        <input bind:value={habit} placeholder={tt('Нова звичка')} aria-label={tt('Нова звичка')} onkeydown={(e) => e.key === 'Enter' && newHabit()} />
        <button class="bt" onclick={newHabit} disabled={!habit.trim()}><Icon name="plus" size={14} />{tt('Додати')}</button>
      </div>
    {/if}
    <label class="ck"><input type="checkbox" checked={diaryOpts.review} onchange={(e) => setOption('review', e.currentTarget.checked)} />{tt('Огляд тижня (у вигляді «Тиждень»)')}</label>
  </section>
  <section class="blk">
  <h5>{tt('Групи подій')}</h5>
  <p class="hint">{tt('Колір групи видно в календарі: наприклад, «Робота» синім, «Дім» зеленим. Групу обирають у вікні події.')}</p>
  {#each list as g (g.id)}
    <div class="gr">
      <button class="sw" style="background:{hueFor(g.color, app.dark)}" aria-label={tt('Колір групи {name}', { name: g.name })} title={tt('Змінити колір')} onclick={(e) => pickColor(e, g.id, g.color)}></button>
      <input value={g.name} aria-label={tt('Назва групи')} onchange={(e) => renameGroup(g.id, e.currentTarget.value)} />
      <button class="x" aria-label={tt('Видалити групу {name}', { name: g.name })} onclick={() => remove(g.id, g.name)}><Icon name="trash" size={14} /></button>
    </div>
  {:else}
    <p class="hint">{tt('Груп ще немає.')}</p>
  {/each}
  <div class="gr add">
    <input bind:value={name} placeholder={tt('Нова група')} aria-label={tt('Нова група')} onkeydown={(e) => e.key === 'Enter' && add()} />
    <button class="bt" onclick={add} disabled={!name.trim()}><Icon name="plus" size={14} />{tt('Додати')}</button>
  </div>
  </section>
  <section class="blk">
  <h5>{tt('Сторінки днів і планування')}</h5>
  <label class="ck"><input type="checkbox" checked={pages} onchange={(e) => togglePages(e.currentTarget.checked)} />{tt('Створювати порожні сторінки днів до кінця року (з нового року знову до його кінця)')}</label>
  <label class="ck sel">{tt('Найближчі події показувати на')}
    <select value={diaryUi.soonDays} onchange={(e) => setSoonDays(Number(e.currentTarget.value))}>
      <option value={1}>{tt('сьогодні')}</option>
      <option value={2}>{tt('2 дні (сьогодні й завтра)')}</option>
      <option value={3}>{tt('3 дні')}</option>
      <option value={7}>{tt('7 днів')}</option>
      <option value={14}>{tt('14 днів')}</option>
    </select>
  </label>
  </section>
  <section class="blk">
  <h5>{tt('Заголовок нових днів')}</h5>
  <p class="hint">{tt('Дані показуються чипами в рядку властивостей сторінки дня, у текст нотатки вони не потрапляють.')}</p>
  <label class="ck"><input type="checkbox" checked={opts.time} onchange={(e) => setOpt('time', e.currentTarget.checked)} />{tt('Час створення сторінки')}</label>
  <label class="ck"><input type="checkbox" checked={opts.rates} onchange={(e) => setOpt('rates', e.currentTarget.checked)} />{tt('Курс НБУ: USD і EUR (потрібен інтернет)')}</label>
  </section>

  {#if !welcome}<CalendarImport />{/if}
</div>

<style>
  .ds {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .blk {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
    border-radius: 12px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  h5 {
    margin: 0 0 2px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  .hint {
    margin: 0 0 4px;
    font-size: 12px;
    color: var(--ink2);
  }
  .gr {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .gr input {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border-radius: 7px;
    border: 1px solid var(--bd);
    background: var(--fl2);
    font-size: 13px;
  }
  .sw {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    flex: none;
    box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.3);
  }
  .x {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .x:hover {
    background: var(--hv);
    color: var(--dg);
  }
  .bt {
    height: 28px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--bd);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
  }
  .bt:disabled {
    opacity: 0.4;
  }
  .ck.sel select {
    height: 26px;
    padding: 0 6px;
    border-radius: 7px;
    border: 1px solid var(--bd);
    background: var(--fl);
    font-size: 13px;
  }
  .ck {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    min-height: 26px;
  }
</style>
