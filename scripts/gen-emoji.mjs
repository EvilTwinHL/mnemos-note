// Генерує src/assets/emoji.json зі стислим набором емодзі (українські назви для пошуку) з emojibase-data
import { readFileSync, writeFileSync } from 'node:fs'
const LANG = process.argv[2] === 'en' ? 'en' : 'uk'
const src = JSON.parse(readFileSync(`node_modules/emojibase-data/${LANG}/compact.json`, 'utf8'))
const msg = JSON.parse(readFileSync(`node_modules/emojibase-data/${LANG}/messages.json`, 'utf8'))
const groups = msg.groups.filter((g) => g.key !== 'component')
const out = groups.map((g) => ({ name: g.message, items: [] }))
const idx = new Map(groups.map((g, i) => [g.order, i]))
for (const e of src.sort((a, b) => a.order - b.order)) {
  const i = e.group === undefined ? undefined : idx.get(e.group)
  if (i === undefined) continue
  out[i].items.push([e.unicode ?? e.emoji, [e.label, ...(e.tags ?? [])].join(' ').toLowerCase()])
}
writeFileSync(LANG === 'en' ? 'src/assets/emoji-en.json' : 'src/assets/emoji.json', JSON.stringify(out))
console.log(out.map((g) => `${g.name}: ${g.items.length}`).join('\n'))

