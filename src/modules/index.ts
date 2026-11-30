// Список вбудованих модулів. Щоб додати новий, створіть файл у цій папці й зареєструйте його тут.
import { registerModule } from '../core/modules.svelte'
import ai from './ai'
import board from './board'
import diary from './diary'
import joint from './joint'
import pasteClean from './paste-clean'
import sync from './sync'
import templates from './templates'
import wordCount from './word-count'

export function registerBuiltinModules() {
  registerModule(pasteClean)
  registerModule(wordCount)
  registerModule(sync)
  registerModule(diary)
  registerModule(board)
  registerModule(joint)
  registerModule(templates)
  registerModule(ai)
}
