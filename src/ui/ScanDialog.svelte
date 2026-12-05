<script lang="ts">
  import { tick } from 'svelte'
  import { ed } from '../core/editing.svelte'
  import { insertImages } from '../core/files'
  import { tt } from '../core/i18n'
  import { documentLook, isConvex, outputSize, warp, type Point, type Quad } from '../core/scan'
  import { app, notify } from '../core/store.svelte'
  import { dlgx } from './dlgclose'

  // Сканування документа: знімок → чотири кути аркуша → вирівняний аркуш вставляється в нотатку картинкою.
  // Усе рахується на пристрої.

  /** Більший знімок зменшуємо одразу: аркуш у нотатці все одно не ширший за 1600 */
  const MAX_SOURCE = 2400
  const MAX_SIDE = 1600
  const NAMES = [tt('Верхній лівий кут'), tt('Верхній правий кут'), tt('Нижній правий кут'), tt('Нижній лівий кут')]

  let step = $state<'pick' | 'crop' | 'result'>('pick')
  let source = $state.raw<HTMLCanvasElement | null>(null)
  let quad = $state<Quad>([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }])
  let mono = $state(true)
  let busy = $state(false)
  let view = $state<HTMLCanvasElement>()
  let result = $state<HTMLCanvasElement>()
  let stage = $state<HTMLDivElement>()
  const ok = $derived(step !== 'pick' && isConvex(quad))

  const close = () => (app.scanFor = null)

  // Поля вибору файла мають бути на сторінці: від'єднане від неї поле телефон після камери
  // може «забути», і тоді знімок нікуди не приходить
  let cameraInput = $state<HTMLInputElement>()
  let fileInput = $state<HTMLInputElement>()
  let opening = $state(false)
  let failed = $state(false)

  function picked(input: HTMLInputElement) {
    const file = input.files?.[0]
    // Щоб той самий знімок можна було вибрати ще раз
    input.value = ''
    if (file) void load(file)
  }

  async function load(file: Blob) {
    opening = true
    failed = false
    const url = URL.createObjectURL(file)
    try {
      // Картинка, а не createImageBitmap: вона сама враховує поворот знімка й відкриває все, що вміє браузер
      const img = new Image()
      img.src = url
      await img.decode()
      const k = Math.min(1, MAX_SOURCE / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * k)
      canvas.height = Math.round(img.naturalHeight * k)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      const { width: w, height: h } = canvas
      const mx = w * 0.08
      const my = h * 0.08
      quad = [{ x: mx, y: my }, { x: w - mx, y: my }, { x: w - mx, y: h - my }, { x: mx, y: h - my }]
      await show(canvas)
    } catch {
      // Повідомлення прямо у вікні: спливаюче внизу тут легко не помітити
      failed = true
      step = 'pick'
    } finally {
      URL.revokeObjectURL(url)
      opening = false
    }
  }

  async function show(canvas: HTMLCanvasElement) {
    source = canvas
    step = 'crop'
    await tick()
    if (!view) return
    view.width = canvas.width
    view.height = canvas.height
    view.getContext('2d')!.drawImage(canvas, 0, 0)
  }

  /** Повертає знімок на 90° за годинниковою стрілкою разом із кутами */
  function rotate() {
    if (!source) return
    const canvas = document.createElement('canvas')
    canvas.width = source.height
    canvas.height = source.width
    const g = canvas.getContext('2d')!
    g.translate(canvas.width, 0)
    g.rotate(Math.PI / 2)
    g.drawImage(source, 0, 0)
    const turn = (p: Point) => ({ x: canvas.width - p.y, y: p.x })
    const [tl, tr, br, bl] = quad
    // Колишній нижній лівий стає верхнім лівим
    quad = [turn(bl), turn(tl), turn(tr), turn(br)]
    void show(canvas)
  }

  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v))
  function move(i: number, x: number, y: number) {
    if (!source) return
    quad[i] = { x: clamp(x, source.width), y: clamp(y, source.height) }
  }

  /** Зсув пальця відносно кута, щоб кут не стрибав під палець */
  let grab: Point = { x: 0, y: 0 }
  function point(e: PointerEvent): Point {
    const r = stage!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * source!.width, y: ((e.clientY - r.top) / r.height) * source!.height }
  }
  function down(e: PointerEvent, i: number) {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const p = point(e)
    grab = { x: quad[i].x - p.x, y: quad[i].y - p.y }
  }
  function drag(e: PointerEvent, i: number) {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
    const p = point(e)
    move(i, p.x + grab.x, p.y + grab.y)
  }
  function arrows(e: KeyboardEvent, i: number) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!d || !source) return
    e.preventDefault()
    const k = Math.max(source.width, source.height) * (e.shiftKey ? 0.05 : 0.005)
    move(i, quad[i].x + d[0] * k, quad[i].y + d[1] * k)
  }

  async function straighten() {
    if (!source || !ok) return
    busy = true
    step = 'result'
    await tick()
    // Даємо вікну намалювати «Обробка…», перш ніж рахувати
    await new Promise((r) => setTimeout(r, 30))
    try {
      const src = source.getContext('2d')!.getImageData(0, 0, source.width, source.height)
      const { width, height } = outputSize(quad, MAX_SIDE)
      const out = warp(src, quad, width, height)
      if (mono) documentLook(out)
      if (result) {
        result.width = width
        result.height = height
        result.getContext('2d')!.putImageData(new ImageData(out.data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
      }
    } catch {
      notify(tt('Не вдалося обробити знімок'))
      step = 'crop'
      if (source) await show(source)
    }
    busy = false
  }

  function setMono(v: boolean) {
    if (mono === v || busy) return
    mono = v
    void straighten()
  }

  async function back() {
    if (source) await show(source)
  }

  async function insert() {
    if (!result || busy) return
    busy = true
    const blob = await new Promise<Blob | null>((r) => result!.toBlob(r, 'image/jpeg', 0.92))
    if (blob && ed.editor?.isEditable && app.selectedId === app.scanFor) {
      await insertImages([new File([blob], `${tt('Скан')}.jpg`, { type: 'image/jpeg' })])
      close()
    } else notify(tt('Не вдалося вставити: відкрийте нотатку для редагування'))
    busy = false
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && app.scanFor && close()} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Сканувати документ')}>
  <div class="hd">
    <h2>{tt('Сканувати документ')}</h2>
    <p>
      {#if opening}{tt('Відкриваю знімок…')}
      {:else if failed && step === 'pick'}<span class="warn">{tt('Не вдалося відкрити знімок')}</span>
      {:else if step === 'pick'}{tt('Сфотографуйте аркуш на темнішому тлі, щоб було видно краї.')}
      {:else if step === 'crop'}{tt('Перетягніть чотири точки на кути аркуша.')}
      {:else if busy}{tt('Обробка…')}
      {:else}{tt('Так аркуш виглядатиме в нотатці.')}{/if}
    </p>
  </div>

  {#if step === 'crop' && source}
    <div class="area">
      <div class="stage" bind:this={stage}>
        <canvas bind:this={view}></canvas>
        <svg viewBox="0 0 {source.width} {source.height}" preserveAspectRatio="none" aria-hidden="true">
          <polygon class:bad={!ok} points={quad.map((p) => `${p.x},${p.y}`).join(' ')} />
        </svg>
        {#each quad as p, i (i)}
          <button
            class="dot"
            style="left:{(p.x / source.width) * 100}%;top:{(p.y / source.height) * 100}%"
            aria-label={NAMES[i]}
            onpointerdown={(e) => down(e, i)}
            onpointermove={(e) => drag(e, i)}
            onkeydown={(e) => arrows(e, i)}
          ></button>
        {/each}
      </div>
    </div>
  {:else if step === 'result'}
    <div class="area"><canvas class="done" bind:this={result}></canvas></div>
  {/if}

  <input class="hidden" type="file" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true" bind:this={cameraInput} onchange={(e) => picked(e.currentTarget)} />
  <input class="hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" bind:this={fileInput} onchange={(e) => picked(e.currentTarget)} />

  <div class="ft">
    {#if step === 'pick'}
      {#if app.phone}<button class="pr" onclick={() => cameraInput?.click()} disabled={opening}>{tt('Зробити фото')}</button>{/if}
      <button class={app.phone ? 'ghost' : 'pr'} onclick={() => fileInput?.click()} disabled={opening}>{tt('Вибрати знімок')}</button>
    {:else if step === 'crop'}
      {#if !ok}<span class="warn">{tt('Кути перехрещуються: розставте їх по колу.')}</span>{/if}
      <button class="ghost" onclick={() => (step = 'pick')}>{tt('Інший знімок')}</button>
      <button class="ghost" onclick={rotate}>{tt('Повернути на 90°')}</button>
      <button class="pr" onclick={straighten} disabled={!ok}>{tt('Далі')}</button>
    {:else}
      <span class="looks" role="group" aria-label={tt('Вигляд')}>
        <button class="ghost" aria-pressed={mono} class:on={mono} onclick={() => setMono(true)}>{tt('Чорно-білий')}</button>
        <button class="ghost" aria-pressed={!mono} class:on={!mono} onclick={() => setMono(false)}>{tt('Кольоровий')}</button>
      </span>
      <button class="ghost" onclick={back} disabled={busy}>{tt('Назад')}</button>
      <button class="pr" onclick={insert} disabled={busy}>{tt('Вставити в нотатку')}</button>
    {/if}
  </div>
</div>

<style>
  .box {
    position: fixed;
    z-index: 41;
    inset: 0;
    margin: auto;
    height: fit-content;
    width: min(720px, calc(100vw - 24px));
    display: flex;
    flex-direction: column;
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  .hd {
    padding: 22px 56px 8px 24px;
  }
  h2 {
    font-size: 22px;
    line-height: 28px;
    font-weight: 700;
  }
  :global(.desk) h2 {
    font-size: 17px;
  }
  .hd p {
    margin-top: 4px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ink2);
  }
  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .area {
    display: flex;
    justify-content: center;
    padding: 12px 24px;
  }
  .stage {
    position: relative;
    max-width: 100%;
  }
  canvas {
    display: block;
    max-width: 100%;
    max-height: 55vh;
  }
  .done {
    border: 1px solid var(--bd);
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  polygon {
    fill: rgba(47, 123, 246, 0.15);
    stroke: #2f7bf6;
    stroke-width: 2px;
    vector-effect: non-scaling-stroke;
  }
  polygon.bad {
    stroke: var(--dg);
  }
  /* Мішень для пальця 44px, видно кружечок 18px */
  .dot {
    position: absolute;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    padding: 0;
    border: 0;
    background: none;
    touch-action: none;
    cursor: grab;
  }
  .dot::after {
    content: '';
    position: absolute;
    inset: 13px;
    border-radius: 50%;
    background: #fff;
    border: 3px solid #2f7bf6;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  }
  .dot:focus-visible {
    outline: 2px solid #2f7bf6;
    border-radius: 50%;
  }
  .ft {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 20px 18px;
  }
  .looks {
    display: flex;
    gap: 6px;
    margin-right: auto;
  }
  .warn {
    margin-right: auto;
    font-size: 13px;
    color: var(--dg);
  }
  .ghost,
  .pr {
    height: 40px;
    padding: 0 18px;
    border-radius: 20px;
    font-weight: 600;
  }
  .ghost {
    background: var(--cbtn);
    border: 1px solid var(--cbd);
  }
  .ghost.on {
    border: 1.5px solid var(--ink);
  }
  .pr {
    background: var(--mk);
    color: var(--onmk);
    border: 1.5px solid var(--ink);
  }
  button:disabled {
    opacity: 0.5;
  }
</style>
