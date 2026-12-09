/**
 * 构建后验证脚本
 *
 * 检查 .output 服务端产物完整性，确保 SSR 可运行。
 * 不修改产物，仅输出验证结果（发现问题时以非零码退出，提醒检查）。
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const serverDir = join(__dirname, '..', '.output', 'server')

const checks = [
  ['server entry', join(serverDir, 'index.mjs')],
  ['renderer chunk', join(serverDir, 'chunks', 'routes', 'renderer.mjs')]
]

let ok = true
for (const [name, path] of checks) {
  if (existsSync(path)) {
    console.log(`[postbuild] OK: ${name}`)
  } else {
    console.error(`[postbuild] MISSING: ${name} -> ${path}`)
    ok = false
  }
}

if (!ok) {
  console.error('[postbuild] build artifact incomplete')
  process.exit(1)
}
console.log('[postbuild] artifact verified')
