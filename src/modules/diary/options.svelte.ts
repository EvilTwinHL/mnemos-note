// Необов'язкові можливості щоденника: трекер настрою, трекер звичок, огляд тижня. Усі вимкнені, доки
// людина сама не ввімкне їх у налаштуваннях. Вибір і список звичок ідуть за профілем; відмітки днів лежать
// у самих сторінках днів (meta.diary), тож синхронізуються разом із нотатками.
import { touchPref } from '../../core/prefs.svelte'
import { newId } from '../../core/store.svelte'

export interface Habit {
  id: string
  name: string
}

export interface DiaryOptions {
  mood: boolean
  habits: boolean
  review: boolean
  list: Habit[]
}

export const MOODS = ['😞', '🙁', '😐', '🙂', '😄']

export const PREF_KEY = 'settings.diaryOptions'
const KEY = 'mynote.diary.options'

const clean = (v: Partial<DiaryOptions> | null | undefined): DiaryOptions => ({
  mood: v?.mood === true,
  habits: v?.habits === true,
  review: v?.review === true,
  list: Array.isArray(v?.list) ? v.list.filter((h) => h && typeof h.id === 'string' && typeof h.name === 'string').map((h) => ({ id: h.id, name: h.name })) : [],
})

function load(): DiaryOptions {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return clean(null)
  }
}

export const diaryOpts = $state<DiaryOptions>(load())

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(diaryOpts))
  } catch {
    /* ігноруємо */
  }
}

/** Значення, що прийшло з профілю */
export function applyOptions(v: DiaryOptions) {
  Object.assign(diaryOpts, clean(v))
  save()
}

export const readOptions = (): DiaryOptions => clean(diaryOpts)

function changed() {
  save()
  touchPref(PREF_KEY)
}

export function setOption(key: 'mood' | 'habits' | 'review', on: boolean) {
  diaryOpts[key] = on
  changed()
}

export function addHabit(name: string) {
  if (!name.trim()) return
  diaryOpts.list.push({ id: newId(), name: name.trim() })
  changed()
}

export function renameHabit(id: string, name: string) {
  const h = diaryOpts.list.find((x) => x.id === id)
  if (!h || !name.trim()) return
  h.name = name.trim()
  changed()
}

/** Прибирає звичку зі списку; старі відмітки в днях не чіпаємо */
export function removeHabit(id: string) {
  diaryOpts.list = diaryOpts.list.filter((x) => x.id !== id)
  changed()
}
