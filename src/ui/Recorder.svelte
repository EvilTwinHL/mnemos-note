<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { tt } from '../core/i18n'
  import { AUDIO_BITRATE, audioAlt, canRecord, clockText, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, pickAudioType } from '../core/audio'
  import { insertAudio } from '../core/files'
  import { app, notify } from '../core/store.svelte'
  import Icon from './Icon.svelte'

  // Нотатка, для якої почали запис: навіть якщо тим часом відкрили іншу, звук потрапить у неї
  const noteId = app.recordFor!

  let seconds = $state(0)
  let size = 0
  let recording = $state(false)
  let rec: MediaRecorder | undefined
  let stream: MediaStream | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let started = 0
  let keepIt = true
  let gone = false
  const chunks: Blob[] = []

  const close = () => (app.recordFor = null)

  function release() {
    clearInterval(timer)
    stream?.getTracks().forEach((t) => t.stop())
  }

  function stop(keep: boolean) {
    keepIt = keep
    if (rec && rec.state !== 'inactive') rec.stop()
    else {
      release()
      close()
    }
  }

  async function finish() {
    const length = (Date.now() - started) / 1000
    release()
    recording = false
    if (keepIt && chunks.length) {
      // Тип без параметрів кодека: так його знає сервер
      const type = (rec?.mimeType || chunks[0].type || 'audio/webm').split(';')[0]
      try {
        await insertAudio(noteId, new Blob(chunks, { type }), audioAlt(length))
      } catch (e) {
        notify(e instanceof Error ? e.message : tt('Не вдалося зберегти запис'))
      }
    }
    close()
  }

  async function start() {
    if (!canRecord()) {
      notify(tt('Цей браузер не вміє записувати звук'))
      return close()
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
    } catch {
      notify(tt('Немає доступу до мікрофона: дозвольте його в налаштуваннях браузера чи системи'))
      return close()
    }
    // Поки чекали на дозвіл, панель могли закрити
    if (gone) return release()
    const mimeType = pickAudioType()
    rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: AUDIO_BITRATE })
    rec.ondataavailable = (e) => {
      if (!e.data.size) return
      // Шматок, що перевищив би ліміт файлу, не додаємо
      if (size + e.data.size > MAX_AUDIO_BYTES) return limit()
      chunks.push(e.data)
      size += e.data.size
      if (size > MAX_AUDIO_BYTES * 0.97) limit()
    }
    rec.onstop = () => void finish()
    rec.start(1000)
    started = Date.now()
    recording = true
    timer = setInterval(() => {
      seconds = (Date.now() - started) / 1000
      if (seconds >= MAX_AUDIO_SECONDS) limit()
    }, 250)
  }

  function limit() {
    if (!rec || rec.state === 'inactive') return
    notify(tt('Досягнуто ліміт запису. Запис додано в нотатку'))
    stop(true)
  }

  onMount(() => void start())
  onDestroy(() => {
    gone = true
    release()
  })
</script>

<div class="recbar" role="dialog" aria-label={tt('Аудіозапис')}>
  <span class="dot" class:live={recording}></span>
  <span class="time">{clockText(seconds)} <small>/ {clockText(MAX_AUDIO_SECONDS)}</small></span>
  <button class="cancel" aria-label={tt('Скасувати запис')} title={tt('Скасувати запис')} onclick={() => stop(false)}><Icon name="close" size={18} /></button>
  <button class="done" disabled={!recording} onclick={() => stop(true)}>{tt('Зберегти запис')}</button>
</div>

<style>
  .recbar {
    position: fixed;
    left: 50%;
    bottom: calc(96px + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 16px;
    border-radius: 999px;
    border: 1px solid var(--bd);
    background: var(--bg);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.22);
    white-space: nowrap;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--bd);
  }
  .dot.live {
    background: #e5484d;
    animation: pulse 1.2s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }
  .time {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  .time small {
    font-weight: 400;
    opacity: 0.6;
  }
  button {
    border: 0;
    cursor: pointer;
    border-radius: 999px;
    min-height: 36px;
    color: inherit;
  }
  .cancel {
    width: 36px;
    display: grid;
    place-items: center;
    background: transparent;
  }
  .done {
    padding: 0 16px;
    font-weight: 600;
    background: var(--inv);
    color: var(--oninv);
  }
  .done:disabled {
    opacity: 0.5;
  }
</style>
