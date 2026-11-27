<script lang="ts">
  import { onMount } from 'svelte'
  import { tt } from '../core/i18n'
  import { notify } from '../core/store.svelte'
  import { serverRequest } from '../core/sync.svelte'

  // Ліміти на кожен профіль сервера. Старий сервер цього не вміє: тоді блок не показується
  type Limits = Record<'notes' | 'images' | 'files' | 'audio' | 'count', number>
  const FIELDS: { key: keyof Limits; name: string }[] = [
    { key: 'notes', name: tt('Нотатки й теки, МБ') },
    { key: 'images', name: tt('Картинки, МБ') },
    { key: 'files', name: tt('Прикріплені файли, МБ') },
    { key: 'audio', name: tt('Аудіозаписи, МБ') },
    { key: 'count', name: tt('Кількість нотаток') },
  ]
  let limits = $state<Limits | null>(null)

  onMount(async () => {
    limits = await serverRequest<{ limits: Limits }>('/admin/limits')
      .then((r) => r.limits)
      .catch(() => null)
  })

  async function save(next: Limits | null) {
    try {
      limits = (await serverRequest<{ limits: Limits }>('/admin/limits', { limits: next })).limits
      notify(tt('Ліміти збережено'))
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e))
    }
  }
</script>

{#if limits}
  <div class="grp">
    <span class="lb">{tt('Ліміти на кожен профіль')}</span>
    {#each FIELDS as f (f.key)}
      <label class="row">
        <span>{f.name}</span>
        <input type="number" min="0" step="1" inputmode="numeric" bind:value={limits[f.key]} />
      </label>
    {/each}
    <p class="hint">{tt('0 означає «без обмеження». Діє для всіх профілів, і для вашого теж; наявні дані не видаляються.')}</p>
    <div class="btns">
      <button class="bt" onclick={() => save(limits)}>{tt('Зберегти')}</button>
      <button class="bt" onclick={() => save(null)}>{tt('Як задано на сервері')}</button>
    </div>
  </div>
{/if}

<style>
  .grp {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .lb {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink2);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 13px;
  }
  input {
    width: 90px;
    height: 30px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 13px;
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
  .btns {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .bt {
    height: 30px;
    padding: 0 12px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cbtn);
    font-size: 13px;
  }
</style>
