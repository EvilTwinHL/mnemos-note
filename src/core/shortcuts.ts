// Довідка гарячих клавіш за темами (вікно «Гарячі клавіші»). Обробники самих клавіш: App.svelte,
// RichEditor.svelte, редактор Tiptap і модулі; додаючи нову клавішу, допишіть її й сюди.
import { tt } from './i18n'
import { isTauri } from './version'

export interface ShortcutGroup {
  title: string
  items: [keys: string, what: string][]
}

const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
/** На Mac замість Ctrl та Alt звичні позначки */
export const keyLabel = (keys: string) => (mac ? keys.replace(/Ctrl/g, '⌘').replace(/Alt/g, '⌥') : keys)

export function shortcutGroups(diary: boolean): ShortcutGroup[] {
  return [
    {
      title: tt('Загальні'),
      items: [
        ['Ctrl+K', tt('Пошук і всі команди')],
        ['Alt+N', tt('Нова нотатка')],
        ['Alt+Shift+N', tt('Швидка нотатка')],
        ...(isTauri ? ([['Ctrl+Alt+N', tt('Нова нотатка з будь-якого місця Windows')]] as [string, string][]) : []),
        ['Ctrl+,', tt('Модулі')],
        [tt('Ctrl+клік, Shift+клік'), tt('Вибрати кілька нотаток у списку')],
        ['Esc', tt('Закрити вікно чи меню, вийти з режиму без відволікань')],
      ],
    },
    {
      title: tt('Нотатка'),
      items: [
        ['Ctrl+S', tt('Зберегти й синхронізувати (нотатки зберігаються й самі)')],
        ['Ctrl+F', tt('Знайти в нотатці')],
        ['Ctrl+H', tt('Знайти й замінити')],
        ['Ctrl+Shift+L', tt('Посилання на іншу нотатку (або наберіть [[ )')],
        ['Ctrl+Shift+P', tt('Закріпити зверху списку')],
        ['Ctrl+Shift+V', tt('Чиста вставка без зайвих пробілів')],
      ],
    },
    {
      title: tt('Редагування тексту'),
      items: [
        ['Ctrl+Z', tt('Скасувати останню дію')],
        ['Ctrl+Shift+Z', tt('Повернути')],
        ['Ctrl+X, Ctrl+C, Ctrl+V', tt('Вирізати, копіювати, вставити')],
        ['Ctrl+A', tt('Виділити все')],
      ],
    },
    {
      title: tt('Форматування'),
      items: [
        ['Ctrl+B', tt('Жирний')],
        ['Ctrl+I', tt('Курсив')],
        ['Ctrl+Shift+X', tt('Закреслений')],
        ['Ctrl+E', tt('Код')],
        ['Ctrl+Alt+1 … 3', tt('Заголовок у тексті (рівні 1–3)')],
        ['Ctrl+Shift+8', tt('Маркований список')],
        ['Ctrl+Shift+7', tt('Нумерований список')],
        ['Ctrl+Shift+9', tt('Чекліст')],
        ['Ctrl+Shift+B', tt('Цитата')],
        ['Tab, Shift+Tab', tt('Вкласти пункт списку чи повернути назад')],
      ],
    },
    ...(diary
      ? [
          {
            title: tt('Щоденник і вікна'),
            items: [
              ['Alt+D', tt('Щоденник на сьогодні')],
              ['Ctrl+Enter', tt('Зберегти подію чи швидку нотатку')],
            ] as [string, string][],
          },
        ]
      : []),
  ]
}
