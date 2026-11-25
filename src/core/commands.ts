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
    { id: 'new-note', title: tt('Нова нотатка'), icon: 'plus', kbd: 'Alt+N', run: () => openNote(createNote().id) },
    { id: 'quick-capture', title: tt('Швидка нотатка'), icon: 'plus', kbd: 'Alt+Shift+N', run: () => { app.captureOpen = true } },
    { id: 'tool-graph', title: tt('Граф зв\'язків між нотатками'), icon: 'graph', run: () => { app.tool = 'graph' } },
    { id: 'link-note', title: tt('Вставити посилання на нотатку [[…]]'), icon: 'linknote', kbd: 'Ctrl+Shift+L', run: () => { app.linkPicker = true } },
    { id: 'tags', title: tt('Теги: керування'), icon: 'tagicon', run: () => { app.tagsOpen = true } },
    { id: 'find-in-note', title: tt('Знайти й замінити в нотатці'), icon: 'search', kbd: 'Ctrl+F', run: () => openFind(false) },
    { id: 'focus-mode', title: tt('Режим без відволікань'), icon: 'focus', run: () => ((app.focus = true), notify(tt('Esc, щоб вийти з режиму без відволікань'))) },
    { id: 'typewriter', title: tt('Друкарська машинка: курсор посередині екрана'), icon: 'outline', run: toggleTypewriter },
    {
      id: 'new-collection',
      title: tt('Нова тека…'),
      icon: 'folder',
      run: () => {
        startNewCollection(null)
      },
    },
    {
      id: 'duplicate',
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
      title: tt('Зберегти нотатку як .{fmt}', { fmt }),
      icon: 'save',
      kbd: fmt === 'md' ? 'Ctrl+S' : undefined,
      run: () =>
        safely(async () => {
          if (!app.selectedId) throw new Error(tt('Спершу відкрийте нотатку.'))
          await exportNote(app.selectedId, fmt)
        }),
    })),
    { id: 'go-all', title: tt('Перейти: Усі нотатки'), icon: 'note', run: () => setView({ kind: 'all' }) },
    { id: 'go-fav', title: tt('Перейти: Улюблені'), icon: 'star', run: () => setView({ kind: 'fav' }) },
    { id: 'go-archive', title: tt('Перейти: Архів'), icon: 'archive', run: () => setView({ kind: 'archive' }) },
    { id: 'go-trash', title: tt('Перейти: Кошик'), icon: 'trash', run: () => setView({ kind: 'trash' }) },
    {
      id: 'theme',
      title: tt('Змінити тему (авто, світла, темна)'),
      icon: 'sliders',
      run: () => setTheme(app.theme === 'auto' ? 'light' : app.theme === 'light' ? 'dark' : 'auto'),
    },
    { id: 'export-all', title: tt('Експорт усіх нотаток (Word, ZIP)'), icon: 'save', run: () => safely(() => exportZip('docx')) },
    { id: 'backup', title: tt('Резервна копія (JSON)'), icon: 'archive', run: () => safely(exportJson) },
    { id: 'import', title: tt('Імпорт файлів…'), icon: 'restore', run: () => importDialog() },
    { id: 'import-folder', title: tt('Імпорт папки (Obsidian, Notion)…'), icon: 'folder', run: () => importDialog(true) },
    {
      id: 'about',
      title: tt('Про застосунок і журнал змін'),
      icon: 'info',
      run: () => {
        app.aboutOpen = true
      },
    },
    {
      id: 'modules',
      title: tt('Модулі'),
      icon: 'module',
      kbd: 'Ctrl+,',
      run: () => {
        app.modulesOpen = true
      },
    },
  ]
}
