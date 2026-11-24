<script lang="ts">
  import type { Snippet } from 'svelte'

  // Рядок зі свайпом ліворуч: праворуч відкриваються дії (тека, архів, видалити)
  let { children, actions }: { children: Snippet; actions: Snippet } = $props()

  const WIDTH = 180
  let x = $state(0)
  let startX = 0
  let startY = 0
  let startOff = 0
  let tracking = $state(false)
  let decided = false
  let horizontal = false
  let moved = false

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse') return
    tracking = true
    decided = false
    moved = false
    startX = e.clientX
    startY = e.clientY
    startOff = x
  }

  function move(e: PointerEvent) {
    if (!tracking) return
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (!decided && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      decided = true
      horizontal = Math.abs(dx) > Math.abs(dy)
    }
    if (decided && horizontal) {
      moved = true
      x = Math.max(-WIDTH, Math.min(0, startOff + dx))
    }
  }

  function up() {
    if (!tracking) return
    tracking = false
    if (horizontal && decided) x = x < -WIDTH / 2 ? -WIDTH : 0
  }

  // Після свайпу клік по картці не відкриває нотатку
  function guard(e: MouseEvent) {
    if (moved) {
      e.stopPropagation()
      e.preventDefault()
      moved = false
    } else if (x !== 0) {
      e.stopPropagation()
      e.preventDefault()
      x = 0
    }
  }
</script>

<div class="swr" role="presentation" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onclickcapture={guard}>
  <div class="swi" class:snap={!tracking} style="transform:translateX({x}px)">
    <div class="main">{@render children()}</div>
    <div class="acts" style="width:{WIDTH - 8}px">{@render actions()}</div>
  </div>
</div>

<style>
  .swr {
    margin: 0 16px 10px;
    overflow: hidden;
    border-radius: 20px;
    touch-action: pan-y;
  }
  .swi {
    display: flex;
    gap: 8px;
  }
  .swi.snap {
    transition: transform 160ms ease-out;
  }
  .main {
    flex: 0 0 100%;
    min-width: 0;
  }
  .acts {
    flex: none;
    display: flex;
    gap: 6px;
  }
</style>
