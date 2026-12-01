// Збирає й публікує тестову версію (mynote-beta). Основний Worker mynote не змінюється.
import { spawnSync } from 'node:child_process'
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: true, env: { ...process.env, BETA: '1' } })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
run('npx', ['vite', 'build'])
run('npx', ['vite', 'build', '-c', 'vite.shared.config.ts'])
run('npx', ['wrangler', 'deploy', '--config', 'wrangler.beta.jsonc'])
