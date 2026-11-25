// Публікація оновлення для Windows-застосунку.
// Бере зібраний інсталятор і підпис, кладе їх у public/updates/ і пише latest.json,
// який застосунки перевіряють при запуску. Після цього треба розгорнути веб (npm run deploy:web),
// бо файли оновлень віддає той самий сервер, що й веб-версія.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PUBLIC_UPDATES, PUBLIC_WEB } from './public-config.mjs'

const isPublic = process.argv.includes('--public')

const BASE = (process.env.MYNOTE_UPDATE_BASE ?? (isPublic ? PUBLIC_WEB : 'https://mynote.mvoron.workers.dev')).replace(/\/+$/, '')

const conf = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
const version = conf.version
// Файл збирається під назвою продукту (з пробілом), а публікується без пробілу, щоб посилання було простим
const builtName = `${conf.productName}_${version}_x64-setup.exe`
const name = builtName.replace(/\s+/g, '-')
const built = join('src-tauri', 'target', 'release', 'bundle', 'nsis', builtName)
const sig = `${built}.sig`

for (const f of [built, sig]) {
  if (!existsSync(f)) {
    console.error(`Не знайдено ${f}\nСпершу зберіть інсталятор: npm run build:win`)
    process.exit(1)
  }
}

const flavorFile = join('src-tauri', 'target', 'release', 'bundle', 'nsis', 'flavor.txt')
const flavor = existsSync(flavorFile) ? readFileSync(flavorFile, 'utf8') : ''
if (flavor !== (isPublic ? 'public' : 'own')) {
  console.error(`Зібраний інсталятор не той (${flavor || 'невідомо'}). Спершу: npm run build:win${isPublic ? ':public' : ''}`)
  process.exit(1)
}

// Нотатки до оновлення: найновіший запис журналу Windows
const log = readFileSync('docs/CHANGELOG-windows.md', 'utf8')
const first = log.split(/^## /m).filter(Boolean)[0] ?? ''
const notes = first
  .split('\n')
  .slice(1)
  .map((l) => l.replace(/^### /, '').replace(/^- /, '• ').trim())
  .filter(Boolean)
  .join('\n')

const dir = isPublic ? PUBLIC_UPDATES : join('public', 'updates')
mkdirSync(dir, { recursive: true })
// Інсталятор повний, тож тримаємо лише останній
for (const f of readdirSync(dir)) if (f.endsWith('.exe')) rmSync(join(dir, f))
copyFileSync(built, join(dir, name))
// Стала адреса для сайту й README: щоб посилання на завантаження не застарівало з новою версією
copyFileSync(built, join(dir, 'Mnemos-Note-setup.exe'))

const manifest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature: readFileSync(sig, 'utf8').trim(),
      url: `${BASE}/updates/${name}`,
    },
  },
}
writeFileSync(join(dir, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`Оновлення ${version} підготовлено в ${dir}/. Тепер: npm run ${isPublic ? 'deploy:public' : 'deploy:web'}`)
