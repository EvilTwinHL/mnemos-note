// Збірка веб-частини для вбудови в Windows-застосунок.
// Те саме, що `vite build`, але без папки dist/updates: там лежать інсталятори для автооновлення,
// у самому застосунку вони не потрібні (інакше кожна версія носила б у собі копію попередньої).
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'

const res = spawnSync('npx', ['vite', 'build'], { stdio: 'inherit', shell: true })
if (res.status !== 0) process.exit(res.status ?? 1)
rmSync('dist/updates', { recursive: true, force: true })
