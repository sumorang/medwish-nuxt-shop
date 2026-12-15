import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import http from 'node:http'

const rootDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const serverDir = join(rootDir, '.output', 'server')
const serverEntry = join(serverDir, 'index.mjs')

const requiredFiles = [
  serverEntry,
  join(serverDir, 'chunks', 'routes', 'renderer.mjs')
]

let failed = false
for (const file of requiredFiles) {
  if (!existsSync(file)) {
    console.error(`[postbuild] MISSING: ${file}`)
    failed = true
  } else {
    console.log(`[postbuild] OK: ${file.replace(rootDir + '\\', '').replace(rootDir + '/', '')}`)
  }
}

if (failed) process.exit(1)

/**
 * 静态扫描 .output/server 内所有 JS/MJS/CJS：
 * 1. 禁止残留 Windows 构建机绝对路径（file://D:/、file://C:/、D:/git、C:/Users 等）
 * 2. 禁止真实 ESM import / export ... from / import() 引用非 node: 裸包或外部绝对路径（JSDoc 注释内的示例除外）
 */
const stripComments = (code) => {
  // 保留字符串与模板字面量，去除块注释与行注释（构建产物中的 JSDoc 可能含示例 import）
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1')
}

const BUILD_PATH_RE = /file:\/\/[A-Za-z]:\/|[A-Za-z]:[\\/](?:git|Users|workspaces|projects)[\\/]/i
const violations = []

const collectFiles = (dir) => {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...collectFiles(full))
    else if (/\.(mjs|js|cjs)$/.test(entry)) out.push(full)
  }
  return out
}

for (const file of collectFiles(serverDir)) {
  const raw = readFileSync(file, 'utf8')
  const rel = file.replace(serverDir, '').replace(/^[\\/]/, '')
  if (BUILD_PATH_RE.test(raw)) {
    violations.push(`${rel}: 包含构建机绝对路径 (${raw.match(BUILD_PATH_RE)?.[0]})`)
  }
  const code = stripComments(raw)
  // 检查顶层静态 import / export ... from / 副作用 import
  for (const match of code.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    const spec = match[1]
    if (spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../')) continue
    violations.push(`${rel}: 存在未内联的外部导入 "${spec}"`)
  }
  // 检查动态 import('...')（排除 Vite SSR 模块 runner 内部占位符 ${ssrRuntimeModuleName}）
  for (const match of code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = match[1]
    if (spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../')) continue
    violations.push(`${rel}: 存在未内联的动态导入 "${spec}"`)
  }
}

if (violations.length > 0) {
  console.error('[postbuild] 构建产物自包含扫描失败：')
  for (const v of violations) console.error(`  - ${v}`)
  process.exit(1)
}
console.log('[postbuild] OK: 静态扫描通过（无构建机绝对路径、无未内联外部依赖）')

/**
 * 隔离运行测试：将 .output 复制到系统临时目录（脱离项目根目录与 node_modules），
 * 以净化后的环境启动 Nitro，实际发起 HTTP 请求验证 SSR 页面与 API。
 */
const httpRequest = (port, path, host = 'www.medwish.com') => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path, method: 'GET', headers: { host } }, (res) => {
    let body = ''
    res.setEncoding('utf8')
    res.on('data', (chunk) => { body += chunk })
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
  })
  req.on('error', reject)
  req.end()
})

const findFreePort = () => new Promise((resolve, reject) => {
  const srv = http.createServer()
  srv.once('error', reject)
  srv.listen(0, '127.0.0.1', () => {
    const port = srv.address().port
    srv.close(() => resolve(port))
  })
})

const waitForServer = async (port, child) => {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Nitro 提前退出，exitCode=${child.exitCode}`)
    try {
      const res = await httpRequest(port, '/api/health')
      if (res.status === 200) return
    } catch {}
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Nitro 启动超时（15s）')
}

const isoDir = mkdtempSync(join(tmpdir(), 'medwish-postbuild-'))
const isoOutput = join(isoDir, '.output')
let child
let logs = ''
try {
  cpSync(join(rootDir, '.output'), isoOutput, { recursive: true })
  const port = await findFreePort()
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.startsWith('NUXT_')) delete env[key]
  }
  Object.assign(env, {
    PORT: String(port),
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })

  child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: join(isoOutput),
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  child.stdout.on('data', (c) => { logs += c.toString() })
  child.stderr.on('data', (c) => { logs += c.toString() })

  await waitForServer(port, child)

  const cases = [
    { path: '/', host: 'www.medwish.com', status: 200, includes: 'data-testid="site-state"' },
    { path: '/mx/', host: 'www.medwish.com', status: 200, includes: 'data-testid="site-state"' },
    { path: '/', host: 'mx.medwish.test', status: 200, includes: 'data-testid="site-state"' },
    { path: '/ssr-test', host: 'www.medwish.com', status: 200, includes: 'data-testid="site-context"' },
    { path: '/non-exist-page-test', host: 'www.medwish.com', status: 404 },
    { path: '/api/health', host: 'www.medwish.com', status: 200, json: true }
  ]

  for (const tc of cases) {
    const res = await httpRequest(port, tc.path, tc.host)
    if (res.status !== tc.status) {
      throw new Error(`GET ${tc.path} (${tc.host}) 期望 ${tc.status}，实际 ${res.status}：\n${res.body.slice(0, 600)}`)
    }
    if (tc.includes && !res.body.includes(tc.includes)) {
      throw new Error(`GET ${tc.path} (${tc.host}) SSR HTML 缺少 ${tc.includes}`)
    }
    if (tc.json) {
      const data = JSON.parse(res.body)
      if (data.status !== 'ok') throw new Error(`GET ${tc.path} 健康检查异常：${res.body}`)
    }
    console.log(`[postbuild] OK: 隔离环境 GET ${tc.path} (${tc.host}) -> ${res.status}`)
  }

  if (/ERR_MODULE_NOT_FOUND|Cannot find package|Cannot find module/.test(logs)) {
    throw new Error(`运行日志中存在模块解析错误：\n${logs}`)
  }
  console.log('[postbuild] artifact verified (isolated SSR runtime passed)')
} catch (error) {
  console.error(`[postbuild] 隔离运行验证失败：${error.message}`)
  if (logs) console.error(`[postbuild] Nitro logs:\n${logs}`)
  process.exitCode = 1
} finally {
  if (child && child.exitCode === null) {
    child.kill('SIGKILL')
    await new Promise((r) => child.once('exit', r))
  }
  rmSync(isoDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
}
