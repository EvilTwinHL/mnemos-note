<script lang="ts">
  // Час двома списками, завжди 24 години (системне поле часу в iPhone та Windows показує AM/PM).
  // На телефоні списки крутяться барабаном.
  import { jt } from './words'

  let { value, onchange, label }: { value: string; onchange: (v: string) => void; label: string } = $props()

  const two = (n: number) => String(n).padStart(2, '0')
  const hour = $derived(value.slice(0, 2))
  const minute = $derived(value.slice(3, 5))
  const HOURS = Array.from({ length: 24 }, (_, i) => two(i))
  const minutes = $derived([...new Set([...Array.from({ length: 12 }, (_, i) => two(i * 5)), minute || '00'])].sort())
</script>

<span class="ts" role="group" aria-label={label}>
  <select aria-label="{label}: {jt('hour')}" value={hour} onchange={(e) => onchange(e.currentTarget.value ? `${e.currentTarget.value}:${minute || '00'}` : '')}>
    <option value="">––</option>
    {#each HOURS as h (h)}<option value={h}>{h}</option>{/each}
  </select>
  <b>:</b>
  <select aria-label="{label}: {jt('minute')}" value={minute} disabled={!hour} onchange={(e) => onchange(`${hour}:${e.currentTarget.value}`)}>
    {#if !hour}<option value="">––</option>{/if}
    {#each minutes as m (m)}<option value={m}>{m}</option>{/each}
  </select>
</span>

<style>
  .ts {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .ts select {
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
</style>
