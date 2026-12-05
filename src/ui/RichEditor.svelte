<script lang="ts">
  import { docScrolls } from '../core/docscroll'
  import { confirmBox } from '../core/ask.svelte'
  import { tt } from '../core/i18n'
  import type { Editor } from '@tiptap/core'
  import { onMount, tick } from 'svelte'
  import { acceptWiki, bold, cleanMarkdown, closeWiki, ed, inlineCode, italic, openFind, refreshOutline, refreshSelection, strike, updateWiki } from '../core/editing.svelte'
  import { attachFiles } from '../core/files'
  import { markersFor } from '../core/markerdata'
  import { registry } from '../core/modules.svelte'
  import { saveBody } from '../core/lock.svelte'
  import { selectionMenuItems } from '../core/menus'
  import { app, createNote, findNoteByTitle, openMenu, openNote, updateNote } from '../core/store.svelte'
  import FindBar from './FindBar.svelte'
  import WikiSuggest from './WikiSuggest.svelte'

  // Редактор «як у Word»: форматування видно одразу, у нотатці зберігається Markdown
  let { id, text, editable }: { id: string; text: string; editable: boolean } = $props()

  let host = $state<HTMLDivElement>()
  // svelte-ignore state_referenced_locally
  let lastMd = text
  /** Те саме, але в тому вигляді, в якому його віддає редактор */
  let norm = ''
  const empty = $derived(!text.trim())

  /** Тримає курсор у видимій частині: не нижче за відступ від нижнього краю прокрутки */
  // Прокрутка до курсора лише після друку чи руху клавішами (і коли клавіатура телефона змінила видиму область):
  // клік по чекбоксу чи фокус на редакторі не мають смикати сторінку
  let typedAt = 0
  function revealCaret(force = false) {
    const editor = ed.editor
    const box = host?.closest<HTMLElement>('.eb')
    if (!editor || !box || !editor.isFocused) return
    if (force !== true && Date.now() - typedAt > 1500) return
    tick().then(() =>
      setTimeout(() => {
        try {
          const c = editor.view.coordsAtPos(editor.state.selection.head)
          // Коли прокручується вся сторінка, межі задає видима область над клавіатурою
          const flow = docScrolls()
          const vv = window.visualViewport
          const r = flow ? new DOMRect(0, vv?.offsetTop ?? 0, window.innerWidth, vv?.height ?? window.innerHeight) : box.getBoundingClientRect()
          const scroll = (by: number) => (flow ? window.scrollBy(0, by) : void (box.scrollTop += by))
          if (app.typewriter) {
            // «Друкарська машинка»: рядок із курсором завжди приблизно посередині екрана
            const mid = r.top + r.height * 0.45
            const delta = c.top - mid
            if (Math.abs(delta) > 4) scroll(delta)
            return
          }
          let bottomLimit = r.bottom - Math.min(140, r.height * 0.25)
          // Телефон: панель редагування лежить поверх тексту, тож рядок із курсором має бути вище за неї
          const bar = document.querySelector('.scr.edit > .bs > .pill')
          if (bar) bottomLimit = Math.min(bottomLimit, bar.getBoundingClientRect().top - 36)
          const topLimit = r.top + (flow ? 100 : 40)
          if (c.bottom > bottomLimit) scroll(c.bottom - bottomLimit)
          else if (c.top < topLimit) scroll(c.top - topLimit)
        } catch {
          /* позиція ще не готова */
        }
      }, 0),
    )
  }

  /** Посилання [[Назва]] у тексті: клік відкриває нотатку (або пропонує створити) */
  function wikilinkAt(pos: number): string | null {
    const editor = ed.editor
    if (!editor) return null
    const at = editor.state.doc.resolve(pos)
    const block = at.parent.textContent
    const offset = at.parentOffset
    for (const m of block.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const start = m.index ?? 0
      if (offset >= start && offset <= start + m[0].length) return m[1].trim()
    }
    return null
  }

  function openWiki(title: string) {
    const target = findNoteByTitle(title)
    if (target) return openNote(target.id)
    const here = app.notes.find((n) => n.id === id)
    void confirmBox(tt('Нотатки «{title}» ще немає. Створити?', { title }), { ok: tt('Створити') }).then((ok) => ok && openNote(createNote({ title, collectionId: here?.collectionId }).id))
  }

  function mountEditor(createEditor: typeof import('../core/tiptap').createEditor): Editor {
    return createEditor({
      element: host!,
      content: text,
      editable,
      editorProps: {
        attributes: { class: 'pm', 'aria-label': tt('Текст нотатки'), spellcheck: 'true' },
        // Власна прокрутка редактора до курсора узгоджена з нашою (курсор не ближче 140 px до низу),
        // тож вони не змагаються між собою
        scrollThreshold: { top: 40, bottom: 140, left: 0, right: 0 },
        scrollMargin: { top: 40, bottom: 140, left: 0, right: 0 },
        handleKeyDown: (_view, e) => {
          typedAt = Date.now()
          if (ed.wiki.open) {
            // Підказки [[ : стрілки вибирають, Enter чи Tab вставляють, Esc закриває
            const n = ed.wiki.items.length
            if (e.key === 'ArrowDown') ed.wiki.index = (ed.wiki.index + 1) % n
            else if (e.key === 'ArrowUp') ed.wiki.index = (ed.wiki.index - 1 + n) % n
            else if (e.key === 'Enter' || e.key === 'Tab') acceptWiki()
            else if (e.key === 'Escape') closeWiki()
            else return false
            e.preventDefault()
            return true
          }
          if (!(e.ctrlKey || e.metaKey)) return false
          const k = e.key.toLowerCase()
          if (k === 'f' || k === 'h') {
            e.preventDefault()
            openFind(k === 'h')
          } else if (k === 'e') inlineCode()
          else if (k === 'x' && e.shiftKey) strike()
          else if (k === 'b' && !e.shiftKey) bold() // із Shift це цитата редактора
          else if (k === 'i') italic()
          else return false
          return true
        },
        handlePaste: (_view, e) => {
          const files = Array.from(e.clipboardData?.files ?? [])
          if (!files.length) return false
          e.preventDefault()
          void attachFiles(files)
          return true
        },
        handleDrop: (_view, e) => {
          const files = Array.from(e.dataTransfer?.files ?? [])
          if (!files.length) return false
          e.preventDefault()
          void attachFiles(files)
          return true
        },
        handleClick: (view, pos, e) => {
          // Клік по запису, з якого зроблено подію: показуємо подію
          const hl = (e.target as HTMLElement).closest<HTMLElement>('.ev-hl')
          if (hl?.dataset.mk && view.state.selection.empty) {
            const [hid, mid] = hl.dataset.mk.split('|')
            const h = registry.highlighters.find((x) => x.id === hid)
            if (h?.open && mid) {
              h.open(mid)
              return true
            }
          }
          const a = (e.target as HTMLElement).closest('a')
          if (a && (e.ctrlKey || e.metaKey || !view.editable)) {
            window.open(a.href, '_blank', 'noopener,noreferrer')
            return true
          }
          const wiki = wikilinkAt(pos)
          if (wiki && (e.ctrlKey || e.metaKey || !view.editable)) {
            openWiki(wiki)
            return true
          }
          return false
        },
        handleDOMEvents: {
          beforeinput: () => {
            typedAt = Date.now()
            return false
          },
          contextmenu: (_view, e) => {
            if (app.phone) return false
            e.preventDefault()
            openMenu({ x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY, items: selectionMenuItems(app.notes.find((n) => n.id === id)) })
            return true
          },
        },
      },
      onUpdate: ({ editor: ed2 }) => {
        const md = cleanMarkdown(ed2.getMarkdown())
        // Редактор може виправити розмітку одразу після відкриття: це не зміна, нотатку не чіпаємо
        if (md === norm || md === lastMd) return
        lastMd = md
        norm = md
        saveBody(id, md)
        refreshOutline()
        updateWiki()
        revealCaret()
      },
      onSelectionUpdate: () => {
        refreshSelection()
        updateWiki()
        revealCaret()
      },
      onBlur: () => queueMicrotask(closeWiki),
      onFocus: () => {},
    }, id)
  }

  onMount(() => {
    let editor: Editor | undefined
    let stopMarks: (() => void) | undefined
    let gone = false
    // Редактор вантажиться окремим файлом, щоб не уповільнювати запуск і список нотаток
    import('../core/tiptap').then(({ createEditor }) => {
      if (gone) return
      editor = mountEditor(createEditor)
      norm = cleanMarkdown(editor.getMarkdown())
      ed.editor = editor
      refreshOutline()
      // Підсвічені модулями фрагменти оновлюємо, коли змінюються їхні дані
      stopMarks = $effect.root(() => {
        $effect(() => {
          void JSON.stringify(markersFor(id))
          editor?.view.dispatch(editor.state.tr.setMeta('markers$', 1))
        })
      })
    })
    // Ctrl+F / Ctrl+H у нотатці відкривають пошук і заміну замість пошуку браузера
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const k = e.key.toLowerCase()
      if ((k === 'f' || k === 'h') && !e.shiftKey && ed.editor) {
        e.preventDefault()
        openFind(k === 'h')
      }
    }
    window.addEventListener('keydown', onKey)
    // На телефоні клавіатура зменшує видиму область: після цього курсор теж треба показати
    const vv = window.visualViewport
    // Клавіатура виїжджає не миттєво: перевіряємо одразу і ще раз, коли вона вже стала на місце
    let late: ReturnType<typeof setTimeout> | undefined
    const onVv = () => {
      revealCaret(true)
      clearTimeout(late)
      late = setTimeout(() => revealCaret(true), 420)
    }
    vv?.addEventListener('resize', onVv)
    return () => {
      gone = true
      stopMarks?.()
      window.removeEventListener('keydown', onKey)
      ed.findOpen = false
      ed.headings = []
      ed.selWords = 0
      vv?.removeEventListener('resize', onVv)
      clearTimeout(late)
      if (editor) {
        if (ed.editor === editor) ed.editor = undefined
        const dead = editor
        // Знищення поза реактивним контекстом: blur під час destroy міняє стан, що в очищенні ефекту заборонено
        queueMicrotask(() => {
          try {
            dead.destroy()
          } catch {
            /* редактор уже знищено */
          }
        })
      }
    }
  })

  // Нотатку змінили ззовні (синхронізація): оновлюємо вміст, не чіпаючи власні зміни
  $effect(() => {
    const t = text
    const editor = ed.editor
    if (!editor || t === lastMd) return
    lastMd = t
    // Той самий текст, лише записаний інакше (інший пристрій чи версія): редактор не чіпаємо,
    // щоб не збивати курсор і прокрутку під час друку
    if (cleanMarkdown(editor.getMarkdown()) === cleanMarkdown(t)) {
      norm = cleanMarkdown(editor.getMarkdown())
      return
    }
    const box = host?.closest<HTMLElement>('.eb')
    const scroll = box?.scrollTop ?? 0
    const { from, to } = editor.state.selection
    editor.commands.setContent(t, { contentType: 'markdown', emitUpdate: false })
    // Змінений вміст не має скидати прокрутку й курсор: вертаємо їх на місце
    const max = editor.state.doc.content.size
    editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) })
    if (box) box.scrollTop = scroll
    norm = cleanMarkdown(editor.getMarkdown())
    refreshOutline()
  })

  $effect(() => {
    const e = editable
    ed.editor?.setEditable(e)
  })
</script>

<div class="rte">
  {#if ed.findOpen}<FindBar />{/if}
  <div bind:this={host} class="host"></div>
  {#if empty && editable}<div class="ph" aria-hidden="true">{tt('Почніть писати або вставте текст…')}</div>{/if}
  {#if ed.wiki.open}<WikiSuggest />{/if}
</div>

<style>
  .rte {
    position: relative;
    min-height: 240px;
    font-family: var(--ui);
    font-size: 16px;
    line-height: 26px;
  }
  :global(.desk) .rte {
    font-size: 15px;
    line-height: 25px;
  }
  /* Шрифт із засічками за вибором у налаштуваннях */
  :global(:root[data-notefont='serif']) .rte {
    font-family: var(--serif);
    font-size: 17px;
    line-height: 27px;
  }
  :global(:root[data-notefont='serif'].desk) .rte,
  :global(:root[data-notefont='serif'] .desk) .rte {
    font-size: 16px;
    line-height: 27px;
  }
  .host {
    min-height: 240px;
  }
  .ph {
    position: absolute;
    top: 0;
    left: 0;
    color: var(--ink2);
    opacity: 0.7;
    pointer-events: none;
  }
  .rte :global(.pm) {
    outline: none;
    min-height: 240px;
    overflow-wrap: anywhere;
  }
  .rte :global(.pm > *:first-child) {
    margin-top: 0;
  }
  .rte :global(.pm p) {
    margin: 0 0 0.55em;
  }
  .rte :global(.pm h1),
  .rte :global(.pm h2),
  .rte :global(.pm h3) {
    font-family: var(--ui);
    font-weight: 700;
    line-height: 1.25;
    margin: 1em 0 0.4em;
  }
  .rte :global(.pm h1) {
    font-size: 1.55em;
  }
  .rte :global(.pm h2) {
    font-size: 1.3em;
  }
  .rte :global(.pm h3) {
    font-size: 1.12em;
  }
  .rte :global(.pm ul),
  .rte :global(.pm ol) {
    margin: 0 0 0.55em;
    padding-left: 1.5em;
  }
  .rte :global(.pm li > p) {
    margin: 0;
  }
  .rte :global(.pm ul[data-type='taskList']) {
    list-style: none;
    padding-left: 0.2em;
  }
  .rte :global(.pm ul[data-type='taskList'] li) {
    display: flex;
    align-items: flex-start;
    gap: 0.55em;
  }
  .rte :global(.pm ul[data-type='taskList'] li > label) {
    flex: none;
    margin-top: 0.3em;
    user-select: none;
  }
  .rte :global(.pm ul[data-type='taskList'] li > div) {
    flex: 1;
    min-width: 0;
  }
  .rte :global(.pm ul[data-type='taskList'] input[type='checkbox']) {
    width: 1.05em;
    height: 1.05em;
    accent-color: var(--ink);
    cursor: pointer;
  }
  .rte :global(.pm ul[data-type='taskList'] li[data-checked='true'] > div) {
    color: var(--ink2);
    text-decoration: line-through;
  }
  .rte :global(.pm blockquote) {
    margin: 0 0 0.55em;
    padding-left: 14px;
    border-left: 3px solid var(--bd);
    color: var(--ink2);
  }
  .rte :global(.pm code) {
    font-family: ui-monospace, Consolas, monospace;
    font-size: 0.88em;
    background: var(--fl2);
    padding: 1px 5px;
    border-radius: 6px;
  }
  .rte :global(.pm pre) {
    background: var(--fl2);
    border-radius: 12px;
    padding: 10px 14px;
    overflow-x: auto;
    margin: 0 0 0.55em;
  }
  .rte :global(.pm pre code) {
    background: none;
    padding: 0;
  }
  .rte :global(.pm a) {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }
  .rte :global(.pm hr) {
    border: 0;
    border-top: 1px solid var(--bd);
    margin: 1em 0;
  }
  .rte :global(.pm table) {
    border-collapse: collapse;
    width: 100%;
    margin: 0.4em 0 0.8em;
    table-layout: fixed;
    font-size: 0.92em;
    line-height: 1.45;
  }
  .rte :global(.pm th),
  .rte :global(.pm td) {
    border: 1px solid var(--bd);
    padding: 6px 10px;
    vertical-align: top;
    min-width: 3em;
    overflow-wrap: anywhere;
  }
  .rte :global(.pm th) {
    background: var(--fl2);
    font-family: var(--ui);
    font-weight: 600;
    text-align: left;
  }
  .rte :global(.pm td > p),
  .rte :global(.pm th > p) {
    margin: 0;
  }
  .rte :global(.pm .selectedCell) {
    background: var(--hv);
  }
  .rte :global(.pm .fm) {
    background: rgba(255, 213, 79, 0.45);
    border-radius: 3px;
  }
  .rte :global(.pm .fm-cur) {
    background: rgba(255, 160, 0, 0.75);
    outline: 1px solid rgba(255, 140, 0, 0.9);
  }
  .rte :global(.pm .mn-img) {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 0.5em 0;
    border-radius: 10px;
    background: var(--fl2);
    min-height: 40px;
    cursor: pointer;
    /* Без вибраного розміру великий знімок не займає пів екрана */
    max-height: min(55vh, 520px);
    width: auto;
    object-fit: contain;
    object-position: left top;
  }
  .rte :global(.pm .mn-img.sized) {
    max-height: none;
    object-fit: initial;
  }
  .rte :global(.pm .mn-img.ProseMirror-selectednode) {
    outline: 3px solid var(--mk);
  }
  .rte :global(.pm .mn-img-missing) {
    min-width: 120px;
    min-height: 60px;
  }
  .rte :global(.pm .mn-audio) {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin: 0.5em 0;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--fl2);
    font-size: 14px;
    user-select: none;
  }
  .rte :global(.pm .mn-audio audio) {
    flex: 1;
    min-width: 200px;
    height: 36px;
  }
  .rte :global(.pm .mn-audio.ProseMirror-selectednode) {
    outline: 3px solid var(--mk);
  }
  .rte :global(.pm .mn-attach) {
    margin: 0.5em 0;
    user-select: none;
  }
  .rte :global(.pm .mn-attach button) {
    display: inline-flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 10px;
    max-width: 100%;
    padding: 10px 14px;
    border-radius: 12px;
    border: 1px solid var(--cbd);
    background: var(--fl2);
    font-size: 14px;
    text-align: left;
    overflow-wrap: anywhere;
  }
  .rte :global(.pm .mn-attach small) {
    opacity: 0.65;
  }
  .rte :global(.pm .mn-attach.ProseMirror-selectednode) {
    outline: 3px solid var(--mk);
    border-radius: 12px;
  }
  .rte :global(.pm s) {
    text-decoration: line-through;
  }
</style>
