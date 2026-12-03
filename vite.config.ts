import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, type Plugin } from 'vite'

// Версія веб-частини береться з package.json і вшивається в збірку (показується в «Про застосунок»)
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

const buildDate = new Date().toISOString()

// Тестова збірка (BETA=1): окрема папка dist-beta, позначка «β» у назві й версії. Основна збірка не змінюється.
const beta = process.env.BETA === '1'
const pub = process.env.PUBLIC === '1'
const version = beta ? `${pkg.version}-beta` : pkg.version
const betaBrand: Plugin = {
  name: 'mynote-beta-brand',
  apply: 'build',
  closeBundle() {
    if (!beta) return
    const dir = new URL('./dist-beta/', import.meta.url)
    const man = new URL('manifest.webmanifest', dir)
    writeFileSync(man, readFileSync(man, 'utf8').replace('"name": "Mnemos Note"', '"name": "Mnemos Note β"').replace('"short_name": "Mnemos Note"', '"short_name": "Mnemos Note β"'))
    const idx = new URL('index.html', dir)
    writeFileSync(idx, readFileSync(idx, 'utf8').replace('<title>Mnemos Note</title>', '<title>Mnemos Note β</title>').replace('content="Mnemos Note"', 'content="Mnemos Note β"'))
  },
}

// Окремий маленький файл version.json лежить поруч зі сторінкою: відкрита вкладка питає його,
// чи не вийшла новіша збірка, і пропонує оновитися без ручного скидання кешу
const versionFile: Plugin = {
  name: 'mynote-version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, build: buildDate, news: JSON.parse(readFileSync(new URL('./src/modules/joint/news.json', import.meta.url), 'utf8')) }) })
  },
}

// Журнали змін лежать поруч зі сторінкою: Windows-застосунок читає звідси свіжі, не чекаючи нового інсталятора
const changelogFiles: Plugin = {
  name: 'mynote-changelogs',
  generateBundle() {
    for (const part of ['web', 'windows', 'server']) {
      for (const suffix of ['', '.en']) {
        const name = `CHANGELOG-${part}${suffix}.md`
        this.emitFile({ type: 'asset', fileName: `changelog/${name}`, source: readFileSync(new URL(`./docs/${name}`, import.meta.url), 'utf8') })
      }
    }
  },
}

// Рушій розпізнавання знімка ваг лежить поруч зі сторінкою (public/ocr), щоб не тягнути його зі сторонніх адрес
const ocrFiles: Plugin = {
  name: 'mynote-ocr-files',
  buildStart() {
    const dir = new URL('./public/ocr/', import.meta.url)
    mkdirSync(dir, { recursive: true })
    const files = ['tesseract.js/dist/worker.min.js', ...['', '-simd', '-relaxedsimd'].map((v) => `tesseract.js-core/tesseract-core${v}-lstm.wasm.js`)]
    for (const f of files) copyFileSync(new URL(`./node_modules/${f}`, import.meta.url), new URL(f.slice(f.lastIndexOf('/') + 1), dir))
  },
}

// https://vite.dev/config/
export default defineConfig({
  // Відносні шляхи: збірка працює і на сервері, і в оболонці Tauri
  base: './',
  plugins: [svelte(), ocrFiles, versionFile, changelogFiles, betaBrand],
  // Сторінку за посиланнями (shared.html) збирає окремо vite.shared.config.ts
  build: { outDir: beta ? 'dist-beta' : pub ? 'dist-public' : 'dist' },
  define: {
    __WEB_VERSION__: JSON.stringify(version),
    // Лише для режиму розробки: у ньому одна конфігурація віддає і сторінку за посиланнями
    __SHARED_VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL('./src/modules/joint/news.json', import.meta.url), 'utf8'))[0].version),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
})
