// Час для позначок «востаннє змінено». Годинник пристрою може йти неточно, тому ми запам'ятовуємо
// різницю з годинником сервера і підставляємо її: так «новіша» правка справді новіша, а не просто з бистрішого годинника.
let skew = 0

export const nowStamp = (): number => Date.now() + skew

/** Різниця менша за 2 с — це похибка запиту, її ігноруємо */
export function setSkew(ms: number): void {
  skew = Math.abs(ms) < 2000 ? 0 : Math.round(ms)
}

export const getSkew = (): number => skew
