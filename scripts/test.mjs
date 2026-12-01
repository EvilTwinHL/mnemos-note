// npm test: усі тести, яким не потрібен запущений сервер. Решта (sync, profiles, auth) описана в CONTRIBUTING.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const TESTS = ['merge', 'daymerge', 'client-crdt', 'e2e', 'lock', 'repeat', 'ics', 'search', 'md-render', 'md-safety', 'md5', 'webpush', 'backup', 'attach', 'ai-access', 'limits', 'clip', 'doctext', 'scan', 'sharetasks', 'joint']
const tsx = createRequire(import.meta.url).resolve('tsx/cli')

const failed = TESTS.filter((name) => {
  console.log(`\n--- ${name}`)
  return spawnSync(process.execPath, [tsx, `worker/test/${name}-test.ts`], { stdio: 'inherit' }).status !== 0
})

console.log(failed.length ? `\nНе пройшли: ${failed.join(', ')}` : `\nУсі ${TESTS.length} наборів тестів пройшли`)
process.exit(failed.length ? 1 : 0)
