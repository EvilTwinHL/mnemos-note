<script lang="ts">
  import { ed } from '../core/editing.svelte'
  import { imageBlob, imageUrl, saveImage } from '../core/files'
  import { tt } from '../core/i18n'
  import { imageEdit, sizeOf, titleOf } from '../core/imageedit.svelte'
  import { saveFile } from '../core/save'
  import { notify } from '../core/store.svelte'
  import { dlgx } from './dlgclose'
  import Icon from './Icon.svelte'

  // Дотик до картинки: розмір у тексті, збереження на пристрій і малювання поверх (олівець, гумка, відміна)
  const SIZES = [0, 25, 50, 75, 100]
  const COLORS = ['#111111', '#e5322d', '#2f7bf6', '#1f9d55', '#f5b700', '#ffffff']
  const WIDTHS = [4, 10, 22]
  const MAX_SIDE = 1600

  let url = $state('')
  let mode = $state<'view' | 'draw'>('view')
  let busy = $state(false)
  let canvas = $state<HTMLCanvasElement>()
  let base: HTMLImageElement | null = null
  let layer: HTMLCanvasElement | null = null
  let color = $state(COLORS[1])
  let width = $state(WIDTHS[0])
  let erase = $state(false)
  let undo = $state.raw<ImageData[]>([])
  let last: { x: number; y: number } | null = null

  const editable = $derived(!!ed.editor?.isEditable)
  const id = $derived(imageEdit.src.startsWith('mn:') ? imageEdit.src.slice(3) : '')

  $effect(() => {
    if (!imageEdit.open) return
    mode = 'view'
    void imageUrl(imageEdit.src).then((u) => (url = u ?? ''))
  })

  const close = () => {
    imageEdit.open = false
    url = ''
    base = null
    layer = null
    undo = []
  }

  /** Місце картинки в тексті: за її джерелом (позиція могла зміститися, поки вікно було відкрите) */
  function find(src: string): { pos: number; attrs: Record<string, unknown> } | null {
    const e = ed.editor
    if (!e) return null
    let found: { pos: number; attrs: Record<string, unknown> } | null = null
    e.state.doc.descendants((node, pos) => {
      if (!found && node.type.name === 'image' && node.attrs.src === src) found = { pos, attrs: { ...node.attrs } }
      return !found
    })
    return found
  }

  function change(attrs: Record<string, unknown>) {
    const e = ed.editor
    const at = find(imageEdit.src)
    if (!e || !at || !e.isEditable) return false
    e.view.dispatch(e.state.tr.setNodeMarkup(at.pos, undefined, { ...at.attrs, ...attrs }))
    return true
  }

  function setSize(size: number) {
    if (!editable) return
    if (change({ title: titleOf(size) })) imageEdit.size = sizeOf(titleOf(size))
  }

  async function download() {
    const file = id ? await imageBlob(id) : null
    if (!file) return notify(tt('Не вдалося зберегти картинку'))
    const name = (imageEdit.alt || tt('Картинка')).replace(/[\\/:*?"<>|]+/g, '_')
    await saveFile(file.blob, `${name}.${file.ext}`)
  }

  // ---------- Малювання ----------
  function paint() {
    const c = canvas
    if (!c || !base || !layer) return
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(base, 0, 0, c.width, c.height)
    ctx.drawImage(layer, 0, 0)
  }

  async function startDraw() {
    if (!url) return
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch {
      return notify(tt('Не вдалося відкрити картинку'))
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    base = img
    layer = document.createElement('canvas')
    layer.width = Math.max(1, Math.round(img.naturalWidth * scale))
    layer.height = Math.max(1, Math.round(img.naturalHeight * scale))
    undo = []
    erase = false
    mode = 'draw'
    queueMicrotask(() => {
      if (canvas && layer) {
        canvas.width = layer.width
        canvas.height = layer.height
        paint()
      }
    })
  }

  const point = (e: PointerEvent) => {
    const r = canvas!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * canvas!.width, y: ((e.clientY - r.top) / r.height) * canvas!.height }
  }

  function down(e: PointerEvent) {
    if (!layer) return
    canvas!.setPointerCapture(e.pointerId)
    const ctx = layer.getContext('2d')!
    undo = [...undo.slice(-19), ctx.getImageData(0, 0, layer.width, layer.height)]
    last = point(e)
    stroke(last)
  }
  function move(e: PointerEvent) {
    if (last) stroke(point(e))
  }
  function up() {
    last = null
  }

  /** Лінія до нової точки; товщина відносно ширини картинки, щоб слід виглядав однаково на будь-якому знімку */
  function stroke(to: { x: number; y: number }) {
    if (!layer || !last) return
    const ctx = layer.getContext('2d')!
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = (width / 800) * layer.width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(last.x, last.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
    last = to
    paint()
  }

  function undoStroke() {
    if (!layer || !undo.length) return
    layer.getContext('2d')!.putImageData(undo[undo.length - 1], 0, 0)
    undo = undo.slice(0, -1)
    paint()
  }

  async function saveDrawing() {
    if (!canvas || busy) return
    busy = true
    try {
      const blob = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/webp', 0.9))
      if (!blob) throw new Error('canvas')
      const newId = await saveImage(blob, imageEdit.alt || 'edit')
      if (!change({ src: `mn:${newId}` })) throw new Error('note')
      close()
    } catch {
      notify(tt('Не вдалося зберегти малюнок: відкрийте нотатку для редагування'))
    }
    busy = false
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && imageEdit.open && (mode === 'draw' ? (mode = 'view') : close())} />

<button class="scrim" aria-label={tt('Закрити')} onclick={close}></button>
<div class="dlg box" use:dlgx role="dialog" aria-modal="true" aria-label={tt('Картинка')}>
  {#if mode === 'view'}
    <div class="pv">{#if url}<img src={url} alt={imageEdit.alt} />{/if}</div>
    {#if editable}
      <div class="row" role="group" aria-label={tt('Розмір у тексті')}>
        <span class="lbl">{tt('Розмір у тексті')}</span>
        {#each SIZES as s (s)}<button class="chip" class:on={imageEdit.size === s} onclick={() => setSize(s)}>{s ? `${s}%` : tt('Авто')}</button>{/each}
      </div>
    {/if}
    <div class="row">
      <button class="act" onclick={download}><Icon name="save" size={18} />{tt('Зберегти на пристрій')}</button>
      {#if editable}<button class="act" onclick={startDraw} disabled={!url}><Icon name="pencil" size={18} />{tt('Малювати')}</button>{/if}
    </div>
  {:else}
    <div class="pv"><canvas bind:this={canvas} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}></canvas></div>
    <div class="row" role="group" aria-label={tt('Колір')}>
      {#each COLORS as c (c)}<button class="dot" class:on={color === c && !erase} style="background:{c}" aria-label={c} onclick={() => ((color = c), (erase = false))}></button>{/each}
      <button class="chip" class:on={erase} aria-pressed={erase} onclick={() => (erase = !erase)}><Icon name="eraser" size={16} />{tt('Гумка')}</button>
    </div>
    <div class="row" role="group" aria-label={tt('Товщина')}>
      {#each WIDTHS as w (w)}<button class="chip" class:on={width === w} aria-label={`${tt('Товщина')} ${w}`} onclick={() => (width = w)}><span class="bar" style="height:{Math.max(2, w / 3)}px"></span></button>{/each}
      <button class="chip" onclick={undoStroke} disabled={!undo.length}><Icon name="undo" size={16} />{tt('Скасувати')}</button>
    </div>
    <div class="row">
      <button class="act" onclick={() => (mode = 'view')}>{tt('Назад')}</button>
      <button class="pr" onclick={saveDrawing} disabled={busy}>{tt('Зберегти малюнок')}</button>
    </div>
  {/if}
</div>

<style>
  .box {
    position: fixed;
    z-index: 61;
    inset: 0;
    margin: auto;
    height: fit-content;
    width: min(640px, calc(100vw - 24px));
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px;
    background: var(--bg);
  }
  :global(.phone) .box {
    top: auto;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
  }
  .pv {
    display: flex;
    justify-content: center;
    padding-top: 28px;
    background: var(--fl2);
    border-radius: 14px;
    padding: 10px;
    margin-top: 30px;
  }
  .pv img,
  canvas {
    display: block;
    max-width: 100%;
    max-height: 45vh;
    border-radius: 8px;
  }
  canvas {
    touch-action: none;
    cursor: crosshair;
    background: #fff;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .lbl {
    font-size: 13px;
    color: var(--ink2);
    margin-right: 4px;
  }
  .chip,
  .act {
    min-height: 40px;
    padding: 0 14px;
    border-radius: 12px;
    border: 1px solid var(--bd);
    background: var(--fl2);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
  }
  .chip.on {
    background: var(--inv);
    color: var(--oninv);
    border-color: var(--inv);
  }
  .act {
    flex: 1;
    justify-content: center;
  }
  .pr {
    flex: 1;
    min-height: 40px;
    border-radius: 12px;
    background: var(--inv);
    color: var(--oninv);
    font-weight: 600;
  }
  .dot {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 2px solid var(--bd);
  }
  .dot.on {
    outline: 3px solid var(--mk);
    outline-offset: 2px;
  }
  .bar {
    display: block;
    width: 22px;
    border-radius: 4px;
    background: currentColor;
  }
  button:disabled {
    opacity: 0.45;
  }
</style>
