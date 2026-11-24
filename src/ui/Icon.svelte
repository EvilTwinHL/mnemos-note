<script lang="ts">
  import { ICONS } from './icons'

  let { name, size = 20 }: { name: string; size?: number } = $props()
</script>

<svg class="i" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">{@html ICONS[name] ?? ''}</svg>
