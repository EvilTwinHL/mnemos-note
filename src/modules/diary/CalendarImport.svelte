<script lang="ts">
  import { confirmBox } from '../../core/ask.svelte'
  import { tt, lang } from '../../core/i18n'
  import { dateTime } from '../../core/format'
  import { HUES, hueFor } from '../../core/hues'
  import { app, menuAt } from '../../core/store.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { notify } from '../../core/store.svelte'
  import { addCalendar, addHolidayCalendar, external, HOLIDAY_COUNTRIES, isHolidayUrl, patchCalendar, refreshAll, refreshCalendar, removeCalendar } from './external.svelte'

  // Підключення календарів для читання: Apple Календар («Публічний календар»), Google, будь-який iCalendar.
  let url = $state('')
  let name = $state('')
  let color = $state('#5E8FD6')
  let help = $state(false)
  let country = $state(lang + '.ukrainian')
  function addHolidays() {
    if (!addHolidayCalendar(country)) notify(tt('Календар свят цієї країни вже підключено'))
  }

  function add() {
    if (!url.trim()) return
    addCalendar(name, url, color)
    url = ''
    name = ''
  }
  function pickColor(e: MouseEvent & { currentTarget: HTMLElement }, id: string, current: string) {
    menuAt(e.currentTarget, [{ swatches: HUES.map((h) => h.light), current, onSwatch: (hex) => patchCalendar(id, { color: hex }) }])
  }
  function pickNew(e: MouseEvent & { currentTarget: HTMLElement }) {
    menuAt(e.currentTarget, [{ swatches: HUES.map((h) => h.light), current: color, onSwatch: (hex) => (color = hex) }])
  }
  const status = (id: string) => {
    const d = external.data[id]
    if (!d) return tt('Ще не завантажено')
    if (d.error) return tt('Помилка: {error}{n}', { error: d.error, n: d.fetched ? tt(' · старі події з {dateTime}', { dateTime: dateTime(d.fetched) }) : '' })
    return tt('Оновлено {dateTime} · подій {length}', { dateTime: dateTime(d.fetched), length: d.events.length })
  }
</script>

<div class="ci">
  <section class="blk">
  <h5>{tt('Календарі для читання (Apple та інші)')}</h5>
  <p class="hint">{tt('Події з цих календарів з\'являються у щоденнику (календар, розклад, нагадування) і оновлюються самі кожні 10 хвилин і при поверненні в застосунок, якщо дані старші за 10 хвилин; негайно: кнопка «Оновити» у календарі. Змінювати їх тут не можна: правте в Apple Календарі.')}</p>

  {#each external.subs as s (s.id)}
    <div class="sub">
      <div class="r1">
        <button class="sw" style="background:{hueFor(s.color, app.dark)}" aria-label={tt('Колір календаря')} title={tt('Змінити колір')} onclick={(e) => pickColor(e, s.id, s.color)}></button>
        <input value={s.name} aria-label={tt('Назва календаря')} onchange={(e) => patchCalendar(s.id, { name: e.currentTarget.value })} />
        <label class="ck"><input type="checkbox" checked={s.enabled} onchange={(e) => patchCalendar(s.id, { enabled: e.currentTarget.checked })} />{tt('Показувати')}</label>
        <button class="x" aria-label={tt('Оновити')} title={tt('Оновити зараз')} onclick={() => refreshCalendar(s.id)}><Icon name="restore" size={14} /></button>
        <button class="x" aria-label={tt('Прибрати')} title={tt('Прибрати календар')} onclick={async () => (await confirmBox(tt('Прибрати календар «{name}» зі щоденника? Сам календар Apple не зміниться.', { name: s.name }), { ok: tt('Прибрати'), danger: true })) && removeCalendar(s.id)}><Icon name="trash" size={14} /></button>
      </div>
      {#if isHolidayUrl(s.url)}
        <label class="ck off"><input type="checkbox" checked={s.official === true} onchange={(e) => patchCalendar(s.id, { official: e.currentTarget.checked })} />{tt('Лише державні свята (без неофіційних і релігійних)')}</label>
      {/if}
      <small class:err={!!external.data[s.id]?.error}>{status(s.id)}</small>
    </div>
  {/each}
  {#if external.subs.length}
    <button class="bt" disabled={external.busy} onclick={() => refreshAll()}>{external.busy ? tt('Оновлюю…') : tt('Оновити всі зараз')}</button>
  {/if}
  </section>
  <section class="blk">
  <h5>{tt('Державні свята')}</h5>
  <p class="hint">{tt('Оберіть країну: свята з\'являться в календарі й розкладі. Беруться з публічних календарів свят Google, назви українською.')}</p>
  <div class="r1">
    <select bind:value={country} aria-label={tt('Країна')}>
      {#each HOLIDAY_COUNTRIES as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
    </select>
    <button class="bt" onclick={addHolidays}><Icon name="plus" size={14} />{tt('Додати свята')}</button>
  </div>
  </section>
  <section class="blk">
  <h5>{tt('Свій календар за посиланням')}</h5>
  <div class="add">
    <input class="u" bind:value={url} placeholder={tt('webcal://… або https://… (посилання на календар)')} aria-label={tt('Посилання на календар')} onkeydown={(e) => e.key === 'Enter' && add()} />
    <div class="r1">
      <button class="sw" style="background:{hueFor(color, app.dark)}" aria-label={tt('Колір нового календаря')} onclick={pickNew}></button>
      <input value={name} oninput={(e) => (name = e.currentTarget.value)} placeholder={tt('Назва (наприклад, Apple, Робота)')} aria-label={tt('Назва нового календаря')} />
      <button class="bt" disabled={!url.trim()} onclick={add}><Icon name="plus" size={14} />{tt('Додати')}</button>
    </div>
  </div>

  <button class="lk" onclick={() => (help = !help)}>{help ? tt('Сховати') : tt('Де взяти посилання на календар Apple?')}</button>
  {#if help}
    <ol class="steps">
      <li><b>iPhone:</b> {tt('Календар → «Календарі» → значок (i) біля потрібного календаря → ввімкніть «Публічний календар» → «Поділитися посиланням» → скопіюйте.')}</li>
      <li><b>Mac:</b> {tt('Календар → у списку зліва клацніть календар правою кнопкою → «Поділитись календарем…» → «Публічний календар» → «Копіювати посилання».')}</li>
      <li>{tt('Вставте посилання вище. Google Календар теж підходить: Налаштування календаря → «Секретна адреса у форматі iCal».')}</li>
      <li class="warn">{tt('Публічний календар Apple доступний за посиланням усім, хто його знає. Не діліться ним і вимкніть «Публічний календар», коли він не потрібен.')}</li>
    </ol>
  {/if}
  <p class="hint">{tt('Для імпорту потрібен вхід у профіль: календар читає ваш сервер.')}</p>
  </section>
</div>

<style>
  .ci {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .blk {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 16px;
    border-radius: 12px;
    background: var(--fl2);
    border: 1px solid var(--bd);
  }
  h5 {
    margin: 0;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink2);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
  .sub {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    border-radius: 8px;
    background: var(--fl);
    border: 1px solid var(--bd);
  }
  .r1 {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .r1 input:not([type]),
  .add input {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 13px;
  }
  .sw {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    flex: none;
    box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.3);
  }
  .ck {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12.5px;
    white-space: nowrap;
  }
  .x {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    flex: none;
  }
  .x:hover {
    background: var(--hv);
    color: var(--ink);
  }
  small {
    font-size: 11.5px;
    color: var(--ink2);
  }
  small.err {
    color: var(--dg);
  }
  .add {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  select {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 13px;
  }
  .ck.off {
    font-size: 12px;
    color: var(--ink2);
  }
  .bt {
    background: var(--cbtn);
  }
  .bt {
    height: 28px;
    padding: 0 12px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    align-self: flex-start;
  }
  .r1 .bt {
    align-self: auto;
  }
  .bt:disabled {
    opacity: 0.4;
  }
  .lk {
    align-self: flex-start;
    font-size: 12.5px;
    color: var(--ink2);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .steps {
    margin: 0;
    padding-left: 18px;
    font-size: 12.5px;
    line-height: 18px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .steps .warn {
    color: var(--dg);
  }
</style>
