import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildTsModules } from './helpers/build-ts.mjs'

const rootDir = resolve(import.meta.dirname, '..')
const serverEntry = resolve(rootDir, '.output', 'server', 'index.mjs')

if (!existsSync(serverEntry)) {
  console.error('[test:site] Missing .output/server/index.mjs. Please run `pnpm build` first.')
  process.exit(1)
}

console.log('[test:site] 1/2 Building pure TS modules with esbuild (no extra dependencies)...')
await buildTsModules()

console.log('[test:site] 2/2 Running persistent unit + production Nitro lifecycle tests...')
const result = spawnSync(process.execPath, [
  '--test',
  'tests/site-utils.test.mjs',
  'tests/site-path.test.mjs',
  'tests/mx-routes.test.mjs',
  'tests/nitro-lifecycle.test.mjs'
], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    // 强制测试进程不继承外部已设置的 MX_HOSTS，由 Nitro 生命周期测试自行在启动时注入
    NUXT_MX_HOSTS: '',
    NUXT_MX_ALLOWED_HOSTS: ''
  }
})

process.exit(result.status ?? 1)
