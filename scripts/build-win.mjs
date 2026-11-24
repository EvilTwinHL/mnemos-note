// Збірка Windows-інсталятора з підписом для автооновлення.
// Ключ підпису лежить поза проєктом: %USERPROFILE%\.tauri\mynote.key (пароль у mynote.key.pass).
// Інший розташування можна вказати змінною MYNOTE_SIGNING_KEY.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const keyPath = process.env.MYNOTE_SIGNING_KEY ?? join(homedir(), '.tauri', 'mynote.key')
if (!existsSync(keyPath)) {
  console.error(`Не знайдено ключ підпису: ${keyPath}\nБез нього оновлення не можна підписати.`)
  process.exit(1)
}
const passPath = `${keyPath}.pass`
const env = {
  ...process.env,
  TAURI_SIGNING_PRIVATE_KEY: readFileSync(keyPath, 'utf8'),
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: existsSync(passPath) ? readFileSync(passPath, 'utf8').trim() : '',
}

const res = spawnSync('npx', ['tauri', 'build', '--bundles', 'nsis'], { stdio: 'inherit', shell: true, env })
process.exit(res.status ?? 1)
