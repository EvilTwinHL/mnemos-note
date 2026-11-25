<script lang="ts">
  import { tt } from '../core/i18n'
  // Час у 24-годинному форматі «ГГ:ХХ» (системні поля часу показують AM/PM залежно від мови браузера).
  let { value = $bindable(''), label = tt('Час'), onchange }: { value?: string; label?: string; onchange?: (v: string) => void } = $props()
  let text = $state(value ?? '')
  $effect(() => {
    if ((value ?? '') !== text && document.activeElement?.getAttribute('data-tf') !== 'on') text = value ?? ''
  })

  function format(raw: string): string {
    const d = raw.replace(/\D/g, '').slice(0, 4)
    return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d
  }
  function input(e: Event & { currentTarget: HTMLInputElement }) {
    text = format(e.currentTarget.value)
    e.currentTarget.value = text
  }
  function commit() {
    const m = /^(\d{1,2}):?(\d{2})?$/.exec(text.trim())
    if (!text.trim()) {
      value = ''
    } else if (m && +m[1] < 24 && +(m[2] ?? 0) < 60) {
      value = `${m[1].padStart(2, '0')}:${(m[2] ?? '00').padStart(2, '0')}`
      text = value
    } else {
      text = value ?? ''
    }
    onchange?.(value)
  }
  function step(dir: number) {
    const [h, m] = (value || '09:00').split(':').map(Number)
    const t = (((h * 60 + m + dir * 15) % 1440) + 1440) % 1440
    value = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
    text = value
    onchange?.(value)
  }
</script>

<span class="tf">
  <input
    data-tf="on"
    type="text"
    inputmode="numeric"
    placeholder={tt('ГГ:ХХ')}
    maxlength="5"
    aria-label={label}
    value={text}
    oninput={input}
    onblur={commit}
    onkeydown={(e) => (e.key === 'Enter' ? commit() : e.key === 'ArrowUp' ? (e.preventDefault(), step(1)) : e.key === 'ArrowDown' ? (e.preventDefault(), step(-1)) : null)}
  />
</span>

<style>
  .tf {
    display: inline-flex;
  }
  input {
    width: 74px;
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
  :global(.phone) input {
    height: 44px;
    font-size: 16px;
    width: 90px;
  }
</style>
