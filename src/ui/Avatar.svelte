<script lang="ts">
  import { tt } from '../core/i18n'
  import { app } from '../core/store.svelte'

  // Круглий значок профілю: фото користувача (з Google) або перша літера імені; google показує значок способу входу
  let { size = 22, google = false }: { size?: number; google?: boolean } = $props()
  const initial = $derived(app.profile.name.trim().charAt(0).toUpperCase() || 'M')
</script>

{#if google}
  <span class="av g" style="width:{size}px;height:{size}px" title={tt('Вхід через Google')} role="img" aria-label={tt('Вхід через Google')}>
    <svg viewBox="0 0 48 48" width={Math.round(size * 0.62)} height={Math.round(size * 0.62)} aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3.1-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.9-6.1z"/>
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
    </svg>
  </span>
{:else}
  <span class="av" style="width:{size}px;height:{size}px;font-size:{Math.round(size * 0.5)}px">{#if app.profile.photo}<img src={app.profile.photo} alt="" />{:else}{initial}{/if}</span>
{/if}

<style>
  .av {
    flex: none;
    border-radius: 50%;
    background: var(--inv);
    color: var(--oninv);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 600;
    line-height: 1;
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .av.g {
    background: #fff;
    box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.35);
  }
</style>