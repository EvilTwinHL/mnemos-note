// Перевірка правил видимості для конектора ШІ. Запуск: npx tsx worker/test/ai-access-test.ts
import { cleanAiConfig, defaultAiConfig, folderOpen, noteOpen, type AiFolder } from '../../src/core/ai-access'

let failed = 0
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}

const folders = new Map<string, AiFolder>([
  ['work', { id: 'work', parentId: null }],
  ['secret', { id: 'secret', parentId: 'work' }],
  ['sub', { id: 'sub', parentId: 'secret' }],
  ['dia', { id: 'dia', parentId: null }],
])
const diary = new Set(['dia'])
const note = (collectionId: string, id = 'n', text = 'x', deletedAt: number | null = null) => ({ id, collectionId, text, deletedAt })
const cfg = defaultAiConfig()

check('за замовчуванням не видно нічого', !noteOpen(cfg, note('work'), folders, diary) && !noteOpen(cfg, note('inbox'), folders, diary))
check('за замовчуванням лише читати й створювати', cfg.rights.read && cfg.rights.create && !cfg.rights.edit && !cfg.rights.trash && !cfg.rights.organize && !cfg.rights.diary)
cfg.folders = { work: true, secret: false }
check('відкрита тека', noteOpen(cfg, note('work'), folders, diary))
check('закрита вкладена та все під нею', !folderOpen(cfg, 'secret', folders) && !folderOpen(cfg, 'sub', folders))
check('дозвіл нотатки переважає', noteOpen({ ...cfg, notes: { n: true } }, note('sub'), folders, diary))
check('заборона нотатки переважає', !noteOpen({ ...cfg, notes: { n: false } }, note('work'), folders, diary))
check('кошик і пароль закриті завжди', !noteOpen({ ...cfg, all: true, notes: { n: true } }, note('work', 'n', 'x', 5), folders, diary) && !noteOpen({ ...cfg, notes: { n: true } }, note('work', 'n', 'mnlock1:abc'), folders, diary))
check('щоденник лише з правом', !noteOpen({ ...cfg, all: true }, note('dia'), folders, diary) && noteOpen({ ...cfg, rights: { ...cfg.rights, diary: true } }, note('dia'), folders, diary))
const dirty = cleanAiConfig({ rights: { edit: 'yes', trash: true }, all: 1, folders: { a: 'true', b: true }, extra: 1 })
check('чужі значення не відкривають доступу', !dirty.rights.edit && dirty.rights.trash && !dirty.all && JSON.stringify(dirty.folders) === '{"b":true}')

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
