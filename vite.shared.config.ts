// Окрема збірка сторінки за посиланнями (shared.html). Запускається після основної й дописує свої файли в ту саму
// папку (shared-assets/). Власна версія: перший запис src/modules/joint/news.json.
import { readFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, type Plugin } from 'vite'

const news = JSON.parse(readFileSync(new URL('./src/modules/joint/news.json', import.meta.url), 'utf8')) as { version: string }[]
const version = news[0].version
const beta = process.env.BETA === '1'
const pub = process.env.PUBLIC === '1'

const versionFile: Plugin = {
  name: 'mynote-shared-version',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'shared-version.json', source: JSON.stringify({ version, news }) })
  },
}

/** Сторож: якщо сторінка за посиланням знову потягне за собою код блокнота, збірка зупиниться */
const NOTEBOOK = /\/src\/(core\/(store|sync|files|storage|modules|webupdate|updater|version|profiles|tiptap|e2e|crdt)(\.svelte)?\.ts|App\.svelte)$/
const separate: Plugin = {
  name: 'mynote-shared-separate',
  generateBundle() {
    const leaked = [...this.getModuleIds()].filter((id) => NOTEBOOK.test(id.replace(/\\/g, '/')))
    if (leaked.length) this.error(`Сторінка за посиланням не має залежати від коду блокнота: ${leaked.join(', ')}`)
  },
}

export default defineConfig({
  base: './',
  plugins: [svelte(), versionFile, separate],
  build: {
    outDir: beta ? 'dist-beta' : pub ? 'dist-public' : 'dist',
    emptyOutDir: false,
    copyPublicDir: false,
    assetsDir: 'shared-assets',
    rollupOptions: { input: { shared: 'shared.html' } },
  },
  define: { __SHARED_VERSION__: JSON.stringify(version) },
})
