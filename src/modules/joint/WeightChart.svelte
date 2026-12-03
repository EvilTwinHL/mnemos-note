<script lang="ts">
  // Графік показника ваги: вимірювання, згладжений тренд, ціль і здоровий діапазон. Дотик показує точне значення.
  import { jt } from './words'

  let {
    points,
    trend,
    goal,
    band,
    height = 220,
    value,
    axis,
    date,
  }: {
    points: { day: string; v: number }[]
    trend?: number[]
    goal?: number
    band?: { from: number; to: number }
    height?: number
    value: (v: number) => string
    axis: (v: number) => string
    date: (day: string, year?: boolean) => string
  } = $props()

  let width = $state(320)
  let picked = $state<number | null>(null)
  const LEFT = 38

  const g = $derived.by(() => {
    if (points.length < 2 || width < 80) return null
    const values = [...points.map((p) => p.v), ...(trend ?? [])]
    // Ціль входить у масштаб; здоровий діапазон лише підфарбовує те, що видно
    if (goal !== undefined) values.push(goal)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const pad = Math.max(0.5, (max - min) * 0.08)
    const lo = min - pad
    const hi = max + pad
    const t = (d: string) => Date.parse(`${d}T00:00:00Z`)
    const x0 = t(points[0].day)
    const span = t(points[points.length - 1].day) - x0 || 1
    const x = (d: string) => LEFT + ((t(d) - x0) / span) * (width - LEFT - 8)
    const y = (v: number) => 8 + ((hi - v) / (hi - lo)) * (height - 30)
    const xy = points.map((p) => ({ x: x(p.day), y: y(p.v), day: p.day, v: p.v }))
    const top = band ? Math.min(hi, band.to) : 0
    const bottom = band ? Math.max(lo, band.from) : 0
    const mid = points[Math.floor((points.length - 1) / 2)]
    return {
      xy,
      raw: xy.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
      line: trend ? points.map((p, i) => `${x(p.day).toFixed(1)},${y(trend[i]).toFixed(1)}`).join(' ') : '',
      ticks: [0, 1, 2, 3].map((i) => lo + pad + ((max - min) * i) / 3).map((v) => ({ v, y: y(v) })),
      goal: goal !== undefined ? y(goal) : null,
      band: band && top > bottom ? { y: y(top), h: y(bottom) - y(top) } : null,
      mid: points.length > 2 && x(mid.day) > LEFT + 70 && x(mid.day) < width - 80 ? { x: x(mid.day), day: mid.day } : null,
    }
  })

  const shown = $derived(g && picked !== null ? g.xy[Math.min(picked, g.xy.length - 1)] : null)

  function pick(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (!g) return
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left
    let best = 0
    g.xy.forEach((p, i) => {
      if (Math.abs(p.x - at) < Math.abs(g.xy[best].x - at)) best = i
    })
    picked = best
  }
</script>

<div class="wc" bind:clientWidth={width}>
  {#if g}
    <p class="tip" aria-live="polite">{shown ? `${date(shown.day, true)}: ${value(shown.v)}` : ' '}</p>
    <svg {width} {height} role="img" aria-label={jt('weightTab')} onpointerdown={pick} onpointermove={pick} onpointerleave={() => (picked = null)}>
      {#if g.band}<rect class="band" x={LEFT} y={g.band.y} width={width - LEFT - 8} height={g.band.h} />{/if}
      {#each g.ticks as t, i (i)}
        <line class="grid" x1={LEFT} x2={width - 8} y1={t.y} y2={t.y} />
        <text x={LEFT - 6} y={t.y} text-anchor="end" dy="0.35em">{axis(t.v)}</text>
      {/each}
      {#if g.goal !== null}<line class="goal" x1={LEFT} x2={width - 8} y1={g.goal} y2={g.goal} />{/if}
      <polyline class="raw" class:alone={!g.line} points={g.raw} />
      {#if g.line}<polyline class="trend" points={g.line} />{/if}
      {#if g.xy.length < 120}{#each g.xy as p (p.day)}<circle cx={p.x} cy={p.y} r="2.6" />{/each}{/if}
      {#if shown}<line class="cross" x1={shown.x} x2={shown.x} y1="4" y2={height - 20} /><circle class="on" cx={shown.x} cy={shown.y} r="4.5" />{/if}
      <text x={LEFT} y={height - 6}>{date(points[0].day)}</text>
      {#if g.mid}<text x={g.mid.x} y={height - 6} text-anchor="middle">{date(g.mid.day)}</text>{/if}
      <text x={width - 8} y={height - 6} text-anchor="end">{date(points[points.length - 1].day)}</text>
    </svg>
    <div class="legend">
      <span><i class="k raw"></i>{jt('measured')}</span>
      {#if trend}<span><i class="k trend"></i>{jt('trendLine')}</span>{/if}
      {#if goal !== undefined}<span><i class="k goal"></i>{jt('goalLine')}</span>{/if}
      {#if g.band}<span><i class="k band"></i>{jt('healthyBand')}</span>{/if}
    </div>
  {/if}
</div>

<style>
  .wc {
    min-width: 0;
    width: 100%;
  }
  .tip {
    margin: 0;
    min-height: 18px;
    font-size: 12px;
    font-weight: 700;
    text-align: right;
  }
  svg {
    display: block;
    touch-action: pan-y;
  }
  .grid {
    stroke: var(--bd);
    stroke-width: 1;
  }
  .band {
    fill: rgba(76, 190, 120, 0.12);
  }
  line.goal {
    stroke: var(--ink2);
    stroke-width: 1.5;
    stroke-dasharray: 6 5;
  }
  polyline {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  polyline.raw {
    stroke: rgba(76, 141, 214, 0.35);
    stroke-width: 1.5;
  }
  polyline.raw.alone {
    stroke: #4c8dd6;
    stroke-width: 2;
  }
  .trend {
    stroke: #4c8dd6;
    stroke-width: 2.4;
  }
  circle {
    fill: #7fabe0;
  }
  circle.on {
    fill: #4c8dd6;
    stroke: var(--fl);
    stroke-width: 2;
  }
  .cross {
    stroke: var(--ink2);
    stroke-width: 1;
    opacity: 0.5;
  }
  text {
    font-size: 11px;
    fill: var(--ink2);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 12px;
    color: var(--ink2);
    padding-top: 4px;
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .k {
    width: 16px;
    height: 3px;
    border-radius: 2px;
  }
  .k.raw {
    background: rgba(76, 141, 214, 0.45);
  }
  .k.trend {
    background: #4c8dd6;
  }
  .k.goal {
    height: 0;
    border-top: 2px dashed var(--ink2);
  }
  .k.band {
    width: 12px;
    height: 12px;
    background: rgba(76, 190, 120, 0.35);
  }
</style>
