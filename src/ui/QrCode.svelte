<script lang="ts">
  import { tt } from '../core/i18n'
  import qrcode from 'qrcode-generator'

  // QR-код завжди чорний на білому, бо інакше камера телефона його не прочитає
  let { value, size = 188 }: { value: string; size?: number } = $props()

  const MARGIN = 2

  const qr = $derived.by(() => {
    try {
      const code = qrcode(0, 'M')
      code.addData(value)
      code.make()
      const n = code.getModuleCount()
      let path = ''
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) if (code.isDark(r, c)) path += `M${c + MARGIN} ${r + MARGIN}h1v1h-1z`
      }
      return { n: n + MARGIN * 2, path }
    } catch {
      return null
    }
  })
</script>

{#if qr}
  <svg class="qr" viewBox="0 0 {qr.n} {qr.n}" width={size} height={size} role="img" aria-label={tt('QR-код для підключення')} shape-rendering="crispEdges">
    <rect width={qr.n} height={qr.n} fill="#ffffff" />
    <path d={qr.path} fill="#000000" />
  </svg>
{:else}
  <p class="err">{tt('Не вдалося створити QR-код. Скористайтеся посиланням.')}</p>
{/if}

<style>
  .qr {
    display: block;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: #fff;
  }
  .err {
    font-size: 13px;
    color: var(--ink2);
  }
</style>
