<script lang="ts">
  import { confirmBox } from '../core/ask.svelte'
  import { tt } from '../core/i18n'
  import { onMount } from 'svelte'
  import { dateTime } from '../core/format'
  import { adminAllow, adminOpen, adminRole, adminState, adminUnallow, type AdminState } from '../core/sync.svelte'
  import AdminLimits from './AdminLimits.svelte'
  import Icon from './Icon.svelte'

  // Адміністрування сервера: кому дозволено входити через Google, вільний вхід, ролі профілів.
  // Панель бачить лише адміністратор.
  let st = $state<AdminState | null>(null)
  let err = $state('')
  let email = $state('')
  let busy = $state(false)

  async function run(fn: () => Promise<AdminState>) {
    busy = true
    err = ''
    try {
      st = await fn()
    } catch (e) {
      err = e instanceof Error ? e.message : String(e)
    } finally {
      busy = false
    }
  }
  onMount(() => void run(adminState))

  async function add() {
    const v = email.trim()
    if (!v) return
    await run(() => adminAllow(v))
    if (!err) email = ''
  }
  async function remove(e: string) {
    if (await confirmBox(tt('Прибрати {e}? Його пристрої одразу втратять доступ, дані профілю лишаться на сервері.', { e }), { ok: tt('Прибрати'), danger: true })) void run(() => adminUnallow(e))
  }
  async function toggleOpen(on: boolean) {
    if (on && !(await confirmBox(tt('Вільний вхід дозволить будь-кому з акаунтом Google створити профіль на вашому сервері. Увімкнути?'), { ok: tt('Увімкнути') }))) {
      if (st) st = { ...st }
      return
    }
    void run(() => adminOpen(on))
  }
</script>

<div class="ap">
  {#if err}<p class="er" role="alert">{err}</p>{/if}
  {#if !st}
    <p class="hint">{tt('Завантаження…')}</p>
  {:else}
    <div class="grp">
      <span class="lb">{tt('Вхід на сервер')}</span>
      <label class="mr">
        <span class="mt"><b>{tt('Вільний вхід')}</b><small>{tt('Будь-який акаунт Google може створити власний профіль без вашого дозволу')}</small></span>
        <input type="checkbox" class="sw" role="switch" checked={st.open} disabled={busy} onchange={(e) => toggleOpen(e.currentTarget.checked)} aria-label={tt('Вільний вхід')} />
      </label>
    </div>

    <div class="grp">
      <span class="lb">{tt('Дозволені адреси {n}', { n: st.open ? tt('(зараз вхід вільний, список не діє)') : '' })}</span>
      {#each st.admins as a (a)}
        <div class="row locked"><span class="em">{a}</span><span class="tag">{tt('адміністратор')}</span></div>
      {/each}
      {#each st.allowed as a (a.email)}
        <div class="row">
          <span class="em">{a.email}</span>
          <small>{dateTime(a.added)}</small>
          <button class="x" aria-label={tt('Прибрати {email}', { email: a.email })} disabled={busy} onclick={() => remove(a.email)}><Icon name="trash" size={14} /></button>
        </div>
      {/each}
      <div class="row add">
        <input type="email" bind:value={email} placeholder={tt('адреса@gmail.com')} aria-label={tt('Нова адреса')} onkeydown={(e) => e.key === 'Enter' && add()} />
        <button class="bt" disabled={busy || !email.trim()} onclick={add}><Icon name="plus" size={14} />{tt('Додати')}</button>
      </div>
      <p class="hint">{tt('Людина входить тією поштою Google, яку ви додали. Вона отримує свій окремий профіль: нотатки різних профілів не змішуються.')}</p>
    </div>

    <AdminLimits />

    <div class="grp">
      <span class="lb">{tt('Профілі на сервері')}</span>
      {#each st.users as u (u.id)}
        <div class="row">
          <span class="em"><b>{u.name || u.email}</b><small>{tt('{email} · нотаток {notes} · вхід {dateTime}', { email: u.email, notes: u.notes, dateTime: dateTime(u.lastLogin) })}</small></span>
          {#if u.bootstrap}
            <span class="tag">{tt('головний')}</span>
          {:else}
            <label class="ck"><input type="checkbox" checked={u.admin} disabled={busy} onchange={(e) => run(() => adminRole(u.id, e.currentTarget.checked))} />{tt('адмін')}</label>
          {/if}
        </div>
      {:else}
        <p class="hint">{tt('Профілів ще немає.')}</p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .ap {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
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
  .hint,
  .er {
    margin: 0;
    font-size: 12px;
    color: var(--ink2);
  }
  .er {
    color: var(--dg);
  }
  .mr {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0;
  }
  .mt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .mt small {
    color: var(--ink2);
    font-size: 12px;
  }
  .sw {
    appearance: none;
    width: 32px;
    height: 18px;
    border-radius: 9px;
    background: var(--fl2);
    border: 1px solid var(--cbd);
    position: relative;
    flex: none;
    margin: 0;
    cursor: pointer;
  }
  .sw::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 6px;
    background: var(--ink2);
    transition: left 160ms;
  }
  .sw:checked {
    background: var(--inv);
    border-color: var(--inv);
  }
  .sw:checked::after {
    left: 16px;
    background: var(--oninv);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 32px;
    padding: 2px 8px;
    border-radius: 8px;
    background: var(--fl2);
  }
  .row.locked {
    opacity: 0.85;
  }
  .em {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .em small,
  .row small {
    color: var(--ink2);
    font-size: 11px;
  }
  .tag {
    font-size: 11px;
    color: var(--ink2);
    border: 1px solid var(--bd);
    border-radius: 6px;
    padding: 0 6px;
    line-height: 18px;
    flex: none;
  }
  .x {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ink2);
    flex: none;
  }
  .x:hover {
    background: var(--hv);
    color: var(--dg);
  }
  .row.add {
    background: none;
    padding: 0;
  }
  .row.add input {
    flex: 1;
    min-width: 0;
    height: 30px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    background: var(--cfield);
    font-size: 13px;
  }
  .bt {
    background: var(--cbtn);
  }
  .bt {
    height: 30px;
    padding: 0 12px;
    border-radius: 7px;
    border: 1px solid var(--cbd);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
  }
  .bt:disabled {
    opacity: 0.4;
  }
  .ck {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    flex: none;
  }
</style>
