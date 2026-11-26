// Перевірка правил автоматичних копій. Запуск: npx tsx worker/test/backup-test.ts
import { copiesToKeep, differences, type BackupInfo } from '../../src/core/backup-core'

let failed = 0
const check = (name: string, ok: boolean, extra = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`)
}

const day = (n: number, kind: BackupInfo['kind'] = 'auto', hour = 12): BackupInfo => ({ id: `${kind}${n}-${hour}`, at: new Date(2026, 10, 30 - n, hour).getTime(), kind })
const list = Array.from({ length: 60 }, (_, i) => day(i))
const keep = copiesToKeep(list)
check('7 днів і ще 4 тижні', keep.size === 11, String(keep.size))
check('найновіші 7 днів лишаються', [0, 1, 2, 3, 4, 5, 6].every((i) => keep.has(`auto${i}-12`)))
check('дуже старі прибираються', !keep.has('auto59-12'))
const same = copiesToKeep([day(0, 'auto', 9), day(0, 'auto', 18)])
check('за один день лишається новіша', same.size === 1 && same.has('auto0-18'))
const other = copiesToKeep([day(1, 'manual'), day(2, 'before'), day(3, 'manual'), day(4, 'manual'), day(0)])
check('ручних і «перед відновленням» не більше трьох', other.size === 4 && !other.has('manual4-12'))

const note = (id: string, text: string, extra: object = {}) => ({ id, title: id, text, tags: [] as string[], collectionId: 'inbox', deletedAt: null as number | null, meta: {} as Record<string, unknown>, ...extra })
const copy = [note('same', 'a'), note('changed', 'a'), note('gone', 'a'), note('trashed', 'a'), note('was-trash', 'a', { deletedAt: 1 })]
const now = [note('same', 'a\n\n'), note('changed', 'b'), note('trashed', 'a', { deletedAt: 5 }), note('new', 'n')]
const d = differences(copy, now)
check('видалені попереду, змінені далі', d.map((x) => `${x.note.id}:${x.state}`).join() === 'gone:deleted,trashed:deleted,changed:changed', JSON.stringify(d.map((x) => x.note.id)))
const page = (header: unknown, events: unknown[]) => note('diary-1', '', { meta: { diary: { events, attached: [], header } } })
check('час і курс у заголовку дня не рахуються зміною', differences([page(undefined, [])], [page({ time: '09:00' }, [])]).length === 0)
check('зникла подія це зміна', differences([page(undefined, [{ id: 'e' }])], [page(undefined, [])]).length === 1)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
