// Список завдань за посиланням із редагуванням. Спільна частина для сторінки гостя й сервера:
// гість не надсилає текст нотатки, а лише дію з одним завданням, і сервер сам вносить її в текст.
// Тому решту нотатки гість змінити не може.

export interface Task {
  /** Номер рядка завдання в тексті */
  line: number
  /** Рядок, на якому закінчується завдання разом із вкладеним (не включно) */
  end: number
  indent: number
  done: boolean
  title: string
  /** Уточнення: прості вкладені пункти одразу під завданням */
  details: string[]
  /** Рядок після уточнень */
  detailsEnd: number
  /** Під завданням лише прості уточнення, тож їх можна переписати без втрат */
  simple: boolean
}

export type TaskOp =
  | { type: 'toggle'; index: number; title: string; done: boolean }
  | { type: 'add'; title: string; details?: string[] }
  | { type: 'edit'; index: number; title: string; newTitle: string; details?: string[] }
  | { type: 'remove'; index: number; title: string }

export const TITLE_MAX = 500
const DETAILS_MAX = 20

const reTask = /^([ \t]*)(?:[-*+]|\d+\.)[ \t]+\[([ xX])\](?:[ \t]+(.*))?$/
const reBullet = /^([ \t]*)[-*+][ \t]+(?!\[[ xX]\])(.*)$/
const reFence = /^[ \t]*```/

const width = (line: string) => /^[ \t]*/.exec(line)![0].replace(/\t/g, '    ').length
const linesOf = (text: string) => text.replace(/\r\n?/g, '\n').split('\n')

export function parseTasks(text: string): Task[] {
  const lines = linesOf(text)
  const tasks: Task[] = []
  let fenced = false
  for (let i = 0; i < lines.length; i++) {
    if (reFence.test(lines[i])) {
      fenced = !fenced
      continue
    }
    const m = fenced ? null : reTask.exec(lines[i])
    if (!m) continue
    const indent = width(lines[i])
    const details: string[] = []
    let j = i + 1
    let own = -1
    for (; j < lines.length; j++) {
      const b = reBullet.exec(lines[j])
      if (!b || width(lines[j]) <= indent || (own >= 0 && width(lines[j]) !== own)) break
      own = width(lines[j])
      details.push(b[2])
    }
    let end = j
    while (end < lines.length && lines[end].trim() && width(lines[end]) > indent) end++
    tasks.push({ line: i, end, indent, done: m[2] !== ' ', title: (m[3] ?? '').trim(), details, detailsEnd: j, simple: end === j })
  }
  return tasks
}

/** Один рядок від гостя: без переносів, без картинок (вони тягнули б щось з інтернету) і без тегів */
export function cleanLine(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .trim()
    .slice(0, TITLE_MAX)
    .replace(/!+\[/g, '[')
    .replace(/\(mn:/g, '(mn ')
    .replace(/<(?=[a-zA-Z/!])/g, '&lt;')
}

const cleanDetails = (value: unknown): string[] => (Array.isArray(value) ? value.slice(0, DETAILS_MAX).map(cleanLine).filter(Boolean) : [])
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Завдання за номером; якщо список тим часом змінився, те саме за назвою (лише коли воно одне) */
function find(tasks: Task[], index: unknown, title: unknown): Task | null {
  const at = typeof index === 'number' ? tasks[index] : undefined
  if (at && at.title === title) return at
  const named = tasks.filter((t) => t.title === title)
  return named.length === 1 ? named[0] : null
}

/** Новий текст нотатки після дії гостя; null, якщо такого завдання вже немає чи дія некоректна */
export function applyTaskOp(text: string, op: TaskOp): string | null {
  const lines = linesOf(text)
  const tasks = parseTasks(text)

  if (op.type === 'add') {
    const title = cleanLine(op.title)
    if (!title) return null
    const top = Math.min(...tasks.map((t) => t.indent))
    const last = tasks.filter((t) => t.indent === top).at(-1)
    const pad = last ? /^[ \t]*/.exec(lines[last.line])![0] : ''
    const block = [`${pad}- [ ] ${title}`, ...cleanDetails(op.details).map((d) => `${pad}  - ${d}`)]
    if (last) {
      lines.splice(last.end, 0, ...block)
      return lines.join('\n')
    }
    const body = lines.join('\n').trimEnd()
    return `${body}${body ? '\n\n' : ''}${block.join('\n')}\n`
  }

  const task = find(tasks, op.index, op.title)
  if (!task) return null

  if (op.type === 'toggle') {
    lines[task.line] = lines[task.line].replace(/\[[ xX]\]/, op.done ? '[x]' : '[ ]')
  } else if (op.type === 'remove') {
    lines.splice(task.line, task.end - task.line)
  } else if (op.type === 'edit') {
    // Уточнення переписуємо лише прості й лише коли вони справді змінились
    if (op.details !== undefined && task.simple) {
      const next = cleanDetails(op.details)
      if (!same(next, task.details)) {
        const pad = task.details.length ? /^[ \t]*/.exec(lines[task.line + 1])![0] : `${/^[ \t]*/.exec(lines[task.line])![0]}  `
        lines.splice(task.line + 1, task.detailsEnd - task.line - 1, ...next.map((d) => `${pad}- ${d}`))
      }
    }
    if (op.newTitle !== task.title) {
      const title = cleanLine(op.newTitle)
      if (!title) return null
      lines[task.line] = `${/^.*?\[[ xX]\]/.exec(lines[task.line])![0]} ${title}`
    }
  } else return null
  return lines.join('\n')
}

export type Segment = { kind: 'text'; text: string } | { kind: 'task'; index: number; task: Task; extra: string }

/** Нотатка по порядку для сторінки гостя: завдання окремо, решта тексту лише для читання */
export function segments(text: string): Segment[] {
  const lines = linesOf(text)
  const out: Segment[] = []
  let from = 0
  const plain = (to: number) => {
    const part = lines.slice(from, to).join('\n')
    if (part.trim()) out.push({ kind: 'text', text: part })
  }
  parseTasks(text).forEach((task, index, all) => {
    plain(task.line)
    // Вкладене, що не є простим уточненням, показуємо до наступного завдання
    const next = all[index + 1]?.line ?? lines.length
    const stop = Math.min(task.end, next)
    out.push({ kind: 'task', index, task, extra: lines.slice(task.detailsEnd, stop).join('\n') })
    from = Math.max(stop, task.line + 1, Math.min(task.detailsEnd, next))
  })
  plain(lines.length)
  return out
}
