// Перевірка шифрування нотаток. Запуск: npx tsx worker/test/lock-test.ts
import { decryptWith, deriveKey, encryptWith, isCipher, newSalt, saltOf } from '../../src/core/lock-crypto'

let failed = 0
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}

const salt = newSalt()
const key = await deriveKey('пароль-123', salt)
const text = '# Секрет\n\nЦе таємний текст із емодзі 😀 і кирилицею.'
const cipher = await encryptWith(key, salt, text)
check('шифртекст має префікс і не містить відкритого тексту', isCipher(cipher) && !cipher.includes('Секрет'))
check('розшифровується тим самим ключем', (await decryptWith(key, cipher)) === text)

// Ключ із пароля та солі з шифртексту (як після перезапуску)
const again = await deriveKey('пароль-123', saltOf(cipher)!)
check('пароль + сіль із шифртексту дають той самий результат', (await decryptWith(again, cipher)) === text)

const wrong = await deriveKey('інший', saltOf(cipher)!)
let threw = false
try {
  await decryptWith(wrong, cipher)
} catch {
  threw = true
}
check('неправильний пароль не розшифровує', threw)

const c2 = await encryptWith(key, salt, text)
check('вектор щоразу новий', c2 !== cipher)

let tampered = false
try {
  await decryptWith(key, cipher.slice(0, -4) + 'AAAA')
} catch {
  tampered = true
}
check('пошкоджені дані відхиляються', tampered)

console.log(failed ? `\nПровалено: ${failed}` : '\nУсе гаразд')
process.exit(failed ? 1 : 0)
