// Маленьке свято: веселка розквітає, росте й тане, довкола розлітаються кольорові іскри. Над квадратиком, коли
// справу чи покупку позначено, і посеред екрана, коли щось додано. Чистий DOM, щоб працювало й за посиланням.

/** Веселки лише у власній збірці: у публічній (scripts: deploy-public, build-win --public) їх немає */
export const RAINBOW: boolean = import.meta.env.VITE_PUBLIC_BUILD !== '1'

const COLORS = ['#ff4d4d', '#ff9f1c', '#ffd60a', '#38c172', '#2ec4e6', '#4c6ef5', '#a855f7']
const NS = 'http://www.w3.org/2000/svg'
const W = 120
const H = 66
const TIME = 1100

const shape = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const el = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  return el
}

// Хто просив менше руху, анімації не бачить
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Над квадратиком, який щойно позначили */
export function bloom(from: Element) {
  if (!RAINBOW || calm()) return
  const box = from.getBoundingClientRect()
  const x = box.left + box.width / 2
  // Біля лівого краю веселка трохи відсувається, щоб не обрізатись
  const left = Math.min(Math.max(4, x - W / 2), window.innerWidth - W - 4)
  draw(left, box.top - H + 6, 1, x - left, TIME)
}

/** Велика посеред екрана: щось додано */
export function celebrate() {
  if (!RAINBOW || calm()) return
  const scale = Math.min(2.2, (window.innerWidth - 48) / (W * 1.4))
  draw((window.innerWidth - W * scale) / 2, (window.innerHeight - H * scale) / 2, scale, (W * scale) / 2, 1500)
}

function draw(left: number, top: number, scale: number, origin: number, time: number) {
  const svg = shape('svg', { width: W * scale, height: H * scale, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', class: 'rainbow' }) as SVGSVGElement
  Object.assign(svg.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, zIndex: '90', pointerEvents: 'none', overflow: 'visible', transformOrigin: `${origin}px ${H * scale}px` })
  const cx = W / 2
  COLORS.forEach((color, i) => {
    const r = 52 - i * 5
    const arc = shape('path', { d: `M ${cx - r} ${H - 4} A ${r} ${r} 0 0 1 ${cx + r} ${H - 4}`, fill: 'none', stroke: color, 'stroke-width': 4.6, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': 100 })
    svg.append(arc)
    // Дуги проростають одна за одною, зсередини назовні
    arc.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 420, delay: (COLORS.length - 1 - i) * 35, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' })
  })
  for (let i = 0; i < 12; i++) {
    const angle = Math.PI * (0.05 + (0.9 * i) / 11)
    const dot = shape('circle', { cx: cx - Math.cos(angle) * 30, cy: H - 4 - Math.sin(angle) * 30, r: i % 3 ? 2.2 : 3.2, fill: COLORS[i % COLORS.length] })
    svg.append(dot)
    dot.animate(
      [
        { transform: 'translate(0, 0)', opacity: 0 },
        { opacity: 1, offset: 0.25 },
        { transform: `translate(${-Math.cos(angle) * 42}px, ${-Math.sin(angle) * 42}px)`, opacity: 0 },
      ],
      { duration: 780, delay: 220, easing: 'ease-out', fill: 'both' },
    )
  }
  document.body.append(svg)
  const grow = svg.animate(
    [
      { transform: 'scale(0.25)', opacity: 0 },
      { transform: 'scale(1)', opacity: 1, offset: 0.35 },
      { transform: 'scale(1.18)', opacity: 1, offset: 0.7 },
      { transform: 'scale(1.38)', opacity: 0 },
    ],
    { duration: time, easing: 'ease-out', fill: 'forwards' },
  )
  const done = () => svg.remove()
  grow.onfinish = done
  // У прихованій вкладці анімація може не закінчитись: прибираємо й за часом
  setTimeout(done, time + 600)
}
