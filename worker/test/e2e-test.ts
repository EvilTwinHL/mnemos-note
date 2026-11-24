// Перевірка шифрування: в'язка ключів, ключ відновлення, запис, прив'язка до id, файли.
// Запуск: npx tsx worker/test/e2e-test.ts
import { decryptFile, decryptJson, encryptFile, encryptJson, fromRecoveryKey, generateMasterKey, importKey, makeKeyBag, masterMatches, toRecoveryKey, unwrapMaster } from '../../src/core/e2e-crypto'

let failed = 0
const check = (name: string, ok: boolean) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])

const master = generateMasterKey()
const bag = await makeKeyBag(master, 'правильна фраза 😀', 1000)
check('в\'язка не містить відкритого ключа', !JSON.stringify(bag).includes(Buffer.from(master).toString('base64')))
check('правильна фраза відновлює головний ключ', same((await unwrapMaster(bag, 'правильна фраза 😀'))!, master))
check('неправильна фраза відхиляється', (await unwrapMaster(bag, 'правильна фраза')) === null)
check('фраза нормалізується (NFKC)', (await unwrapMaster(await makeKeyBag(master, 'ﬁx', 1000), 'fix')) !== null)

const rec = toRecoveryKey(master)
check('ключ відновлення: 13 груп по 4 символи', /^([0-9A-Z]{4}-){12}[0-9A-Z]{4}$/.test(rec))
check('ключ відновлення розбирається назад', same(fromRecoveryKey(rec)!, master))
check('ключ відновлення без дефісів, малими літерами й з пробілами', same(fromRecoveryKey(rec.replace(/-/g, ' ').toLowerCase())!, master))
check('помилковий ключ відновлення відхиляється', fromRecoveryKey(rec.slice(0, -1)) === null && fromRecoveryKey('!'.repeat(52)) === null)
check('ключ відновлення підходить до в\'язки', await masterMatches(bag, fromRecoveryKey(rec)!))
check('чужий ключ не підходить до в\'язки', !(await masterMatches(bag, generateMasterKey())))
for (let i = 0; i < 20; i++) {
  const m = generateMasterKey()
  if (!same(fromRecoveryKey(toRecoveryKey(m))!, m)) check('ключ відновлення: кругова перевірка', false)
}

const key = await importKey(master)
const note = { id: 'n1', title: 'Назва', text: 'Секретний текст', tags: ['a'] }
const sealed = await encryptJson(key, note, 'n1')
check('шифртекст не містить відкритого тексту', !sealed.includes('Секретний') && !Buffer.from(sealed.split(':').slice(1).join(':'), 'base64').includes('Секретний'))
check('запис розшифровується', JSON.stringify(await decryptJson(key, sealed, 'n1')) === JSON.stringify(note))
check('шифртекст прив\'язаний до id (підміна відхиляється)', await decryptJson(key, sealed, 'n2').then(() => false, () => true))
check('чужий ключ не розшифровує', await decryptJson(await importKey(generateMasterKey()), sealed, 'n1').then(() => false, () => true))
const twice = await encryptJson(key, note, 'n1')
check('вектор щоразу новий', twice !== sealed)
const bad = sealed.slice(0, -4) + (sealed.endsWith('AAAA') ? 'BBBB' : 'AAAA')
check('пошкоджений шифртекст відхиляється', await decryptJson(key, bad, 'n1').then(() => false, () => true))

const bytes = crypto.getRandomValues(new Uint8Array(5000))
const file = await encryptFile(key, 'img123456', 'image/webp', bytes)
const back = await decryptFile(key, 'img123456', file)
check('файл розшифровується разом з типом', back.mime === 'image/webp' && same(back.bytes, bytes))
check('файл прив\'язаний до id', await decryptFile(key, 'other12345', file).then(() => false, () => true))

if (failed) {
  console.log(`\nПровалено: ${failed}`)
  process.exit(1)
}
console.log('\nУсе гаразд')
