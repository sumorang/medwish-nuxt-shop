/**
 * M3.4.1 独立验收 - C. Hydration 修复真实浏览器测试（headless Chrome CDP）
 * 验证：主站/MX子路径/MX独立域名 404、主站/MX 500 的 SSR HTML 与水合后 DOM 一致性、
 * Vue hydration warning、error-site-context 准确性、SPA 跳转错误页与恢复。
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'
import { resolve } from 'node:path'
import {
  findChrome,
  getBrowserVersion,
  launchBrowserSession,
  startHostProxy,
  captureSpaBaseline,
  assertSameDocumentSpa
} from '../../tests/helpers/cdp-browser.mjs'

const rootDir = resolve(import.meta.dirname, '..', '..')
const serverEntry = resolve(rootDir, '.output', 'server', 'index.mjs')

const MAIN = 'www.medwish.com'
const MX = 'mx.medwish.test'

let child
let port
let proxy
let browser
let nitroLogs = ''

const findFreePort = () => new Promise((res, rej) => {
  const srv = http.createServer()
  srv.once('error', rej)
  srv.listen(0, '127.0.0.1', () => {
    const p = srv.address().port
    srv.close(() => res(p))
  })
})

const fetchSsr = (path, host) => new Promise((res, rej) => {
  const req = http.request({ host: '127.0.0.1', port, path, headers: { host } }, (r) => {
    let body = ''
    r.setEncoding('utf8')
    r.on('data', (c) => { body += c })
    r.on('end', () => res({ status: r.statusCode, body }))
  })
  req.on('error', rej)
  req.end()
})

const decodeEntities = (s) => s
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const ssrTestid = (body, testid) => {
  const m = body.match(new RegExp(`data-testid="${testid}"[^>]*>([^<]*)<`))
  return m ? decodeEntities(m[1]) : null
}
const ssrH1 = (body) => {
  const m = body.match(/<h1[^>]*>([^<]*)<\/h1>/)
  return m ? decodeEntities(m[1]) : null
}

const NUXT_APP = `window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt`

const getHydrated = () => browser.evalInPage(`JSON.stringify({
  url: location.href,
  title: document.title,
  h1: document.querySelector('h1')?.textContent ?? null,
  ctx: document.querySelector('[data-testid="error-site-context"]')?.textContent ?? null,
  warnings: window.__vueWarnings ?? ['<missing __vueWarnings>']
})`).then(JSON.parse)

const assertNoHydrationWarning = (warnings, label) => {
  const hydration = warnings.filter((w) => /hydration|mismatch/i.test(w))
  assert.deepEqual(hydration, [], `${label} 存在 Hydration 告警：\n${hydration.join('\n')}`)
}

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
  child.stdout.on('data', (c) => { nitroLogs += c.toString() })
  child.stderr.on('data', (c) => { nitroLogs += c.toString() })
  const deadline = Date.now() + 15000
  for (;;) {
    if (child.exitCode !== null) throw new Error(`Nitro 提前退出：\n${nitroLogs}`)
    try {
      const r = await fetchSsr('/api/health', MAIN)
      if (r.status === 200) break
    } catch {}
    if (Date.now() > deadline) throw new Error('Nitro 启动超时')
    await new Promise((r) => setTimeout(r, 100))
  }

  const chromePath = findChrome()
  assert.ok(chromePath, '必须存在本机 Chrome/Edge')
  console.log(`  Browser: ${await getBrowserVersion(chromePath)}`)
  proxy = await startHostProxy(port)
  browser = await launchBrowserSession(chromePath)
}, { timeout: 60000 })

after(async () => {
  try { await browser?.close() } catch {}
  try { await proxy?.close() } catch {}
  if (child && child.exitCode === null) {
    child.kill('SIGKILL')
    await new Promise((r) => child.once('exit', r))
  }
})

/**
 * 通用用例：整页打开 URL，比对 SSR HTML 与水合后 DOM 的 h1 / error-site-context 一致性，
 * 校验期望上下文字段与零 Hydration 告警。
 */
const runErrorCase = async (label, url, host, path, expectedCtx, expectedH1) => {
  const ssr = await fetchSsr(path, host)
  const ssrCtx = ssrTestid(ssr.body, 'error-site-context')
  const ssrH1Text = ssrH1(ssr.body)
  assert.ok(ssrCtx, `${label} SSR HTML 缺少 error-site-context`)

  await browser.navigate(url)
  const hydrated = await getHydrated()

  // SSR 与水合后 DOM 一致性
  assert.equal(hydrated.ctx, ssrCtx, `${label} error-site-context 水合前后不一致`)
  assert.equal(hydrated.h1, ssrH1Text, `${label} h1 水合前后不一致`)
  assert.equal(hydrated.h1, expectedH1, `${label} h1 文案异常`)

  // 上下文准确性
  const ctx = JSON.parse(hydrated.ctx)
  for (const [key, value] of Object.entries(expectedCtx)) {
    assert.equal(ctx[key], value, `${label} ctx.${key} 期望 ${value} 实际 ${ctx[key]}（完整：${hydrated.ctx}）`)
  }

  assertNoHydrationWarning(hydrated.warnings, label)
  console.log(`  [OK] ${label} SSR=水合一致，ctx.siteCode=${ctx.siteCode} matchedBy=${ctx.matchedBy}`)
}

test('C-1 主站 404：SSR 与水合一致、上下文准确、零告警', async () => {
  await runErrorCase('主站404', `http://${MAIN}/acceptance-404-main`, MAIN, '/acceptance-404-main',
    { siteCode: 'main', siteId: 0, matchedBy: 'main-host', requestBasePath: '', logicalPath: '/acceptance-404-main', isTrustedHost: true },
    '404 - 页面不存在')
})

test('C-2 MX 子路径 404：SSR 与水合一致', async () => {
  await runErrorCase('MX子路径404', `http://${MAIN}/mx/acceptance-404-mx`, MAIN, '/mx/acceptance-404-mx',
    { siteCode: 'mx', siteId: 1, matchedBy: 'mx-path', requestBasePath: '/mx', logicalPath: '/acceptance-404-mx', isTrustedHost: true },
    '404 - 页面不存在')
})

test('C-3 MX 独立域名 404：SSR 与水合一致', async () => {
  await runErrorCase('MX独立域名404', `http://${MX}/acceptance-404-mxhost`, MX, '/acceptance-404-mxhost',
    { siteCode: 'mx', siteId: 1, matchedBy: 'mx-host', requestBasePath: '', logicalPath: '/acceptance-404-mxhost', isTrustedHost: true },
    '404 - 页面不存在')
})

test('C-4 主站 500：SSR 与水合一致、不泄露内部信息', async () => {
  await runErrorCase('主站500', `http://${MAIN}/ssr-error-test?boom=1`, MAIN, '/ssr-error-test?boom=1',
    { siteCode: 'main', siteId: 0, matchedBy: 'main-host', requestBasePath: '' },
    '500 - 服务器出现错误')
  const hydrated = await getHydrated()
  assert.equal(hydrated.title, '500 - Server Error | Medwish')
  const bodyText = await browser.evalInPage(`document.body.innerText`)
  assert.doesNotMatch(bodyText, /Controlled SSR/, '渲染文本不得包含测试错误消息')
})

test('C-5 MX 独立域名 500：上下文为 MX 且标题带 MX 后缀', async () => {
  await runErrorCase('MX独立域名500', `http://${MX}/ssr-error-test?boom=1`, MX, '/ssr-error-test?boom=1',
    { siteCode: 'mx', siteId: 1, matchedBy: 'mx-host', requestBasePath: '' },
    '500 - 服务器出现错误')
  const hydrated = await getHydrated()
  assert.equal(hydrated.title, '500 - Server Error | Medwish Mexico')
})

test('C-6 SPA 主站首页 → 不存在路由 → error.vue（无整页刷新）→ 点击返回恢复', async () => {
  await browser.navigate(`http://${MAIN}/`)
  const baseline = await captureSpaBaseline(browser, proxy)

  await browser.evalInPage(`(async () => { const app = ${NUXT_APP}; await app.$router.push('/acceptance-spa-404'); })()`)
  await browser.waitOrThrow(
    () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="error-site-context"]'))`),
    'SPA 错误页渲染'
  )
  await browser.waitTwoFrames()
  await assertSameDocumentSpa(browser, proxy, baseline, 'SPA 404 不得整页刷新')

  const hydrated = await getHydrated()
  const ctx = JSON.parse(hydrated.ctx)
  assert.equal(ctx.siteCode, 'main')
  assert.equal(hydrated.h1, '404 - 页面不存在')
  assertNoHydrationWarning(hydrated.warnings, 'SPA 主站404')

  // 点击 error.vue 的“返回站点首页”NuxtLink，应 SPA 恢复首页
  const baseline2 = await captureSpaBaseline(browser, proxy)
  await browser.evalInPage(`document.querySelector('.nav-links a').click()`)
  await browser.waitOrThrow(
    () => browser.evalInPage(`location.pathname === '/' && Boolean(document.querySelector('[data-testid="site-state"]'))`),
    '错误页恢复首页'
  )
  await browser.waitTwoFrames()
  await assertSameDocumentSpa(browser, proxy, baseline2, '错误页恢复首页不得整页刷新')
  const home = await browser.evalInPage(`JSON.stringify({
    state: document.querySelector('[data-testid="site-state"]')?.textContent,
    title: document.title
  })`).then(JSON.parse)
  const state = JSON.parse(home.state)
  assert.equal(state.siteCode, 'main')
  assert.match(home.title, /One-Stop Hospital Project Solutions/)
  console.log('  [OK] SPA 404 -> 恢复首页全程无整页刷新')
})

test('C-7 SPA MX 子路径首页 → MX 命名空间不存在路由 → error.vue 保持 MX 上下文', async () => {
  await browser.navigate(`http://${MAIN}/mx/`)
  const baseline = await captureSpaBaseline(browser, proxy)

  await browser.evalInPage(`(async () => { const app = ${NUXT_APP}; await app.$router.push('/mx/acceptance-spa-404'); })()`)
  await browser.waitOrThrow(
    () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="error-site-context"]'))`),
    'SPA MX 错误页渲染'
  )
  await browser.waitTwoFrames()
  await assertSameDocumentSpa(browser, proxy, baseline, 'SPA MX 404 不得整页刷新')

  const hydrated = await getHydrated()
  const ctx = JSON.parse(hydrated.ctx)
  assert.equal(ctx.siteCode, 'mx', `MX 子路径 SPA 404 不应串站：${hydrated.ctx}`)
  assert.equal(ctx.requestBasePath, '/mx')
  assert.equal(hydrated.title, '404 - Page Not Found | Medwish Mexico')
  assertNoHydrationWarning(hydrated.warnings, 'SPA MX 404')

  // 返回链接应指向 /mx/ 而非主站 /
  const homeHref = await browser.evalInPage(`document.querySelector('.nav-links a')?.getAttribute('href')`)
  assert.equal(homeHref, '/mx/', `MX 错误页返回链接应为 /mx/，实际 ${homeHref}`)
  console.log('  [OK] SPA MX 404 保持 MX 上下文，返回链接=/mx/')
})

test('C-8 SPA MX 独立域名：/ → 不存在路由保持 MX（requestBasePath=""）', async () => {
  await browser.navigate(`http://${MX}/`)
  const baseline = await captureSpaBaseline(browser, proxy)

  await browser.evalInPage(`(async () => { const app = ${NUXT_APP}; await app.$router.push('/acceptance-spa-404'); })()`)
  await browser.waitOrThrow(
    () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="error-site-context"]'))`),
    'SPA MX 独立域名错误页渲染'
  )
  await browser.waitTwoFrames()
  await assertSameDocumentSpa(browser, proxy, baseline, 'SPA MX 独立域名 404 不得整页刷新')

  const hydrated = await getHydrated()
  const ctx = JSON.parse(hydrated.ctx)
  assert.equal(ctx.siteCode, 'mx')
  assert.equal(ctx.requestBasePath, '', `MX 独立域名 SPA 404 requestBasePath 应为空：${hydrated.ctx}`)
  const homeHref = await browser.evalInPage(`document.querySelector('.nav-links a')?.getAttribute('href')`)
  assert.equal(homeHref, '/', `MX 独立域名错误页返回链接应为 /，实际 ${homeHref}`)
  assertNoHydrationWarning(hydrated.warnings, 'SPA MX 独立域名 404')
  console.log('  [OK] MX 独立域名 SPA 404 不误切主站')
})

test('C-9 全程 console 无 Hydration / Vue warn 残留', async () => {
  const all = await browser.evalInPage(`JSON.stringify(window.__vueWarnings ?? [])`).then(JSON.parse)
  const hydration = all.filter((w) => /hydration|mismatch/i.test(w))
  assert.deepEqual(hydration, [], `全程累计 Hydration 告警：\n${hydration.join('\n')}`)
  const pageErrors = browser.consoleErrors.filter((e) => /hydration|mismatch/i.test(e))
  assert.deepEqual(pageErrors, [], `CDP console 捕获 Hydration 错误：\n${pageErrors.join('\n')}`)
  console.log('  [OK] 全程零 Hydration 告警')
})
