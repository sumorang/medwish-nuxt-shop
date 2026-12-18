/**
 * M3.4.1 独立验收 - B. 多站点识别回归（HTTP 级，独立实现，不复用开发方断言）
 * 启动 .output 产物（prod + MX 独立域名 mx.medwish.test + 可控 500 测试路由），
 * 逐用例验证 Host × 路径组合的站点识别、Title、Canonical、noindex、重定向。
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'
import { resolve } from 'node:path'

const rootDir = resolve(import.meta.dirname, '..', '..')
const serverEntry = resolve(rootDir, '.output', 'server', 'index.mjs')

const MAIN = 'www.medwish.com'
const MX = 'mx.medwish.test'
const STAGING = 'staging.medwish.com'
const UNKNOWN = 'unknown.example.com'

let child
let port
let logs = ''

const findFreePort = () => new Promise((res, rej) => {
  const srv = http.createServer()
  srv.once('error', rej)
  srv.listen(0, '127.0.0.1', () => {
    const p = srv.address().port
    srv.close(() => res(p))
  })
})

const request = (path, host, { followRedirect = false, method = 'GET' } = {}) => new Promise((res, rej) => {
  const req = http.request({ host: '127.0.0.1', port, path, method, headers: { host } }, (r) => {
    let body = ''
    r.setEncoding('utf8')
    r.on('data', (c) => { body += c })
    r.on('end', () => {
      const out = { status: r.statusCode, headers: r.headers, body }
      if (followRedirect && out.status >= 300 && out.status < 400 && r.headers.location) {
        res(request(r.headers.location, host, { followRedirect }))
      } else res(out)
    })
  })
  req.on('error', rej)
  req.end()
})

const decodeEntities = (s) => s
  .replace(/&quot;/g, '"')
  .replace(/&#x27;|&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')
const pick = (body, re) => body.match(re)?.[1] ?? null
const getTitle = (body) => {
  const t = pick(body, /<title[^>]*>([^<]*)<\/title>/)
  return t === null ? null : decodeEntities(t)
}
const getCanonical = (body) => pick(body, /<link[^>]*rel="canonical"[^>]*href="([^"]*)"/)
  ?? pick(body, /<link[^>]*href="([^"]*)"[^>]*rel="canonical"/)
const getRobotsMeta = (body) => pick(body, /<meta[^>]*name="robots"[^>]*content="([^"]*)"/)
const getTestidJson = (body, testid) => {
  const m = body.match(new RegExp(`data-testid="${testid}"[^>]*>([^<]*)<`))
  if (!m) return null
  try { return JSON.parse(decodeEntities(m[1])) } catch { return { __raw: m[1] } }
}
/** 渲染 DOM 部分（不含 __NUXT_DATA__ 序列化负载），用于敏感信息泄露检查 */
const getRenderedHtml = (body) => body.split('<script type="application/json"')[0]

before(async () => {
  port = await findFreePort()
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.startsWith('NUXT_')) delete env[key]
  Object.assign(env, {
    PORT: String(port),
    HOST: '127.0.0.1',
    NODE_ENV: 'production',
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: MX,
    NUXT_SEO_TEST_ROUTES_ENABLED: 'true'
  })
  child = spawn(process.execPath, [serverEntry], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', (c) => { logs += c.toString() })
  child.stderr.on('data', (c) => { logs += c.toString() })
  const deadline = Date.now() + 15000
  for (;;) {
    if (child.exitCode !== null) throw new Error(`Nitro 提前退出：\n${logs}`)
    try {
      const r = await request('/api/health', MAIN)
      if (r.status === 200) break
    } catch {}
    if (Date.now() > deadline) throw new Error(`Nitro 启动超时：\n${logs}`)
    await new Promise((r) => setTimeout(r, 100))
  }
})

after(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGKILL')
    await new Promise((r) => child.once('exit', r))
  }
})

// ---------- 主站 Host ----------
test('B-1 主站 Host + / → 主站首页', async () => {
  const r = await request('/', MAIN)
  assert.equal(r.status, 200)
  assert.equal(getTitle(r.body), 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform')
  assert.equal(getCanonical(r.body), 'https://www.medwish.com/')
  assert.equal(getRobotsMeta(r.body), null, 'prod 主站可信 Host 不应有 robots noindex')
  assert.equal(r.headers['x-robots-tag'], undefined)
  const state = getTestidJson(r.body, 'site-state')
  assert.ok(state, '应含 data-testid=site-state')
  assert.equal(state.siteCode, 'main')
  assert.equal(state.siteId, 0)
})

test('B-2 主站 Host + /mx/ → MX 站点', async () => {
  const r = await request('/mx/', MAIN)
  assert.equal(r.status, 200)
  assert.equal(getTitle(r.body), 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture')
  assert.equal(getCanonical(r.body), 'https://www.medwish.com/mx/')
  const state = getTestidJson(r.body, 'site-state')
  assert.equal(state.siteCode, 'mx')
  assert.equal(state.siteId, 1)
})

test('B-3 主站 Host + /mx → 308 到 /mx/', async () => {
  const r = await request('/mx', MAIN)
  assert.equal(r.status, 308)
  assert.equal(r.headers.location, '/mx/')
})

test('B-3b 主站 Host + /mx?a=1 → 308 保留 query', async () => {
  const r = await request('/mx?a=1&b=2', MAIN)
  assert.equal(r.status, 308)
  assert.ok(r.headers.location.startsWith('/mx/'), `location=${r.headers.location}`)
  assert.ok(r.headers.location.includes('a=1'), `query 应保留：${r.headers.location}`)
})

// ---------- MX 独立 Host ----------
test('B-4 MX 独立 Host + / → MX 首页（不跳转）', async () => {
  const r = await request('/', MX)
  assert.equal(r.status, 200)
  assert.equal(getTitle(r.body), 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture')
  assert.equal(getCanonical(r.body), 'https://www.medwish.com/mx/')
  const state = getTestidJson(r.body, 'site-state')
  assert.equal(state.siteCode, 'mx')
  assert.equal(state.matchedBy, 'mx-host')
  assert.equal(state.requestBasePath, '')
  assert.equal(r.headers['x-robots-tag'], undefined, 'prod 可信 MX Host 不应输出 noindex')
})

test('B-5 MX 独立 Host + /mx/ → 仍 MX（Canonical 去重到 /mx/）', async () => {
  const r = await request('/mx/', MX)
  assert.equal(r.status, 200)
  assert.equal(getCanonical(r.body), 'https://www.medwish.com/mx/')
  const state = getTestidJson(r.body, 'site-state')
  assert.equal(state.siteCode, 'mx')
  assert.equal(state.matchedBy, 'mx-host')
})

test('B-5b MX 独立 Host + /mx → 独立域名入口绝不重定向', async () => {
  const r = await request('/mx', MX)
  assert.notEqual(r.status, 308, 'mx-host 命中时 /mx 不应 308 重定向')
  const state = getTestidJson(r.body, 'site-state')
  if (r.status === 200) assert.equal(state.siteCode, 'mx')
})

// ---------- 未知 Host ----------
test('B-6 未知 Host + / → 主站兜底 + noindex', async () => {
  const r = await request('/', UNKNOWN)
  assert.equal(r.status, 200)
  assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow')
  assert.match(getRobotsMeta(r.body) || '', /noindex/)
  const state = getTestidJson(r.body, 'site-state')
  assert.equal(state.siteCode, 'main')
  assert.equal(state.matchedBy, 'fallback')
  assert.equal(getCanonical(r.body), null, '未知 Host 不应输出 Canonical')
})

test('B-7 未知 Host + /mx/ → MX 站点但 noindex（不可信）', async () => {
  const r = await request('/mx/', UNKNOWN)
  assert.equal(r.status, 200)
  assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow')
  const state = getTestidJson(r.body, 'site-state')
  assert.equal(state.siteCode, 'mx')
  assert.equal(state.matchedBy, 'mx-path')
})

test('B-8 staging Host + / → noindex', async () => {
  const r = await request('/', STAGING)
  assert.equal(r.status, 200)
  assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow')
})

// ---------- 边界：/mxshop 相似前缀 ----------
test('B-9 主站 Host + /mxshop → 不识别为 MX（404 且主站上下文）', async () => {
  const r = await request('/mxshop', MAIN)
  assert.equal(r.status, 404)
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.ok(ctx, '错误页应含 error-site-context')
  assert.equal(ctx.siteCode, 'main', `/mxshop 不应识别为 MX：${JSON.stringify(ctx)}`)
})

// ---------- 404 上下文（HTTP 级，C 部分浏览器复核） ----------
test('B-10 主站 404 error-site-context 准确', async () => {
  const r = await request('/no-such-page-acceptance', MAIN)
  assert.equal(r.status, 404)
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.equal(ctx.siteCode, 'main')
  assert.equal(ctx.matchedBy, 'main-host')
  assert.equal(ctx.logicalPath, '/no-such-page-acceptance')
  assert.match(getRobotsMeta(r.body) || '', /noindex/)
  assert.equal(getCanonical(r.body), null, '404 不输出 Canonical')
  assert.equal(getTitle(r.body), '404 - Page Not Found | Medwish')
})

test('B-11 MX 子路径 404 error-site-context 准确', async () => {
  const r = await request('/mx/no-such-page-acceptance', MAIN)
  assert.equal(r.status, 404)
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.equal(ctx.siteCode, 'mx')
  assert.equal(ctx.matchedBy, 'mx-path')
  assert.equal(ctx.requestBasePath, '/mx')
  assert.equal(ctx.logicalPath, '/no-such-page-acceptance')
  assert.equal(getTitle(r.body), '404 - Page Not Found | Medwish Mexico')
})

test('B-12 MX 独立域名 404 error-site-context 准确', async () => {
  const r = await request('/no-such-page-acceptance', MX)
  assert.equal(r.status, 404)
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.equal(ctx.siteCode, 'mx')
  assert.equal(ctx.matchedBy, 'mx-host')
  assert.equal(ctx.requestBasePath, '')
  assert.equal(getTitle(r.body), '404 - Page Not Found | Medwish Mexico')
})

// ---------- 500 ----------
test('B-13 主站 500：真实 HTTP 500 且渲染 DOM 不泄露内部信息', async () => {
  const r = await request('/ssr-error-test?boom=1', MAIN)
  assert.equal(r.status, 500)
  assert.equal(getTitle(r.body), '500 - Server Error | Medwish')
  const rendered = getRenderedHtml(r.body)
  assert.doesNotMatch(rendered, /Controlled SSR test failure/, '渲染 DOM 不得输出 error.message')
  assert.doesNotMatch(rendered, /Controlled SSR Test Error/, '渲染 DOM 不得输出 statusMessage')
  assert.doesNotMatch(r.body, /\bat\s+[\w.]+\s+\((?:file:)?[A-Za-z]:[\\/]/, '不得泄露服务器文件路径堆栈')
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.equal(ctx.siteCode, 'main')
  // 记录：__NUXT_DATA__ 序列化负载包含 error.message（Nuxt 水合标准行为，此处为固定常量）
  console.log(`  [记录] __NUXT_DATA__ 含 error.message: ${r.body.includes('Controlled SSR test failure')}`)
})

test('B-14 MX 独立域名 500：站点上下文为 MX', async () => {
  const r = await request('/ssr-error-test?boom=1', MX)
  assert.equal(r.status, 500)
  assert.equal(getTitle(r.body), '500 - Server Error | Medwish Mexico')
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.equal(ctx.siteCode, 'mx')
})

test('B-14b MX 子路径 /mx/ssr-error-test：非克隆测试路由应 404 且 MX 上下文', async () => {
  const r = await request('/mx/ssr-error-test?boom=1', MAIN)
  assert.equal(r.status, 404, '纯测试路由不克隆为 MX 子路径，应 404')
  const ctx = getTestidJson(r.body, 'error-site-context')
  assert.equal(ctx.siteCode, 'mx')
  assert.equal(ctx.requestBasePath, '/mx')
})

// ---------- 伪造 X-Forwarded-Host ----------
test('B-15 伪造 X-Forwarded-Host 不影响站点识别', async () => {
  const r = await new Promise((res, rej) => {
    const req = http.request({
      host: '127.0.0.1', port, path: '/',
      headers: { host: MAIN, 'x-forwarded-host': MX }
    }, (r2) => {
      let body = ''
      r2.on('data', (c) => { body += c })
      r2.on('end', () => res({ status: r2.statusCode, body }))
    })
    req.on('error', rej)
    req.end()
  })
  assert.equal(r.status, 200)
  const state = getTestidJson(r.body, 'site-state')
  assert.equal(state.siteCode, 'main')
  assert.equal(getCanonical(r.body), 'https://www.medwish.com/')
})

// ---------- 混合并发串站（独立复核） ----------
test('B-16 混合并发 60 请求零串站', async () => {
  const cases = [
    { path: '/', host: MAIN, expect: 'main' },
    { path: '/mx/', host: MAIN, expect: 'mx' },
    { path: '/', host: MX, expect: 'mx' },
    { path: '/', host: UNKNOWN, expect: 'main' },
    { path: '/ssr-test', host: MAIN, expect: 'main' },
    { path: '/ssr-test', host: MX, expect: 'mx' }
  ]
  const jobs = []
  for (let i = 0; i < 60; i++) jobs.push({ ...cases[i % cases.length], seq: i })
  const results = await Promise.all(jobs.map(async (c) => {
    const r = await request(c.path, c.host)
    const state = getTestidJson(r.body, 'site-state') ?? getTestidJson(r.body, 'site-context')
    return { ...c, status: r.status, actual: state?.siteCode }
  }))
  for (const r of results) {
    assert.equal(r.status, 200, `#${r.seq} ${r.host}${r.path} 状态异常`)
    assert.equal(r.actual, r.expect, `#${r.seq} ${r.host}${r.path} 串站：期望 ${r.expect} 实际 ${r.actual}`)
  }
})
