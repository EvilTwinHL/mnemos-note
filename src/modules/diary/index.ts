// Модуль «Щоденник»: сторінка на кожен день і календар подій. Події з часом, нагадуванням і повтором, групи з кольорами,
// прикріплені нотатки, три вигляди (день, тиждень, місяць), запис у події з підсвічуванням у нотатці.
// Вимкнений модуль не лишає нічого в інтерфейсі.
import { hueFor } from '../../core/hues'
import type { Marker, ModuleDef } from '../../core/modules.svelte'
import { registerPref } from '../../core/prefs.svelte'
import { reminderChecks } from '../../core/reminders'
import { app, notify } from '../../core/store.svelte'
import { sync, syncEventPushes } from '../../core/sync.svelte'
import type { Note } from '../../core/types'
import AttachDialog from './AttachDialog.svelte'
import { diaryEntries, ensureYearPages, isoDay, mergeDiaryFolders } from './daily'
import DiarySettings from './DiarySettings.svelte'
import DiaryTool from './DiaryTool.svelte'
import EventDialog from './EventDialog.svelte'
import { checkEventReminders, eventPushItems, dayMeta, draftFromText, eventsForNote, parseIso, repairDiary, type DiaryEvent } from './events'
import { applySubs, external, startExternal, type CalSub } from './external.svelte'
import { colorOfEvent, groups, seedGroups } from './groups'
import { dayWeather, loadHeaderOpts, ratesChip, saveHeaderOpts, timeChip } from './header'
import { secondChip, weatherChip, weatherState } from './weather.svelte'
import NoteEvents from './NoteEvents.svelte'
import NotePick from './NotePick.svelte'
import { diaryUi, viewEvent } from './ui.svelte'
import { applyOptions, PREF_KEY, readOptions } from './options.svelte'
import { offerSetup } from './setup'

import { tt, LOCALE } from '../../core/i18n'
/** Відкриває вікно нової події із записаних слів; запис стає описом, у нотатці він підсвічується */
function eventFromText(text: string, note: Note) {
  const clean = text.trim() || note.title.trim()
  if (!clean) return notify(tt('Виділіть текст, який стане подією'))
  const draft = draftFromText(clean, note)
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(note.title)
  const iso = note.meta?.diary && m ? m[1] : isoDay(new Date())
  diaryUi.event = { ev: { id: '', kind: 'event', title: '', ...draft } as DiaryEvent, iso, isNew: true }
}

const mod: ModuleDef = {
  id: 'diary',
  name: tt('Щоденник'),
  description: tt('Сторінка на день і календар подій: час, нагадування, повтори, групи з кольорами, прикріплені нотатки'),
  version: '2.1.0',
  slots: [tt('Інструмент'), tt('Меню'), tt('Панель'), tt('Палітра'), tt('Чип')],
  settings: DiarySettings,
  // Із затримкою: модуль щойно запустився, а вікно, з якого його ввімкнули, ще закривається
  onUserEnable: () => void setTimeout(offerSetup, 50),
  setup(ctx) {
    ctx.addTool({ id: 'diary', title: tt('Щоденник'), icon: 'book', kbd: 'Alt+D', component: DiaryTool, editor: 'beside' })
    ctx.addOverlay({ id: 'diary-event', component: EventDialog })
    ctx.addOverlay({ id: 'diary-pick', component: NotePick })
    ctx.addOverlay({ id: 'diary-attach', component: AttachDialog })
    ctx.addNoteAction({ id: 'diary-attach', label: tt('Прикріпити до дня…'), icon: 'clip', run: (note) => void (diaryUi.attach = note.id) })
    ctx.addSelectionAction({ id: 'diary-event', label: tt('Зробити подією…'), icon: 'calendar', run: (text, note) => eventFromText(text, note) })
    ctx.addToolbarButton({
      id: 'diary-event',
      icon: 'calendar',
      title: tt('Зробити подією'),
      run: (editor) => {
        const note = app.notes.find((n) => n.id === app.selectedId)
        if (note) eventFromText(editor.selection(), note)
      },
    })
    // Час, курс і погода в заголовку сторінки дня: чипи поряд з текою й датою зміни
    ctx.addChip({
      id: 'diary-header',
      items: (n) => {
        if (!n.meta?.diary) return []
        const header = dayMeta(n).header
        const chips: { text: string; title?: string }[] = [timeChip(header), ratesChip(header)].filter((t): t is string => !!t).map((text) => ({ text }))
        void weatherState.tick // налаштування заголовка змінились
        const iso = n.title.slice(0, 10)
        const today = isoDay(new Date())
        const weather = weatherChip(dayWeather(header, iso, today))
        if (weather) chips.push(weather)
        const o = loadHeaderOpts()
        const second = secondChip(o.second ? o.city2 : undefined, dayWeather(header, iso, today, 'weather2'), iso === today)
        if (second) chips.push(second)
        return chips
      },
    })
    // Час події поряд з текою й тегами: «пн, 24 лист. 15:30» (клік відкриває подію); на сторінці дня подій у чипах немає
    ctx.addChip({
      id: 'diary-events',
      items: (n) => {
        if (n.meta?.diary) return []
        const fmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })
        return eventsForNote(n.id)
          .slice(0, 3)
          .map((o) => ({
            text: `📅 ${fmt.format(parseIso(o.iso))}${o.ev.start ? ' ' + o.ev.start : ''}`,
            title: o.ev.title,
            run: () => viewEvent(o.noteId, o.ev, o.sourceIso),
          }))
      },
    })
    // Події над текстом нотатки: дрібний список від ранку до вечора
    ctx.addPanel({ id: 'diary-events', component: NoteEvents })
    // Записи, з яких зроблено події, підсвічуються в тексті нотатки напівпрозорим кольором групи
    ctx.addHighlighter({
      id: 'diary-src',
      markers: (note): Marker[] => {
        const out: Marker[] = []
        const list = groups()
        for (const [iso, n] of diaryEntries()) {
          for (const ev of dayMeta(n).events) {
            if (ev.noteId !== note.id || !ev.src) continue
            out.push({
              id: ev.id,
              texts: ev.src.split('\n'),
              color: hueFor(colorOfEvent(ev, list), app.dark),
              title: tt('Подія: {title}, {iso}{n}', { title: ev.title, iso, n: ev.start ? ' ' + ev.start : '' }),
            })
          }
        }
        return out
      },
      // Клік по підсвіченому запису відкриває подію (перегляд, звідти «Редагувати»)
      open: (eventId) => {
        for (const [iso, n] of diaryEntries()) {
          const ev = dayMeta(n).events.find((e) => e.id === eventId)
          if (ev) return viewEvent(n.id, ev, iso)
        }
      },
    })
    ctx.addCommand({ id: 'diary-today', title: tt('Щоденник: сьогодні'), icon: 'calendar', kbd: 'Alt+D', run: () => {
      app.tool = 'diary'
      diaryUi.todayTick++
    } })
    // Порожні сторінки днів до кінця року: після першої синхронізації, щоб не створити дублів
    const fillPages = (tries = 0) => {
      if (!app.ready) return
      if (sync.configured && !sync.last && tries < 20) {
        setTimeout(() => fillPages(tries + 1), 3000)
        return
      }
      mergeDiaryFolders()
      void ensureYearPages()
    }
    ctx.on('app:ready', () => setTimeout(() => fillPages(), 4000))
    if (app.ready) setTimeout(() => fillPages(), 4000)
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (!sync.configured || sync.last) mergeDiaryFolders()
      void ensureYearPages()
    }
    document.addEventListener('visibilitychange', onVisible)
    // Стартові групи подій створюються, щойно застосунок готовий
    ctx.on('app:ready', () => {
      seedGroups()
      repairDiary()
    })
    if (app.ready) {
      seedGroups()
      repairDiary()
    }
    // Записи живуть у самому щоденнику: його папку з тек і записи з «Усі нотатки» ховаємо
    app.hideDiary = true
    // Нагадування про події перевіряються разом з нагадуваннями нотаток
    reminderChecks.add(checkEventReminders)
    // Для push з закритим застосунком: сервер отримує найближчі спрацювання, коли щоденник змінюється
    let pushTimer: ReturnType<typeof setTimeout> | undefined
    const queuePush = () => {
      clearTimeout(pushTimer)
      pushTimer = setTimeout(() => app.ready && void syncEventPushes(eventPushItems()), 4000)
    }
    ctx.on('note:updated', queuePush)
    ctx.on('note:created', queuePush)
    ctx.on('app:ready', queuePush)
    document.addEventListener('visibilitychange', queuePush)
    if (app.ready) queuePush()
    // Дані в заголовку нових днів синхронізуються з профілем
    const unregisterPref = registerPref({ key: 'settings.diaryHeader', group: 'diary', get: loadHeaderOpts, set: (v: ReturnType<typeof loadHeaderOpts>) => saveHeaderOpts(v) })
    // Календарі для читання (Apple та інші): список іде з профілем, події оновлюються самі
    const unregisterCals = registerPref({ key: 'settings.diaryCalendars', group: 'diary', get: () => external.subs.map((s) => ({ id: s.id, name: s.name, url: s.url, color: s.color, enabled: s.enabled, official: s.official === true })), set: (v: CalSub[]) => applySubs(v) })
    const unregisterOptions = registerPref({ key: PREF_KEY, group: 'diary', get: readOptions, set: applyOptions })
    const stopExternal = startExternal()
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      document.removeEventListener('visibilitychange', queuePush)
      clearTimeout(pushTimer)
      unregisterCals()
      unregisterOptions()
      stopExternal()
      unregisterPref()
      app.hideDiary = false
      reminderChecks.delete(checkEventReminders)
    }
  },
}

export default mod
