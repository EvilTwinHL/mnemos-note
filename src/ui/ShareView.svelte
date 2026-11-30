<script lang="ts">
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import { longDate } from '../core/format'
  import { renderMarkdown } from '../core/markdown'
  import { fetchShare, type SharedNote } from '../core/sync.svelte'
  import ShareTasks from './ShareTasks.svelte'

  // Сторінка за посиланням #share=КОД: без входу, лише одна нотатка (читання або список завдань). Вся розмітка екранується.
  let { token, url }: { token: string; url: string } = $props()

  let title = $state('')
  let html = $state('')
  let when = $state(0)
  let error = $state('')
  let loading = $state(true)
  let tasks = $state.raw<SharedNote | null>(null)

  onMount(async () => {
    try {
      const n = await fetchShare(token, url)
      if (n.edit) {
        tasks = n
        return
      }
      title = n.title
      when = n.created
      // Картинки приходять разом із нотаткою: підставляємо їх прямо в текст
      let text = n.text
      for (const [id, img] of Object.entries(n.images)) text = text.split(`(mn:${id})`).join(`(data:${img.mime};base64,${img.data})`)
      html = renderMarkdown(text)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      loading = false
    }
  })
</script>

<main class="sv">
  <article>
    {#if tasks}
      <ShareTasks {token} {url} first={tasks} />
    {:else if loading}
      <p class="st">{tt('Завантаження…')}</p>
    {:else if error}
      <h1>{tt('Нотатку не відкрито')}</h1>
      <p class="st">{error}</p>
    {:else}
      <h1>{title || tt('Без назви')}</h1>
      <p class="meta">{tt('Нотатка з Mnemos Note{n} · лише читання', { n: when ? ` · ${longDate(when)}` : '' })}</p>
      <div class="md">{@html html}</div>
    {/if}
  </article>
</main>

<style>
  .sv {
    position: fixed;
    inset: 0;
    overflow-y: auto;
    background: var(--bg);
    padding: 32px 20px 64px;
  }
  article {
    max-width: 700px;
    margin: 0 auto;
  }
  h1 {
    font-size: 32px;
    line-height: 40px;
    font-weight: 700;
    letter-spacing: -0.015em;
    margin-bottom: 6px;
  }
  .meta,
  .st {
    color: var(--ink2);
    font-size: 13px;
    margin-bottom: 20px;
  }
  .md :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: 10px;
  }
  .md :global(table) {
    border-collapse: collapse;
    width: 100%;
    margin: 8px 0 14px;
    font-size: 15px;
  }
  .md :global(th),
  .md :global(td) {
    border: 1px solid var(--bd);
    padding: 6px 10px;
    text-align: left;
  }
  .md :global(th) {
    background: var(--fl2);
  }
</style>
