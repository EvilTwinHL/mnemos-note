// Сканування документа: вирівнювання аркуша за кутами та «чорно-білий» вигляд.
// Запуск: npx tsx worker/test/scan-test.ts
import { documentLook, isConvex, outputSize, perspective, warp, type Pixels, type Quad } from '../../src/core/scan'

let failed = 0
const check = (name: string, ok: boolean, extra: unknown = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`)
}

const q = (...n: number[]) => [0, 2, 4, 6].map((i) => ({ x: n[i], y: n[i + 1] })) as Quad
const skew = q(10, 20, 90, 5, 95, 80, 3, 70)

const map = perspective(100, 60, skew)
const corners = [map(0, 0), map(100, 0), map(100, 60), map(0, 60)]
check('кути аркуша переходять у кути знімка', corners.every((p, i) => Math.hypot(p.x - skew[i].x, p.y - skew[i].y) < 1e-6), corners)

check('розмір за довшими сторонами', JSON.stringify(outputSize(q(0, 0, 300, 0, 300, 400, 0, 400), 1600)) === '{"width":300,"height":400}')
check('великий знімок зменшується', outputSize(q(0, 0, 3000, 0, 3000, 4000, 0, 4000), 1600).height === 1600)

check('звичайний чотирикутник годиться', isConvex(skew))
check('перехрещені кути не годяться', !isConvex(q(0, 0, 10, 10, 10, 0, 0, 10)))
check('віддзеркалений обхід не годиться', !isConvex(q(10, 0, 0, 0, 0, 10, 10, 10)))
check('злиплі кути не годяться', !isConvex(q(0, 0, 0, 0, 10, 10, 0, 10)))

// Знімок 40×40: ліва половина червона, права синя
const src: Pixels = { width: 40, height: 40, data: new Uint8ClampedArray(40 * 40 * 4) }
for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) src.data.set(x < 20 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * 40 + x) * 4)
const cut = warp(src, q(20, 0, 40, 0, 40, 40, 20, 40), 10, 20)
check('вирізається саме обрана частина', cut.data[0] === 0 && cut.data[2] === 255 && cut.data.at(-2) === 255, [...cut.data.slice(0, 4)])

// Аркуш із тінню: папір темнішає зліва направо, на ньому темний штрих
const page: Pixels = { width: 200, height: 100, data: new Uint8ClampedArray(200 * 100 * 4) }
for (let y = 0; y < 100; y++) {
  for (let x = 0; x < 200; x++) {
    const paper = 230 - x * 0.6
    const v = y >= 48 && y < 52 ? paper * 0.35 : paper
    page.data.set([v, v, v, 255], (y * 200 + x) * 4)
  }
}
documentLook(page)
const at = (x: number, y: number) => page.data[(y * 200 + x) * 4]
check('папір білий і в тіні, і на світлі', at(5, 10) > 240 && at(195, 10) > 240, [at(5, 10), at(195, 10)])
check('штрих темний по всій ширині', at(5, 50) < 40 && at(195, 50) < 40, [at(5, 50), at(195, 50)])

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
