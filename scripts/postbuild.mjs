import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, cpSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import http from 'node:http'

const require = createRequire(import.meta.url)
const devalueEntry = require.resolve('devalue', { paths: [dirname(require.resolve('@nuxt/devalue'))] })
const { unflatten } = await import(pathToFileURL(devalueEntry).href)

const parseStrictRequestSiteContext = (html) => {
  const match = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!match) throw new Error('SSR HTML 缺少 __NUXT_DATA__ 序列化脚本')
  const payload = unflatten(JSON.parse(match[1]), {
    ShallowReactive: (value) => value,
    Reactive: (value) => value,
    Ref: (value) => value,
    Set: (value) => new Set(value),
    Map: (value) => new Map(value),
    NuxtError: (value) => value
  })
  const ctx = payload?.state?.['$srequest-site-context']
  if (!ctx || typeof ctx !== 'object') {
    throw new Error('__NUXT_DATA__ 缺少严格的 state["$srequest-site-context"]（不得回退 $ssite）')
  }
  const legacySite = payload?.state?.['$ssite']
  if (!legacySite || typeof legacySite !== 'object') {
    throw new Error('__NUXT_DATA__ 缺少 state["$ssite"]')
  }
  return { ctx, legacySite }
}

const stripNonVisibleHtml = (html) => html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
  .replace(/<!--[\s\S]*?-->/g, '')

const assertRealHomeSsrHtml = (html, expected, label) => {
  const { ctx, legacySite } = parseStrictRequestSiteContext(html)
  const checks = [
    ['siteCode', ctx.siteCode, expected.siteCode],
    ['siteId', ctx.siteId, expected.siteId],
    ['matchedBy', ctx.matchedBy, expected.matchedBy],
    ['requestBasePath', ctx.requestBasePath, expected.requestBasePath],
    ['logicalPath', ctx.logicalPath, '/'],
    ['language', ctx.language, expected.language],
    ['currency', ctx.currency, expected.currency],
    ['canonicalUrl', ctx.canonicalUrl, expected.canonicalUrl],
    ['$ssite.siteCode', legacySite.siteCode, expected.siteCode],
    ['$ssite.siteId', legacySite.siteId, expected.siteId],
    ['$ssite.language', legacySite.language, expected.language],
    ['$ssite.currency', legacySite.currency, expected.currency]
  ]
  for (const [field, actual, exp] of checks) {
    if (actual !== exp) {
      throw new Error(`${label} ${field} 期望 ${JSON.stringify(exp)}，实际 ${JSON.stringify(actual)}`)
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const actualTitle = titleMatch ? titleMatch[1].replace(/&amp;/g, '&').trim() : ''
  if (actualTitle !== expected.title) {
    throw new Error(`${label} <title> 期望 ${JSON.stringify(expected.title)}，实际 ${JSON.stringify(actualTitle)}`)
  }
  const canonicalMatch = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"[^>]*>/i)
    ?? html.match(/<link[^>]*href="([^"]+)"[^>]*rel="canonical"[^>]*>/i)
  if (canonicalMatch?.[1] !== expected.canonicalUrl) {
    throw new Error(`${label} canonical 期望 ${JSON.stringify(expected.canonicalUrl)}，实际 ${JSON.stringify(canonicalMatch?.[1] ?? null)}`)
  }

  const visible = stripNonVisibleHtml(html)
  if (!/<div\b[^>]*\bid="__nuxt"[^>]*>/i.test(visible)) {
    throw new Error(`${label} 缺少真实 #__nuxt 根节点`)
  }
  if (!/<div\b[^>]*\bclass="[^"]*\blayout-box\b[^"]*"[^>]*>/i.test(visible)) {
    throw new Error(`${label} 缺少公共布局 .layout-box`)
  }
  const mainMatch = visible.match(/<main\b[^>]*\bclass="[^"]*\bcontent-box\b[^"]*"[^>]*>([\s\S]*?)<\/main>/i)
  if (!mainMatch) {
    throw new Error(`${label} 缺少主内容区 <main class="content-box">`)
  }
  const mainText = mainMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
  if (!mainText) {
    throw new Error(`${label} 主内容区 <main> 未输出可见页面正文`)
  }
  if (visible.includes('data-testid="error-site-context"') || visible.includes('data-testid="site-context"')) {
    throw new Error(`${label} 命中了错误页或调试页而非真实首页`)
  }
  const footerContactMatch = visible.match(/<a\b[^>]*data-testid="footer-contact-us"[^>]*>/i)
  const footerHref = footerContactMatch?.[0]?.match(/\bhref="([^"]+)"/i)?.[1] ?? null
  if (footerHref !== expected.footerContactHref) {
    throw new Error(`${label} PC 页脚 footer-contact-us href 期望 ${JSON.stringify(expected.footerContactHref)}，实际 ${JSON.stringify(footerHref)}`)
  }
}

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

  const MAIN_HOME_TITLE = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
  const MX_HOME_TITLE = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'

  const cases = [
    {
      path: '/',
      host: 'www.medwish.com',
      status: 200,
      home: {
        siteCode: 'main',
        siteId: 0,
        matchedBy: 'main-host',
        requestBasePath: '',
        language: 'en',
        currency: 'USD',
        canonicalUrl: 'https://www.medwish.com/',
        title: MAIN_HOME_TITLE,
        footerContactHref: '/contact-us'
      }
    },
    {
      path: '/mx/',
      host: 'www.medwish.com',
      status: 200,
      home: {
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-path',
        requestBasePath: '/mx',
        language: 'es',
        currency: 'MXN',
        canonicalUrl: 'https://www.medwish.com/mx/',
        title: MX_HOME_TITLE,
        footerContactHref: '/mx/contact-us'
      }
    },
    {
      path: '/',
      host: 'mx.medwish.test',
      status: 200,
      home: {
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-host',
        requestBasePath: '',
        language: 'es',
        currency: 'MXN',
        canonicalUrl: 'https://www.medwish.com/mx/',
        title: MX_HOME_TITLE,
        footerContactHref: '/contact-us'
      }
    },
    { path: '/ssr-test', host: 'www.medwish.com', status: 200, includes: 'data-testid="site-context"' },
    { path: '/non-exist-page-test', host: 'www.medwish.com', status: 404 },
    { path: '/api/health', host: 'www.medwish.com', status: 200, json: true }
  ]

  for (const tc of cases) {
    const res = await httpRequest(port, tc.path, tc.host)
    if (res.status !== tc.status) {
      throw new Error(`GET ${tc.path} (${tc.host}) 期望 ${tc.status}，实际 ${res.status}：\n${res.body.slice(0, 600)}`)
    }
    if (tc.home) {
      assertRealHomeSsrHtml(res.body, tc.home, `GET ${tc.path} (${tc.host})`)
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
