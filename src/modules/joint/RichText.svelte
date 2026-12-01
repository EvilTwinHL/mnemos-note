<script lang="ts">
  // Текст із форматуванням, як у нотатці: той самий редактор, зберігається Markdown.
  import type { Editor } from '@tiptap/core'
  import { onMount, untrack } from 'svelte'
  import { jt } from './words'

  let { value, onchange, label }: { value: string; onchange: (v: string) => void; label: string } = $props()

  let host = $state<HTMLDivElement>()
  let editor = $state.raw<Editor | null>(null)
  /** Редактор ще вантажиться: поки що звичайне поле */
  let failed = $state(false)

  onMount(() => {
    let gone = false
    // Власний простий редактор (не той, що в нотатках), щоб сторінка за посиланням не залежала від блокнота
    void Promise.all([import('@tiptap/core'), import('@tiptap/starter-kit'), import('@tiptap/extension-list'), import('@tiptap/markdown')])
      .then(([{ Editor }, { default: StarterKit }, { TaskItem, TaskList }, { Markdown }]) => {
        if (gone) return
        editor = new Editor({
          element: host!,
          content: untrack(() => value),
          contentType: 'markdown',
          extensions: [StarterKit.configure({ underline: false, link: { openOnClick: false, autolink: true } }), TaskList, TaskItem.configure({ nested: true }), Markdown],
          editorProps: { attributes: { class: 'rich', 'aria-label': untrack(() => label) } },
          onUpdate: ({ editor: e }) => onchange(e.getMarkdown().trim()),
        })
      })
      .catch(() => (failed = true))
    return () => {
      gone = true
      editor?.destroy()
    }
  })

  type Tool = { word: 'bold' | 'italic' | 'heading' | 'bullets' | 'numbers' | 'checklist'; face: string; run: (e: Editor) => void }
  const TOOLS: Tool[] = [
    { word: 'bold', face: 'B', run: (e) => e.chain().focus().toggleBold().run() },
    { word: 'italic', face: 'I', run: (e) => e.chain().focus().toggleItalic().run() },
    { word: 'heading', face: 'H', run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
    { word: 'bullets', face: '•', run: (e) => e.chain().focus().toggleBulletList().run() },
    { word: 'numbers', face: '1.', run: (e) => e.chain().focus().toggleOrderedList().run() },
    { word: 'checklist', face: '☑', run: (e) => e.chain().focus().toggleTaskList().run() },
  ]
</script>

<div class="rt">
  <div class="bar" role="toolbar" aria-label={label}>
    {#each TOOLS as t (t.word)}
      <button type="button" class="btn sqr" title={jt(t.word)} aria-label={jt(t.word)} disabled={!editor} onclick={() => editor && t.run(editor)}>{t.face}</button>
    {/each}
  </div>
  {#if failed}
    <textarea rows="6" {value} oninput={(e) => onchange(e.currentTarget.value)} aria-label={label}></textarea>
  {:else}
    <div class="box" bind:this={host}></div>
  {/if}
</div>

<style>
  .rt {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .box {
    border: 1px solid var(--cbd);
    border-radius: 12px;
    background: var(--cfield);
    min-height: 140px;
    display: flex;
  }
  .box :global(.rich) {
    flex: 1;
    min-width: 0;
    padding: 8px 12px;
    outline: none;
    font-size: 16px;
  }
</style>
