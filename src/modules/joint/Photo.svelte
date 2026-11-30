<script lang="ts">
  import type { JointFiles } from './files'

  let { id, files, small = false }: { id: string; files: JointFiles; small?: boolean } = $props()
  const src = $derived(files.url(id))
  let big = $state(false)
</script>

{#await src then url}
  {#if url}
    <button type="button" class="ph" class:small class:big aria-label="📷" onclick={() => (big = !big)}><img src={url} alt="" /></button>
  {/if}
{/await}

<style>
  .ph {
    display: block;
    padding: 0;
    border-radius: 12px;
    overflow: hidden;
    max-width: 220px;
  }
  .ph img {
    display: block;
    width: 100%;
    height: auto;
  }
  .small {
    max-width: 110px;
  }
  .big {
    max-width: 100%;
  }
</style>
