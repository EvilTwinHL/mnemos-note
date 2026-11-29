// Сканування документа: вирівнювання аркуша за чотирма кутами та «чорно-білий» вигляд.
// Чиста математика над пікселями, без бібліотек і стану, щоб перевіряти тестом.

export interface Point {
  x: number
  y: number
}
/** Кути аркуша: верхній лівий, верхній правий, нижній правий, нижній лівий */
export type Quad = [Point, Point, Point, Point]
export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Розмір вирівняного аркуша: за довшими сторонами, не більший за maxSide */
export function outputSize([tl, tr, br, bl]: Quad, maxSide: number): { width: number; height: number } {
  const w = Math.max(dist(tl, tr), dist(bl, br))
  const h = Math.max(dist(tl, bl), dist(tr, br))
  const k = Math.min(1, maxSide / Math.max(w, h, 1))
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

/** Чи кути йдуть по колу без перехрещень: інакше вирівняти аркуш неможливо */
export function isConvex(q: Quad): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i]
    const b = q[(i + 1) % 4]
    const c = q[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1) return false
    if (sign && Math.sign(cross) !== sign) return false
    sign = Math.sign(cross)
  }
  // Обхід за годинниковою стрілкою (вісь y донизу), щоб аркуш не вийшов віддзеркаленим
  return sign > 0
}

/** Перетворення перспективи: точку (x, y) готового аркуша переводить у точку знімка */
export function perspective(width: number, height: number, quad: Quad): (x: number, y: number) => Point {
  const from = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ]
  // Вісім рівнянь на вісім невідомих (метод Гауса)
  const m: number[][] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i]
    const { x: u, y: v } = quad[i]
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    m.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let r = col + 1; r < 8; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    ;[m[col], m[pivot]] = [m[pivot], m[col]]
    for (let r = 0; r < 8; r++) {
      if (r === col) continue
      const f = m[r][col] / m[col][col]
      for (let c = col; c < 9; c++) m[r][c] -= f * m[col][c]
    }
  }
  const [a, b, c, d, e, f, g, h] = m.map((row, i) => row[8] / row[i])
  return (x, y) => {
    const z = g * x + h * y + 1
    return { x: (a * x + b * y + c) / z, y: (d * x + e * y + f) / z }
  }
}

/** Вирізає чотирикутник зі знімка й розгортає його в прямокутник (білінійна вибірка) */
export function warp(src: Pixels, quad: Quad, width: number, height: number): Pixels {
  const map = perspective(width, height, quad)
  const out = new Uint8ClampedArray(width * height * 4)
  const { data, width: sw, height: sh } = src
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = map(x + 0.5, y + 0.5)
      const u = Math.min(sw - 1, Math.max(0, p.x - 0.5))
      const v = Math.min(sh - 1, Math.max(0, p.y - 0.5))
      const x0 = u | 0
      const y0 = v | 0
      const x1 = Math.min(sw - 1, x0 + 1)
      const y1 = Math.min(sh - 1, y0 + 1)
      const fx = u - x0
      const fy = v - y0
      const at = (y * width + x) * 4
      for (let k = 0; k < 3; k++) {
        const top = data[(y0 * sw + x0) * 4 + k] * (1 - fx) + data[(y0 * sw + x1) * 4 + k] * fx
        const bottom = data[(y1 * sw + x0) * 4 + k] * (1 - fx) + data[(y1 * sw + x1) * 4 + k] * fx
        out[at + k] = top * (1 - fy) + bottom * fy
      }
      out[at + 3] = 255
    }
  }
  return { data: out, width, height }
}

/**
 * «Чорно-білий» вигляд: кожен піксель порівнюється із середнім навколо нього, тож тінь від руки чи лампи
 * зникає, а папір стає білим. Змінює переданий буфер
 */
export function documentLook({ data, width, height }: Pixels): void {
  const gray = new Uint8Array(width * height)
  for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8
  // Суми для швидкого середнього в будь-якому прямокутнику
  const w1 = width + 1
  const sum = new Float64Array(w1 * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x]
      sum[(y + 1) * w1 + x + 1] = sum[y * w1 + x + 1] + row
    }
  }
  const r = Math.max(8, Math.round(Math.max(width, height) / 32))
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(height, y + r + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(width, x + r + 1)
      const mean = (sum[y1 * w1 + x1] - sum[y0 * w1 + x1] - sum[y1 * w1 + x0] + sum[y0 * w1 + x0]) / ((x1 - x0) * (y1 - y0))
      const i = y * width + x
      // Темні великі плями (там середнє теж темне) не робимо білими
      const ratio = gray[i] / Math.max(mean, 60)
      const v = (ratio - 0.65) * (255 / 0.3)
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v
    }
  }
}
