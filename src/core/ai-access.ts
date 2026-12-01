// Що бачить і що може ШІ через конектор. Спільне для сервера (тут це справді перевіряється) та застосунку
// (позначки на теках і нотатках). За замовчуванням закрито все: людина сама відкриває теки чи нотатки.

export const AI_RIGHTS = ['read', 'diary', 'shared', 'create', 'edit', 'organize', 'trash'] as const
export type AiRight = (typeof AI_RIGHTS)[number]

export interface AiConfig {
  /** Головний вимикач: поки false, жодна програма нічого не отримує */
  on: boolean
  rights: Record<AiRight, boolean>
  /** Відкрито всі теки, крім закритих окремо */
  all: boolean
  /** Теки з власним налаштуванням (діє й на вкладені): true відкрита, false закрита */
  folders: Record<string, boolean>
  /** Нотатки з власним налаштуванням: переважає над текою */
  notes: Record<string, boolean>
}

export const defaultAiConfig = (): AiConfig => ({
  on: false,
  rights: { read: true, diary: false, shared: false, create: true, edit: false, organize: false, trash: false },
  all: false,
  folders: {},
  notes: {},
})

const flags = (v: unknown, max: number): Record<string, boolean> => {
  const out: Record<string, boolean> = {}
  if (v && typeof v === 'object') {
    for (const [k, on] of Object.entries(v).slice(0, max)) if (k.length <= 80 && typeof on === 'boolean') out[k] = on
  }
  return out
}

/** Приймає лише відомі поля: чужі чи зіпсовані значення не відкривають доступу */
export function cleanAiConfig(raw: unknown): AiConfig {
  const r = (raw ?? {}) as Partial<AiConfig>
  const base = defaultAiConfig()
  for (const k of AI_RIGHTS) if (typeof r.rights?.[k] === 'boolean') base.rights[k] = r.rights[k]
  return { on: r.on === true, rights: base.rights, all: r.all === true, folders: flags(r.folders, 1000), notes: flags(r.notes, 3000) }
}

export interface AiFolder {
  id: string
  parentId: string | null
}

/** Чи відкрита тека: діє налаштування найближчої теки на шляху вгору */
export function folderOpen(cfg: AiConfig, id: string, folders: Map<string, AiFolder>): boolean {
  if (id.startsWith('joint-')) return false
  const seen = new Set<string>()
  for (let cur: string | null = id; cur && !seen.has(cur); cur = folders.get(cur)?.parentId ?? null) {
    seen.add(cur)
    if (cur in cfg.folders) return cfg.folders[cur]
  }
  return cfg.all
}

export interface AiNote {
  id: string
  collectionId: string
  text: string
  deletedAt: number | null
}

/** Сторінка дня (за id) чи будь-що в теці щоденника та її підтеках */
function isDiary(note: AiNote, folders: Map<string, AiFolder>, diary: Set<string>): boolean {
  if (/^diary-\d{4}-\d{2}-\d{2}$/.test(note.id)) return true
  const seen = new Set<string>()
  for (let cur: string | null = note.collectionId; cur && !seen.has(cur); cur = folders.get(cur)?.parentId ?? null) {
    if (diary.has(cur)) return true
    seen.add(cur)
  }
  return false
}

/** Нотатки під паролем і в кошику ШІ не бачить ніколи; сторінки щоденника лише з окремим правом */
export function noteOpen(cfg: AiConfig, note: AiNote, folders: Map<string, AiFolder>, diary: Set<string>): boolean {
  if (note.deletedAt !== null && note.deletedAt !== undefined) return false
  // Спільний простір двох людей ШІ не бачить: там пише не лише власник
  if (note.id.startsWith('joint-')) return false
  // Текст під паролем (префікс як у lock-crypto.ts; той модуль тягне переклади, тому сервер його не імпортує)
  if (note.text.startsWith('mnlock1:')) return false
  const own = cfg.notes[note.id]
  if (isDiary(note, folders, diary)) return cfg.rights.diary && own !== false
  return own ?? folderOpen(cfg, note.collectionId, folders)
}
