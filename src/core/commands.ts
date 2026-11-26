// Вбудовані команди для командної палітри (Ctrl+K). Модулі додають свої через registry.
import { alertBox } from './ask.svelte'
import { openFind } from './editing.svelte'
import { exportJson, exportNote, exportZip } from './transfer'
import { importDialog, safely } from './menus'
import type { Command } from './modules.svelte'
import {
  app,
  startNewCollection,
  createNote,
  duplicateNote,
  notify,
  openNote,
  setTheme,
  toggleTypewriter,
  setView,
} from './store.svelte'

import { tt } from './i18n'
export function coreCommands(): Command[] {
  return [
    { id: 'new-note', section: 'create' as const, title: tt('Нова нотатка'), icon: 'plus', kbd: 'Alt+N', run: () => openNote(createNote().id) },
    { id: 'quick-capture', section: 'create' as const, title: tt('Швидка нотатка'), icon: 'plus', kbd: 'Alt+Shift+N', run: () => { app.captureOpen = true } },
    { id: 'tool-graph', section: 'go' as const, title: tt('Граф зв\'язків між нотатками'), icon: 'graph', run: () => { app.tool = 'graph' } },
    { id: 'link-note', section: 'note' as const, title: tt('Вставити посилання на нотатку [[…]]'), icon: 'linknote', kbd: 'Ctrl+Shift+L', run: () => { app.linkPicker = true } },
    { id: 'tags', section: 'go' as const, title: tt('Теги: керування'), icon: 'tagicon', run: () => { app.tagsOpen = true } },
    { id: 'find-in-note', section: 'note' as const, title: tt('Знайти й замінити в нотатці'), icon: 'search', kbd: 'Ctrl+F', run: () => openFind(false) },
    { id: 'focus-mode', section: 'app' as const, title: tt('Режим без відволікань'), icon: 'focus', run: () => ((app.focus = true), notify(tt('Esc, щоб вийти з режиму без відволікань'))) },
    { id: 'typewriter', section: 'app' as const, title: tt('Друкарська машинка: курсор посередині екрана'), icon: 'outline', run: toggleTypewriter },
    {
      id: 'new-collection', section: 'create' as const,
      title: tt('Нова тека…'),
      icon: 'folder',
      run: () => {
        startNewCollection(null)
      },
    },
    {
      id: 'duplicate', section: 'note' as const,
      title: tt('Дублювати поточну нотатку'),
      icon: 'copy2',
      run: () => {
        if (!app.selectedId) return void alertBox(tt('Спершу відкрийте нотатку.'))
        const copy = duplicateNote(app.selectedId)
        if (copy) openNote(copy.id)
      },
    },
    ...(['md', 'docx', 'txt'] as const).map((fmt) => ({
      id: `save-note-${fmt}`,
      section: 'files' as const,
      title: tt('Експортувати нотатку в .{fmt}', { fmt }),
      icon: 'save',
      run: () =>
        safely(async () => {
          if (!app.selectedId) throw new Error(tt('Спершу відкрийте нотатку.'))
          await exportNote(app.selectedId, fmt)
        }),
    })),
    { id: 'go-all', section: 'go' as const, title: tt('Перейти: Усі нотатки'), icon: 'note', run: () => setView({ kind: 'all' }) },
    { id: 'go-fav', section: 'go' as const, title: tt('Перейти: Улюблені'), icon: 'star', run: () => setView({ kind: 'fav' }) },
    { id: 'go-archive', section: 'go' as const, title: tt('Перейти: Архів'), icon: 'archive', run: () => setView({ kind: 'archive' }) },
    { id: 'go-trash', section: 'go' as const, title: tt('Перейти: Кошик'), icon: 'trash', run: () => setView({ kind: 'trash' }) },
    {
      id: 'theme', section: 'app' as const,
      title: tt('Змінити тему (авто, світла, темна)'),
      icon: 'sliders',
      run: () => setTheme(app.theme === 'auto' ? 'light' : app.theme === 'light' ? 'dark' : 'auto'),
    },
    { id: 'export-all', section: 'files' as const, title: tt('Експорт усіх нотаток (Word, ZIP)'), icon: 'save', run: () => safely(() => exportZip('docx')) },
    { id: 'backup', section: 'files' as const, title: tt('Резервна копія (JSON)'), icon: 'archive', run: () => safely(exportJson) },
    { id: 'import', section: 'files' as const, title: tt('Імпорт файлів…'), icon: 'restore', run: () => importDialog() },
    { id: 'import-folder', section: 'files' as const, title: tt('Імпорт папки (Obsidian, Notion)…'), icon: 'folder', run: () => importDialog(true) },
    ...(app.phone ? [] : [{ id: 'keys', section: 'app' as const, title: tt('Гарячі клавіші'), icon: 'list', run: () => void (app.keysOpen = true) }]),
    {
      id: 'about', section: 'app' as const,
      title: tt('Про застосунок і журнал змін'),
      icon: 'info',
      run: () => {
        app.aboutOpen = true
      },
    },
    {
      id: 'modules', section: 'app' as const,
      title: tt('Модулі'),
      icon: 'module',
      kbd: 'Ctrl+,',
      run: () => {
        app.modulesOpen = true
      },
    },
  ]
}
