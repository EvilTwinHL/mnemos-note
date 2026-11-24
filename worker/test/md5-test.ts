import { md5 } from '../../src/core/md5'
const enc = (s: string) => new TextEncoder().encode(s)
const cases: [string, string][] = [['', 'd41d8cd98f00b204e9800998ecf8427e'], ['abc', '900150983cd24fb0d6963f7d28e17f72'], ['The quick brown fox jumps over the lazy dog', '9e107d9d372bb6826bd81d3542a419d6'], ['a'.repeat(56), '3b0c8ac703f828b04c6c197006d17218'], ['a'.repeat(1000), 'cabe45dcc9ae5b66ba86600cca6b8ba8']]
let bad = 0
for (const [s, h] of cases) { const got = md5(enc(s)); if (got !== h) { bad++; console.log('FAIL', s.slice(0, 20), got, h) } }
console.log(bad ? 'Провалено' : 'MD5 ok')
process.exit(bad ? 1 : 0)
