// Зливає scripts/i18n/en-*.json (індекс → переклад) у src/i18n/en.json за каталогом ключів .catalog.json
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const cat = JSON.parse(readFileSync('scripts/i18n/.catalog.json', 'utf8'))
const out = {}
let n = 0
for (const f of readdirSync('scripts/i18n').filter((x) => /^en-\d+\.json$/.test(x)).sort()) {
  const part = JSON.parse(readFileSync('scripts/i18n/' + f, 'utf8'))
  for (const [i, en] of Object.entries(part)) {
    const key = cat[Number(i)]
    if (key === undefined) throw new Error('немає ключа з індексом ' + i + ' у ' + f)
    out[key] = en
    n++
  }
}
const extra = JSON.parse(readFileSync('scripts/i18n/en-extra.json', 'utf8'))
for (const [k, v] of Object.entries(extra)) out[k] = v
// ключі, які вже були перекладені раніше й змінили індекс, беремо з наявного файлу
let prev = {}
try { prev = JSON.parse(readFileSync('src/i18n/en.json', 'utf8')) } catch {}
for (const k of Object.keys(prev)) if (!(k in out)) out[k] = prev[k]
writeFileSync('src/i18n/en.json', JSON.stringify(out, null, 1) + '\n')
const missing = cat.filter((k) => !(k in out))
console.log('перекладено', n, 'з', cat.length, '; бракує', missing.length)
if (missing.length) writeFileSync('scripts/i18n/.missing.txt', missing.map((k, i) => k).join('\n---\n'))