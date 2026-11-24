// Збирає й публікує публічну веб-версію (mnemos-note-app) з адресою публічного сервера синхронізації.
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
const SYNC = process.env.PUBLIC_SYNC_URL ?? 'https://mnemos-note-sync.mvoron.workers.dev'
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: true, env: { ...process.env, PUBLIC: '1', VITE_SYNC_URL: SYNC } })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
run('npx', ['vite', 'build'])
rmSync('dist-public/updates', { recursive: true, force: true }) // інсталятори Windows лишаються на основному сервері
run('npx', ['wrangler', 'deploy', '--config', 'wrangler.public.jsonc'])