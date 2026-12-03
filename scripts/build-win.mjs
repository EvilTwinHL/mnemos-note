// Збірка Windows-інсталятора з підписом для автооновлення.
// Ключ підпису лежить поза проєктом: %USERPROFILE%\.tauri\mynote.key (пароль у mynote.key.pass).
// Інший розташування можна вказати змінною MYNOTE_SIGNING_KEY.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { PUBLIC_SYNC, PUBLIC_WEB } from './public-config.mjs'

// `--public`: інсталятор для всіх (публічний сервер, вхід і оновлення звідти). Без прапорця: для власного сервера
const isPublic = process.argv.includes('--public')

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

if (isPublic) Object.assign(env, { VITE_PUBLIC_BUILD: '1', VITE_SYNC_URL: PUBLIC_SYNC, VITE_WEB_URL: PUBLIC_WEB })
const args = ['tauri', 'build', '--bundles', 'nsis', ...(isPublic ? ['--config', 'src-tauri/tauri.public.conf.json'] : [])]
const res = spawnSync('npx', args, { stdio: 'inherit', shell: true, env })
// Обидві збірки мають однакову назву файла: позначка, щоб не опублікувати не ту
if (res.status === 0) writeFileSync(join('src-tauri', 'target', 'release', 'bundle', 'nsis', 'flavor.txt'), isPublic ? 'public' : 'own')
process.exit(res.status ?? 1)
