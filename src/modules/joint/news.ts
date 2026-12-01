// «Що нового» для сторінки за посиланням. Той самий список (news.json) кладеться у version.json,
// тож відкрита стара сторінка знає, що принесе оновлення. Додавайте запис із кожною помітною зміною.

export interface News {
  version: string
  uk: string[]
  tr: string[]
  en: string[]
}

const parts = (v: string) => v.split('-')[0].split('.').map(Number)

/** Чи версія a новіша за b */
export function newer(a: string, b: string): boolean {
  const x = parts(a)
  const y = parts(b)
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
  return false
}

/** Рядки про все, що з'явилося після версії from, обраною мовою; не більше шести */
export function newsSince(list: unknown, from: string, lang: 'uk' | 'tr' | 'en'): string[] {
  if (!Array.isArray(list)) return []
  return (list as News[])
    .filter((n) => typeof n?.version === 'string' && newer(n.version, from))
    .flatMap((n) => (Array.isArray(n[lang]) ? n[lang] : []))
    .filter((line) => typeof line === 'string')
    .slice(0, 6)
}
