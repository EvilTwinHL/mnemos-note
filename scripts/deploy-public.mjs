// Збирає й публікує публічну веб-версію (mnemos-note-app) з адресою публічного сервера синхронізації.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, rmSync } from 'node:fs'
import { PUBLIC_SYNC, PUBLIC_UPDATES, PUBLIC_WEB } from './public-config.mjs'
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: true, env: { ...process.env, PUBLIC: '1', VITE_PUBLIC_BUILD: '1', VITE_SYNC_URL: PUBLIC_SYNC, VITE_WEB_URL: PUBLIC_WEB } })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
run('npx', ['vite', 'build'])
run('npx', ['vite', 'build', '-c', 'vite.shared.config.ts'])
// У збірку потрапляють лише інсталятори публічної версії, а не власного сервера
rmSync('dist-public/updates', { recursive: true, force: true })
if (existsSync(PUBLIC_UPDATES)) cpSync(PUBLIC_UPDATES, 'dist-public/updates', { recursive: true })
run('npx', ['wrangler', 'deploy', '--config', 'wrangler.public.jsonc'])