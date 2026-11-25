<script lang="ts">
  import { tt } from '../core/i18n'
  import Icon from './Icon.svelte'

  // Дата «ДД.ММ.РРРР». Значення (value) зберігається як 2026-11-23. Кнопка календаря відкриває системний вибір дати.
  let { value = $bindable(''), label = tt('Дата'), onchange }: { value?: string; label?: string; onchange?: (v: string) => void } = $props()

  const show = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '')
  let text = $state(show(value))
  let picker: HTMLInputElement | undefined = $state()
  $effect(() => {
    if (show(value) !== text && document.activeElement?.getAttribute('data-df') !== 'on') text = show(value)
  })

  function format(raw: string): string {
    const d = raw.replace(/\D/g, '').slice(0, 8)
    if (d.length > 4) return `${d.slice(0, 2)}.${d.slice(2, 4)}.${d.slice(4)}`
    if (d.length > 2) return `${d.slice(0, 2)}.${d.slice(2)}`
    return d
  }
  function input(e: Event & { currentTarget: HTMLInputElement }) {
    text = format(e.currentTarget.value)
    e.currentTarget.value = text
  }
  function commit() {
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text)
    if (m) {
      const dt = new Date(+m[3], +m[2] - 1, +m[1])
      if (dt.getFullYear() === +m[3] && dt.getMonth() === +m[2] - 1 && dt.getDate() === +m[1]) {
        value = `${m[3]}-${m[2]}-${m[1]}`
        text = show(value)
        onchange?.(value)
        return
      }
    }
    text = show(value)
  }
  function shift(n: number) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8)) : new Date()
    base.setDate(base.getDate() + n)
    value = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`
    text = show(value)
    onchange?.(value)
  }
</script>

<span class="df">
  <button class="st" type="button" aria-label={tt('Попередній день')} onclick={() => shift(-1)}><Icon name="chev-l" size={13} /></button>
  <input
    data-df="on"
    type="text"
    inputmode="numeric"
    placeholder={tt('ДД.ММ.РРРР')}
    maxlength="10"
    aria-label={label}
    value={text}
    oninput={input}
    onblur={commit}
    onkeydown={(e) => e.key === 'Enter' && commit()}
  />
  <button class="st" type="button" aria-label={tt('Наступний день')} onclick={() => shift(1)}><Icon name="chev-r" size={13} /></button>
  <button class="st cal" type="button" aria-label={tt('Вибрати в календарі')} onclick={() => picker?.showPicker?.()}><Icon name="calendar" size={14} /></button>
  <input
    bind:this={picker}
    class="hid"
    type="date"
    tabindex="-1"
    aria-hidden="true"
    {value}
    onchange={(e) => {
      if (e.currentTarget.value) {
        value = e.currentTarget.value
        text = show(value)
        onchange?.(value)
      }
    }}
  />
</span>

<style>
  .df {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    position: relative;
  }
  input[type='text'] {
    width: 104px;
    height: 32px;
    padding: 0 8px;
    text-align: center;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    color: var(--ink);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .st {
    width: 24px;
    height: 32px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
  }
  .st:hover {
    background: var(--hv);
  }
  .hid {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  :global(.phone) input[type='text'] {
    height: 44px;
    font-size: 16px;
    width: 120px;
  }
  :global(.phone) .st {
    height: 44px;
    width: 32px;
  }
</style>
