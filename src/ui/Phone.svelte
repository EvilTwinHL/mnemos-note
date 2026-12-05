<script lang="ts">
  import { tt } from '../core/i18n'
  import { app } from '../core/store.svelte'
  import DetailsPanel from './DetailsPanel.svelte'
  import PhoneEditor from './PhoneEditor.svelte'
  import PhoneList from './PhoneList.svelte'
  import PhoneTree from './PhoneTree.svelte'
  import PhoneViews from './PhoneViews.svelte'
  import { onMount } from 'svelte'

  // Застосунок на телефоні відкривається зі списку тек
  onMount(() => {
    if (!app.selectedId) app.pane = 'tree'
  })
</script>

<div class="pshell">
  {#if app.pane === 'list'}
    <PhoneList />
  {:else if app.pane === 'tree'}
    <PhoneTree />
  {:else if app.pane === 'views'}
    <PhoneViews />
  {:else}
    <PhoneEditor />
  {/if}

  {#if app.details}
    <button class="scrim" aria-label={tt('Закрити відомості')} onclick={() => (app.details = false)}></button>
    <div class="dlg sheet" role="dialog" aria-label={tt('Відомості')}>
      <DetailsPanel />
    </div>
  {/if}
</div>

<style>
  .pshell {
    position: absolute;
    inset: 0;
  }
  .sheet {
    position: fixed;
    z-index: 41;
    left: 0;
    right: 0;
    bottom: max(4px, calc(env(safe-area-inset-bottom, 0px) - 24px));
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    max-height: 80%;
  }
</style>
