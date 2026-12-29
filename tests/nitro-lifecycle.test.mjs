import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { extractTestId, httpRequest, startNitroServer } from './helpers/http.mjs'

const require = createRequire(import.meta.url)
const devalueEntry = require.resolve('devalue', { paths: [dirname(require.resolve('@nuxt/devalue'))] })
const { unflatten } = await import(pathToFileURL(devalueEntry).href)

const MAIN_HOST = { host: 'www.medwish.com' }
const MX_HOST = { host: 'mx.medwish.test' }
const MAIN_HOME_TITLE = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
const MX_HOME_TITLE = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'

const stripHtmlComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '')

const parseTagAttrs = (attrText) => {
  const attrs = Object.create(null)
  const re = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const m of attrText.matchAll(re)) {
    const name = m[1].toLowerCase()
    const val = m[2] ?? m[3] ?? m[4] ?? ''
    if (!(name in attrs)) attrs[name] = val
  }
  return attrs
}

const hasHtmlClass = (attrs, className) => {
  if (typeof attrs.class !== 'string' || !attrs.class) return false
  return attrs.class.trim().split(/[\t\n\f\r ]+/).includes(className)
}

const FORBIDDEN_HOME_TESTIDS = new Set([
  'error-site-context',
  'site-context',
  'site-only-state',
  'site-only-env',
  'site-only-home',
  'site-only-ssr'
])

const parseStrictSitePayload = (html) => {
  const noComments = stripHtmlComments(html)
  let payloadRaw = null
  for (const m of noComments.matchAll(/<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = parseTagAttrs(m[1])
    if (attrs.id === '__NUXT_DATA__') {
      payloadRaw = m[2]
      break
    }
  }
  assert.ok(payloadRaw !== null, 'SSR HTML must contain real <script id="__NUXT_DATA__"> script')
  const payload = unflatten(JSON.parse(payloadRaw), {
    ShallowReactive: (value) => value,
    Reactive: (value) => value,
    Ref: (value) => value,
    Set: (value) => new Set(value),
    Map: (value) => new Map(value),
    NuxtError: (value) => value
  })
  const ctx = payload?.state?.['$srequest-site-context']
  assert.ok(ctx && typeof ctx === 'object', '__NUXT_DATA__ must contain state["$srequest-site-context"] (no $ssite fallback)')
  const legacySite = payload?.state?.['$ssite']
  assert.ok(legacySite && typeof legacySite === 'object', '__NUXT_DATA__ must contain state["$ssite"]')
  return { ctx, legacySite }
}

const extractStrictSiteState = (html) => parseStrictSitePayload(html).ctx

const extractCleanHead = (noComments) => {
  const headMatch = noComments.match(/<head\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/head>/i)
  if (!headMatch) return null
  return headMatch[1]
    .replace(/<script\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style>/gi, '')
}

const extractVisibleBody = (noComments) => {
  const bodyMatch = noComments.match(/<body\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/body>/i)
  const rawBody = bodyMatch
    ? bodyMatch[1]
    : noComments.replace(/<head\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/head>/gi, '')
  return rawBody
    .replace(/<script\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style>/gi, '')
}

const extractCanonicalHref = (headClean) => {
  for (const m of headClean.matchAll(/<link\b((?:"[^"]*"|'[^']*'|[^>"'])*)\/?\s*>/gi)) {
    const attrs = parseTagAttrs(m[1])
    if (typeof attrs.rel === 'string' && attrs.rel.toLowerCase().trim().split(/[\t\n\f\r ]+/).includes('canonical')) {
      return typeof attrs.href === 'string' ? attrs.href : null
    }
  }
  return null
}

const extractTitleText = (headClean) => {
  const match = headClean.match(/<title\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/title>/i)
  return match ? match[1].replace(/&amp;/g, '&').trim() : ''
}

const waitFor = async (fn, timeoutMs = 5000) => {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    last = await fn()
    if (last) return last
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return last
}

const assertRealHomeSsr = (html, expected) => {
  assert.equal(typeof expected.requestBasePath, 'string', 'expected.requestBasePath must be provided as string')
  assert.equal(typeof expected.basePath, 'string', 'expected.basePath must be provided as string')
  assert.equal(typeof expected.legacyBasePath, 'string', 'expected.legacyBasePath must be provided as string')
  const { ctx, legacySite } = parseStrictSitePayload(html)
  assert.equal(ctx.siteCode, expected.siteCode, 'request-site-context.siteCode')
  assert.equal(ctx.siteId, expected.siteId, 'request-site-context.siteId')
  assert.equal(ctx.logicalPath, '/', 'request-site-context.logicalPath')
  assert.equal(ctx.requestBasePath, expected.requestBasePath, 'request-site-context.requestBasePath')
  assert.equal(ctx.basePath, expected.basePath, 'request-site-context.basePath')
  if (expected.matchedBy !== undefined) assert.equal(ctx.matchedBy, expected.matchedBy, 'request-site-context.matchedBy')
  if (expected.language !== undefined) assert.equal(ctx.language, expected.language, 'request-site-context.language')
  if (expected.currency !== undefined) assert.equal(ctx.currency, expected.currency, 'request-site-context.currency')

  const noComments = stripHtmlComments(html)
  const headClean = extractCleanHead(noComments)
  assert.ok(headClean !== null, 'SSR HTML must contain real <head> block')
  if (expected.canonicalUrl !== undefined) {
    assert.equal(ctx.canonicalUrl, expected.canonicalUrl, 'request-site-context.canonicalUrl')
    assert.equal(extractCanonicalHref(headClean), expected.canonicalUrl, '<link rel="canonical">')
  }
  if (expected.title !== undefined) {
    assert.equal(extractTitleText(headClean), expected.title, '<title>')
  }

  // 验证 $ssite 与 $srequest-site-context 同步（含独立 basePath 字段）
  assert.equal(legacySite.siteCode, expected.siteCode, '$ssite.siteCode')
  assert.equal(legacySite.siteId, expected.siteId, '$ssite.siteId')
  assert.equal(legacySite.basePath, expected.legacyBasePath, '$ssite.basePath')
  if (expected.language !== undefined) assert.equal(legacySite.language, expected.language, '$ssite.language')
  if (expected.currency !== undefined) assert.equal(legacySite.currency, expected.currency, '$ssite.currency')

  const visible = extractVisibleBody(noComments)
  let hasNuxtRoot = false
  let hasLayoutBox = false
  let footerHref = null
  for (const m of visible.matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)\/?\s*>/gi)) {
    const tag = m[1].toLowerCase()
    const attrs = parseTagAttrs(m[2])
    if (attrs.id === '__nuxt') hasNuxtRoot = true
    if (hasHtmlClass(attrs, 'layout-box')) hasLayoutBox = true
    if (typeof attrs['data-testid'] === 'string' && FORBIDDEN_HOME_TESTIDS.has(attrs['data-testid'])) {
      assert.fail(`Home must not render error/debug page marker data-testid="${attrs['data-testid']}"`)
    }
    if (tag === 'a' && attrs['data-testid'] === 'footer-contact-us' && footerHref === null) {
      footerHref = typeof attrs.href === 'string' ? attrs.href : null
    }
  }
  assert.ok(hasNuxtRoot, 'SSR HTML must contain real id="__nuxt" root element')
  assert.ok(hasLayoutBox, 'SSR HTML must contain real layout-box class')
  let mainInner = null
  for (const m of visible.matchAll(/<main\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/main>/gi)) {
    const attrs = parseTagAttrs(m[1])
    if (hasHtmlClass(attrs, 'content-box')) {
      mainInner = m[2]
      break
    }
  }
  assert.ok(mainInner !== null, 'SSR HTML must contain real <main class="content-box">')
  const mainText = mainInner.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()
  assert.ok(mainText.length > 0, '<main class="content-box"> must render non-empty home content')
  assert.doesNotMatch(visible, /Medwish 墨西哥站（Nuxt SSR 基础框架）/, 'Must not contain removed hardcoded pages/mx/index.vue copy')
  if (expected.footerContactHref !== undefined) {
    assert.equal(footerHref, expected.footerContactHref, 'PC footer-contact-us href')
  }
  return { ctx, legacySite, visible }
}

const isClickTransitionReady = (state, expected) => {
  if (!state || !state.ctx || !state.legacySite) return false
  if (state.pathname !== expected.pathname) return false
  if (state.routeName !== expected.routeName) return false
  if (state.canonical !== expected.canonical) return false
  if (state.ctx.siteCode !== expected.siteCode) return false
  if (state.ctx.matchedBy !== expected.matchedBy) return false
  if (state.ctx.requestBasePath !== expected.requestBasePath) return false
  if (state.ctx.basePath !== expected.basePath) return false
  if (state.ctx.logicalPath !== expected.logicalPath) return false
  if (state.legacySite.basePath !== expected.legacyBasePath) return false
  if (expected.expectContactPage) {
    if (!state.hasContactPage) return false
  } else {
    if (state.hasContactPage || !state.homeMainText) return false
  }
  return true
}

const assertSyncedSite = (state, expected, label) => {
  assert.ok(state.ctx, `${label}: $srequest-site-context must exist`)
  assert.ok(state.legacySite, `${label}: $ssite must exist`)
  if (expected.pathname !== undefined) assert.equal(state.pathname, expected.pathname, `${label}: pathname`)
  if (expected.routeName !== undefined) assert.equal(state.routeName, expected.routeName, `${label}: routeName`)
  assert.equal(state.ctx.siteCode, expected.siteCode, `${label}: ctx.siteCode`)
  assert.equal(state.ctx.siteId, expected.siteId, `${label}: ctx.siteId`)
  assert.equal(state.ctx.matchedBy, expected.matchedBy, `${label}: ctx.matchedBy`)
  assert.equal(state.ctx.requestBasePath, expected.requestBasePath, `${label}: ctx.requestBasePath`)
  assert.equal(state.ctx.basePath, expected.basePath, `${label}: ctx.basePath`)
  assert.equal(state.ctx.logicalPath, expected.logicalPath, `${label}: ctx.logicalPath`)
  assert.equal(state.ctx.language, expected.language, `${label}: ctx.language`)
  assert.equal(state.ctx.currency, expected.currency, `${label}: ctx.currency`)
  assert.equal(state.legacySite.siteCode, expected.siteCode, `${label}: $ssite.siteCode`)
  assert.equal(state.legacySite.language, expected.language, `${label}: $ssite.language`)
  assert.equal(state.legacySite.currency, expected.currency, `${label}: $ssite.currency`)
  assert.equal(state.legacySite.basePath, expected.legacyBasePath, `${label}: $ssite.basePath`)
  if (expected.canonical !== undefined) assert.equal(state.canonical, expected.canonical, `${label}: canonical`)
  if (expected.expectContactPage !== undefined) {
    assert.equal(state.hasContactPage, expected.expectContactPage, `${label}: contact page visibility`)
    if (!expected.expectContactPage) {
      assert.ok(typeof state.homeMainText === 'string' && state.homeMainText.length > 0, `${label}: home main content must be visible`)
    }
  }
  if (expected.footerContactHref !== undefined) {
    assert.equal(state.footerVisible, true, `${label}: PC footer must be visible`)
    assert.equal(state.footerContactHref, expected.footerContactHref, `${label}: footer-contact-us href`)
  }
}

test('真实生产构建产物 Nitro 生命周期：启动后注入 NUXT_MX_HOSTS 生效，无需重新 build', { timeout: 60000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before `pnpm test:site`.')

  const server = await startNitroServer({
    NUXT_SITE_ENV: 'prod',
    // 构建完成后，仅在启动 Nitro 时注入本地测试 MX Host（.test 不进入生产静态白名单）
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(async () => server.stop())

  await t.test('NUXT_MX_HOSTS 仅在启动时注入：未注入的进程不识别 mx.medwish.test', async (st) => {
    const plainServer = await startNitroServer({ NUXT_SITE_ENV: 'prod' })
    st.after(async () => plainServer.stop())
    const res = await httpRequest(plainServer.port, '/', MX_HOST)
    assert.equal(res.status, 200)
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
    const ctx = extractStrictSiteState(res.body)
    assert.equal(ctx.siteCode, 'main')
    assert.equal(ctx.matchedBy, 'fallback')
    assert.equal(ctx.isTrustedHost, false)
  })

  await t.test('主站 Host + "/" 返回主站首页（200，无 noindex）', async () => {
    const res = await httpRequest(server.port, '/', MAIN_HOST)
    assert.equal(res.status, 200)
    assert.equal(res.headers['x-robots-tag'], undefined)
    assertRealHomeSsr(res.body, {
      siteCode: 'main',
      siteId: 0,
      matchedBy: 'main-host',
      requestBasePath: '',
      basePath: '',
      legacyBasePath: '',
      language: 'en',
      currency: 'USD',
      canonicalUrl: 'https://www.medwish.com/',
      title: MAIN_HOME_TITLE,
      footerContactHref: '/contact-us'
    })
  })

  await t.test('主站 Host + "/mx/" 命中同一首页源码（MX 上下文）', async () => {
    const res = await httpRequest(server.port, '/mx/', MAIN_HOST)
    assert.equal(res.status, 200)
    assertRealHomeSsr(res.body, {
      siteCode: 'mx',
      siteId: 1,
      matchedBy: 'mx-path',
      requestBasePath: '/mx',
      basePath: '/mx',
      legacyBasePath: '/mx',
      language: 'es',
      currency: 'MXN',
      canonicalUrl: 'https://www.medwish.com/mx/',
      title: MX_HOME_TITLE,
      footerContactHref: '/mx/contact-us'
    })
  })

  await t.test('MX 独立域名 Host + "/" 直接命中 MX 首页（200，不跳转，requestBasePath=""）', async () => {
    const res = await httpRequest(server.port, '/', MX_HOST)
    assert.equal(res.status, 200)
    assert.equal(res.headers.location, undefined)
    assert.equal(res.headers['x-robots-tag'], undefined)
    const { visible } = assertRealHomeSsr(res.body, {
      siteCode: 'mx',
      siteId: 1,
      matchedBy: 'mx-host',
      requestBasePath: '',
      basePath: '',
      legacyBasePath: '',
      language: 'es',
      currency: 'MXN',
      canonicalUrl: 'https://www.medwish.com/mx/',
      title: MX_HOME_TITLE,
      footerContactHref: '/contact-us'
    })
    assert.doesNotMatch(visible, /href="\/mx\/contact-us"/)

    // 另核对调试页 /site-only 在 MX 独立域名下的调试链接未误加 /mx
    const siteOnlyRes = await httpRequest(server.port, '/site-only', MX_HOST)
    assert.equal(siteOnlyRes.status, 200)
    assert.match(siteOnlyRes.body, /data-testid="site-only-ssr"[^>]*href="\/ssr-test"|href="\/ssr-test"[^>]*data-testid="site-only-ssr"/)
    assert.doesNotMatch(siteOnlyRes.body, /href="\/mx\/ssr-test"/)
  })

  await t.test('主站 "/mx"（带 query）308 重定向到 "/mx/" 且保留 query', async () => {
    const res = await httpRequest(server.port, '/mx?utm_source=test', MAIN_HOST)
    assert.equal(res.status, 308)
    assert.equal(res.headers.location, '/mx/?utm_source=test')
    assert.equal(res.headers['x-robots-tag'], undefined)
  })

  await t.test('主站 "/mx/index" 命中 MX 首页 alias（200）', async () => {
    const res = await httpRequest(server.port, '/mx/index', MAIN_HOST)
    assert.equal(res.status, 200)
    assertRealHomeSsr(res.body, {
      siteCode: 'mx',
      siteId: 1,
      matchedBy: 'mx-path',
      requestBasePath: '/mx',
      basePath: '/mx',
      legacyBasePath: '/mx',
      language: 'es',
      currency: 'MXN',
      canonicalUrl: 'https://www.medwish.com/mx/',
      title: MX_HOME_TITLE,
      footerContactHref: '/mx/contact-us'
    })
  })

  await t.test('主站 "/index" 命中主站首页 alias（200）', async () => {
    const res = await httpRequest(server.port, '/index', MAIN_HOST)
    assert.equal(res.status, 200)
    assertRealHomeSsr(res.body, {
      siteCode: 'main',
      siteId: 0,
      matchedBy: 'main-host',
      requestBasePath: '',
      basePath: '',
      legacyBasePath: '',
      language: 'en',
      currency: 'USD',
      canonicalUrl: 'https://www.medwish.com/',
      title: MAIN_HOME_TITLE,
      footerContactHref: '/contact-us'
    })
  })

  await t.test('未知 Host 与 staging Host 输出 noindex，伪造 X-Forwarded-Host 不生效', async () => {
    const unknown = await httpRequest(server.port, '/', { host: 'unknown.example.com' })
    assert.equal(unknown.status, 200)
    assert.equal(unknown.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractStrictSiteState(unknown.body).siteCode, 'main')

    const unknownMx = await httpRequest(server.port, '/mx/', { host: 'unknown.example.com' })
    assert.equal(unknownMx.status, 200)
    assert.equal(unknownMx.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractStrictSiteState(unknownMx.body).siteCode, 'mx')

    const staging = await httpRequest(server.port, '/', { host: 'staging.medwish.com' })
    assert.equal(staging.headers['x-robots-tag'], 'noindex, nofollow')

    const spoofed = await httpRequest(server.port, '/', {
      host: 'www.medwish.com',
      'x-forwarded-host': 'mx.medwish.test'
    })
    assert.equal(spoofed.status, 200)
    assert.equal(extractStrictSiteState(spoofed.body).siteCode, 'main')

    const spoofedRedirect = await httpRequest(server.port, '/mx', {
      host: 'www.medwish.com',
      'x-forwarded-host': 'mx.medwish.test'
    })
    assert.equal(spoofedRedirect.status, 308)
  })

  await t.test('API 与静态/裸根路径不输出 noindex，/mxshop 不误判为 MX', async () => {
    const api = await httpRequest(server.port, '/api/health', { host: 'unknown.example.com' })
    assert.equal(api.status, 200)
    assert.equal(api.headers['x-robots-tag'], undefined)
    assert.equal(JSON.parse(api.body).status, 'ok')

    for (const path of ['/api', '/dev-api', '/_nuxt', '/favicon.ico', '/robots.txt']) {
      const res = await httpRequest(server.port, path, { host: 'unknown.example.com' })
      assert.equal(res.headers['x-robots-tag'], undefined, `${path} must not have X-Robots-Tag`)
      assert.notEqual(res.status, 308)
    }

    const mxshop = await httpRequest(server.port, '/mxshop', MAIN_HOST)
    assert.equal(mxshop.status, 404)
    assert.equal(mxshop.headers['x-robots-tag'], undefined)
    const errorCtx = JSON.parse(extractTestId(mxshop.body, 'error-site-context'))
    assert.equal(errorCtx.siteCode, 'main')
    assert.equal(errorCtx.matchedBy, 'main-host')
    assert.equal(errorCtx.logicalPath, '/mxshop')
  })

  await t.test('404 页面：主站与 MX 独立域名均保留各自站点上下文', async () => {
    const main404 = await httpRequest(server.port, '/non-exist-page-test', MAIN_HOST)
    assert.equal(main404.status, 404)
    const mainCtx = JSON.parse(extractTestId(main404.body, 'error-site-context'))
    assert.equal(mainCtx.siteCode, 'main')
    assert.equal(mainCtx.logicalPath, '/non-exist-page-test')
    assert.equal(mainCtx.canonicalUrl, 'https://www.medwish.com/non-exist-page-test')

    const mx404 = await httpRequest(server.port, '/non-exist-page-test', MX_HOST)
    assert.equal(mx404.status, 404)
    const mxCtx = JSON.parse(extractTestId(mx404.body, 'error-site-context'))
    assert.equal(mxCtx.siteCode, 'mx')
    assert.equal(mxCtx.logicalPath, '/non-exist-page-test')
    assert.equal(mxCtx.canonicalUrl, 'https://www.medwish.com/mx/non-exist-page-test')
  })

  await t.test('SSR 测试页 /ssr-test（未克隆）在 MX 独立域名下仍按请求识别 MX', async () => {
    const res = await httpRequest(server.port, '/ssr-test', MX_HOST)
    assert.equal(res.status, 200)
    const ctx = JSON.parse(extractTestId(res.body, 'site-context'))
    assert.equal(ctx.siteCode, 'mx')
    assert.equal(ctx.matchedBy, 'mx-host')
  })

  await t.test('40 路主站 / MX 子路径 / MX 独立域名 / 未知 Host 混合并发请求零串站', async () => {
    const cases = Array.from({ length: 40 }, (_, i) => {
      if (i % 4 === 0) return { path: `/?i=${i}`, headers: MAIN_HOST, siteCode: 'main', basePath: '' }
      if (i % 4 === 1) return { path: `/mx/?i=${i}`, headers: MAIN_HOST, siteCode: 'mx', basePath: '/mx' }
      if (i % 4 === 2) return { path: `/?i=${i}`, headers: MX_HOST, siteCode: 'mx', basePath: '' }
      return { path: `/?i=${i}`, headers: { host: 'unknown.example.com' }, siteCode: 'main', basePath: '' }
    })
    const results = await Promise.all(cases.map(async (item) => {
      const res = await httpRequest(server.port, item.path, item.headers)
      return { item, res }
    }))
    for (const { item, res } of results) {
      assert.equal(res.status, 200)
      assertRealHomeSsr(res.body, {
        siteCode: item.siteCode,
        siteId: item.siteCode === 'mx' ? 1 : 0,
        requestBasePath: item.basePath,
        basePath: item.basePath,
        legacyBasePath: item.basePath,
        footerContactHref: item.basePath === '/mx' ? '/mx/contact-us' : '/contact-us'
      })
      if (item.headers.host === 'unknown.example.com') {
        assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
      } else {
        assert.equal(res.headers['x-robots-tag'], undefined)
      }
    }
  })

  await t.test('CSR：headless Chrome 在 / 与 /mx/ 间客户端跳转，无整页刷新、无水合告警、链接前缀正确', async (st) => {
    const chromePath = [
      process.env.CHROME_PATH,
      `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`
    ].find((p) => p && existsSync(p))

    if (!chromePath) {
      st.skip('No local Chrome/Edge binary found; CSR browser check skipped')
      return
    }

    const { spawn } = await import('node:child_process')
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const http = (await import('node:http')).default
    const WebSocket = (await import('ws')).default

    // Chromium 禁止通过 CDP 覆盖 Host 头；使用 --host-resolver-rules 将测试域名解析到 127.0.0.1:80，
    // 再由本地 80 端口 HTTP 代理原样转发 Host 头到随机端口的 Nitro，浏览器地址栏保留真实测试域名。
    let documentRequests = 0
    const proxy = http.createServer((req, res) => {
      const accept = String(req.headers.accept || '')
      if (req.method === 'GET' && (accept.includes('text/html') || req.headers['sec-fetch-dest'] === 'document')) {
        documentRequests += 1
      }
      const upstream = http.request({
        host: '127.0.0.1',
        port: server.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: req.headers.host || 'www.medwish.com' }
      }, (upRes) => {
        res.writeHead(upRes.statusCode || 502, upRes.headers)
        upRes.pipe(res)
      })
      upstream.on('error', () => {
        res.writeHead(502)
        res.end()
      })
      req.pipe(upstream)
    })
    await new Promise((resolve, reject) => {
      proxy.once('error', reject)
      proxy.listen(80, '127.0.0.1', resolve)
    })

    const cdpPort = 19222 + Math.floor(Math.random() * 500)
    const userDataDir = mkdtempSync(join(tmpdir(), 'medwish-chrome-'))
    const chrome = spawn(chromePath, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      // 仅将测试域名映射到本地。额外映射 translate.google.com 到不可达地址，阻止页面 app:mounted
      // 注入的 Google Translate 脚本在真实网络可达时整页重写 DOM（偶发竞态：html lang 被改写、
      // 触发隐藏整页刷新），污染本测试对 / 与 /mx/ SPA 导航的站点上下文与 Hydration 断言。
      // 本测试验证 SSR 生命周期与站点隔离，不验证 Google Translate 本身。
      '--host-resolver-rules=MAP www.medwish.com 127.0.0.1, MAP mx.medwish.test 127.0.0.1, MAP translate.google.com 127.0.0.1',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ], { stdio: 'ignore' })

    let ws
    const consoleErrors = []
    try {
      const target = await waitFor(async () => {
        try {
          const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`)
          const list = await res.json()
          return list.find((item) => item.type === 'page')
        } catch {
          return null
        }
      })
      assert.ok(target?.webSocketDebuggerUrl, 'Chrome DevTools target must be available')

      ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false })
      await new Promise((resolve, reject) => {
        ws.once('open', resolve)
        ws.once('error', reject)
      })

      let seq = 0
      const pending = new Map()

      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString())
        if (msg.id && pending.has(msg.id)) {
          const { resolve: ok, reject: fail } = pending.get(msg.id)
          pending.delete(msg.id)
          msg.error ? fail(new Error(msg.error.message)) : ok(msg.result)
        } else if (msg.method === 'Runtime.exceptionThrown') {
          consoleErrors.push(msg.params.exceptionDetails?.text || 'exception')
        } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
          const text = msg.params.args?.map((a) => a.value ?? a.description ?? '').join(' ') || ''
          if (/mismatch|hydration|warn|Warn/i.test(text)) {
            consoleErrors.push(text)
            const details = awaitPromiseStack(msg.params.stackTrace)
            if (details) consoleErrors.push(details)
            const extra = msg.params.args?.slice(1).map((a) => a.description || a.value || JSON.stringify(a)).join(' | ')
            if (extra) consoleErrors.push(extra)
          }
        }
      })

      const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++seq
        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })
      const evalInPage = async (expression) => {
        const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.text)
        return res.result.value
      }

      const awaitPromiseStack = (trace) => trace?.callFrames?.map((f) => `${f.functionName}@${f.url}:${f.lineNumber}`).join(' <- ')
      const waitOrThrow = async (fn, label) => {
        const value = await waitFor(fn, 8000)
        if (!value) {
          const state = await evalInPage(`JSON.stringify({ href: location.href, title: document.title, text: document.body?.innerText?.slice(0, 300) })`).catch(() => 'n/a')
          throw new Error(`CSR wait timed out: ${label}; state=${state}; console=${JSON.stringify(consoleErrors)}`)
        }
        return value
      }

      await send('Runtime.enable')
      await send('Page.enable')
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          window.__vueWarnings = [];
          for (const level of ['warn', 'error']) {
            const orig = console[level].bind(console);
            console[level] = (...args) => {
              if (args.some((a) => /hydration|\\[Vue warn\\]/i.test(String(a)))) {
                window.__vueWarnings.push(level + ': ' + args.map((a) => String(a)).join(' '));
              }
              orig(...args);
            };
          }
        })();`
      })

      await send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false
      })

      const readLiveState = () => evalInPage(`(() => {
        const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
        const router = app?.$router ?? document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$router;
        const ctx = app?.payload?.state?.['$srequest-site-context'] ?? null;
        const legacySite = app?.payload?.state?.['$ssite'] ?? null;
        const footerLink = document.querySelector('[data-testid="footer-contact-us"]');
        const footer = document.querySelector('footer.footer-box');
        const mainEl = document.querySelector('main.content-box');
        return {
          mounted: Boolean(document.querySelector('#__nuxt')?.__vue_app__ && app && router),
          pathname: location.pathname,
          routeName: router?.currentRoute?.value?.name ?? null,
          canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
          footerVisible: Boolean(footer && getComputedStyle(footer).display !== 'none'),
          footerContactHref: footerLink?.getAttribute('href') ?? null,
          hasContactPage: Boolean(document.querySelector('[data-testid="static-page-contact-us"]')),
          homeMainText: (mainEl?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
          timeOrigin: performance.timeOrigin,
          ctx: ctx ? JSON.parse(JSON.stringify(ctx)) : null,
          legacySite: legacySite ? JSON.parse(JSON.stringify(legacySite)) : null
        };
      })()`)

      const routerPush = (target) => evalInPage(`(window.useNuxtApp?.() ?? document.querySelector('#__nuxt').__vue_app__.$nuxt).$router.push(${JSON.stringify(target)})`)

      const assertSameDoc = async (baseline, label) => {
        assert.equal(await evalInPage(`window[${JSON.stringify(baseline.markerKey)}]`), 'alive', `${label}: must preserve window marker`)
        assert.equal(await evalInPage('performance.timeOrigin'), baseline.timeOrigin, `${label}: performance.timeOrigin must not change`)
        assert.equal(documentRequests, baseline.docRequests, `${label}: must not issue new HTML document request`)
      }

      // 0. 直访主站首页 www.medwish.com/
      await send('Page.navigate', { url: 'http://www.medwish.com/' })
      const initialMainExpected = {
        pathname: '/',
        routeName: 'index',
        siteCode: 'main',
        siteId: 0,
        matchedBy: 'main-host',
        requestBasePath: '',
        basePath: '',
        legacyBasePath: '',
        logicalPath: '/',
        language: 'en',
        currency: 'USD',
        canonical: 'https://www.medwish.com/',
        footerContactHref: '/contact-us',
        expectContactPage: false
      }
      const initialMain = await waitOrThrow(async () => {
        const s = await readLiveState()
        return s.mounted && s.footerVisible && isClickTransitionReady(s, initialMainExpected) ? s : null
      }, 'main home mounted')
      assertSyncedSite(initialMain, initialMainExpected, 'initial main /')

      await evalInPage(`window.__spaMarker = 'alive'`)
      const mainBaseline = { markerKey: '__spaMarker', timeOrigin: initialMain.timeOrigin, docRequests: documentRequests }

      // 0b. 真实点击 PC 页脚 Contact Us -> 内页真实点击 Logo 返回首页（goHome -> /index）
      await evalInPage(`document.querySelector('[data-testid="footer-contact-us"]').click()`)
      const mainContactExpected = {
        pathname: '/contact-us',
        routeName: 'contact-us',
        siteCode: 'main',
        siteId: 0,
        matchedBy: 'main-host',
        requestBasePath: '',
        basePath: '',
        legacyBasePath: '',
        logicalPath: '/contact-us',
        language: 'en',
        currency: 'USD',
        canonical: 'https://www.medwish.com/contact-us',
        footerContactHref: '/contact-us',
        expectContactPage: true
      }
      const afterContactMain = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mainContactExpected) ? s : null
      }, 'Main click footer contact-us')
      await assertSameDoc(mainBaseline, 'Main footer-contact-us click')
      assertSyncedSite(afterContactMain, mainContactExpected, 'Main click footer contact-us')

      await evalInPage(`document.querySelector('button.layout-logo').click()`)
      const mainLogoExpected = {
        pathname: '/index',
        routeName: 'index',
        siteCode: 'main',
        siteId: 0,
        matchedBy: 'main-host',
        requestBasePath: '',
        basePath: '',
        legacyBasePath: '',
        logicalPath: '/',
        language: 'en',
        currency: 'USD',
        canonical: 'https://www.medwish.com/',
        footerContactHref: '/contact-us',
        expectContactPage: false
      }
      const afterLogoMain = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mainLogoExpected) ? s : null
      }, 'Main Logo click goHome -> /index')
      await assertSameDoc(mainBaseline, 'Main Logo goHome')
      assertSyncedSite(afterLogoMain, mainLogoExpected, 'Main Logo -> /index')

      // 1. 通过真实 router.push('/mx/') 无刷新进入 MX 子路径
      await routerPush('/mx/')
      const mxHomeExpected = {
        pathname: '/mx/',
        routeName: 'mx-index',
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-path',
        requestBasePath: '/mx',
        basePath: '/mx',
        legacyBasePath: '/mx',
        logicalPath: '/',
        language: 'es',
        currency: 'MXN',
        canonical: 'https://www.medwish.com/mx/',
        footerContactHref: '/mx/contact-us',
        expectContactPage: false
      }
      const afterPushMx = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mxHomeExpected) ? s : null
      }, 'router.push /mx/ updates site context')
      await assertSameDoc(mainBaseline, 'router.push /mx/')
      assertSyncedSite(afterPushMx, mxHomeExpected, 'SPA /mx/')

      // 1b. MX 子路径下真实点击页脚 Contact Us -> 点击 Logo 返回 /mx/index
      await evalInPage(`document.querySelector('[data-testid="footer-contact-us"]').click()`)
      const mxContactExpected = {
        pathname: '/mx/contact-us',
        routeName: 'mx-contact-us',
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-path',
        requestBasePath: '/mx',
        basePath: '/mx',
        legacyBasePath: '/mx',
        logicalPath: '/contact-us',
        language: 'es',
        currency: 'MXN',
        canonical: 'https://www.medwish.com/mx/contact-us',
        footerContactHref: '/mx/contact-us',
        expectContactPage: true
      }
      const afterContactMx = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mxContactExpected) ? s : null
      }, 'MX click footer contact-us')
      await assertSameDoc(mainBaseline, 'MX footer-contact-us click')
      assertSyncedSite(afterContactMx, mxContactExpected, 'MX click footer contact-us')

      await evalInPage(`document.querySelector('button.layout-logo').click()`)
      const mxLogoExpected = {
        pathname: '/mx/index',
        routeName: 'mx-index',
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-path',
        requestBasePath: '/mx',
        basePath: '/mx',
        legacyBasePath: '/mx',
        logicalPath: '/',
        language: 'es',
        currency: 'MXN',
        canonical: 'https://www.medwish.com/mx/',
        footerContactHref: '/mx/contact-us',
        expectContactPage: false
      }
      const afterLogoMx = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mxLogoExpected) ? s : null
      }, 'MX Logo click goHome -> /mx/index')
      await assertSameDoc(mainBaseline, 'MX Logo goHome')
      assertSyncedSite(afterLogoMx, mxLogoExpected, 'MX Logo -> /mx/index')

      // 2. 在 /mx/ 下通过 router.push('/') 返回主站，验证上下文恢复
      await routerPush('/')
      const afterBackMain = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, initialMainExpected) ? s : null
      }, 'SPA back to / restores main context')
      await assertSameDoc(mainBaseline, 'SPA back to /')
      assertSyncedSite(afterBackMain, initialMainExpected, 'SPA back to /')

      // 3. 主站 / -> router.push('/ssr-test') -> 真实点击 /ssr-test 返回首页链接 -> /，另验证 /site-only 调试链接
      await routerPush('/ssr-test')
      await waitOrThrow(() => evalInPage(`location.pathname === '/ssr-test' && document.querySelector('h1')?.textContent === 'SSR 测试页'`), 'ssr-test h1')
      await assertSameDoc(mainBaseline, 'SPA to /ssr-test')
      await evalInPage(`document.querySelector('.nav-links a[href="/"]').click()`)
      await waitOrThrow(async () => {
        const s = await readLiveState()
        return s.pathname === '/' && s.routeName === 'index' && s.ctx?.siteCode === 'main'
      }, 'ssr-test link click back to /')
      await assertSameDoc(mainBaseline, 'ssr-test link back to /')

      await routerPush('/site-only')
      await waitOrThrow(() => evalInPage(`location.pathname === '/site-only' && Boolean(document.querySelector('[data-testid="site-only-ssr"]'))`), 'Main /site-only')
      assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]')?.getAttribute('href')`), '/ssr-test')
      await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').click()`)
      await waitOrThrow(() => evalInPage(`location.pathname === '/ssr-test' && document.querySelector('h1')?.textContent === 'SSR 测试页'`), 'site-only-ssr link click')
      await assertSameDoc(mainBaseline, 'Main site-only-ssr click')
      await routerPush('/')
      await waitOrThrow(async () => (await readLiveState()).pathname === '/', 'back to / before second round')

      // 4. 再次通过 router.push('/mx/') 进入 MX 后返回 /
      await routerPush('/mx/')
      await waitOrThrow(async () => {
        const s = await readLiveState()
        return s.ctx?.siteCode === 'mx' && s.routeName === 'mx-index' && s.footerContactHref === '/mx/contact-us'
      }, 'second enter /mx/')
      await routerPush('/')
      await waitOrThrow(async () => {
        const s = await readLiveState()
        return s.ctx?.siteCode === 'main' && s.ctx?.requestBasePath === '' && s.routeName === 'index' && s.footerContactHref === '/contact-us'
      }, 'second back to /')
      await assertSameDoc(mainBaseline, 'second round /mx/ <-> /')

      // 5. 整页刷新验证 /mx/ SSR 首屏上下文与客户端一致，随后 SPA 返回主站 /
      await send('Page.navigate', { url: 'http://www.medwish.com/mx/' })
      const ssrMx = await waitOrThrow(async () => {
        const s = await readLiveState()
        return s.mounted && s.footerVisible && isClickTransitionReady(s, mxHomeExpected) ? s : null
      }, 'SSR /mx/ home')
      assertSyncedSite(ssrMx, mxHomeExpected, 'full reload /mx/')
      await evalInPage(`window.__mxReloadMarker = 'alive'`)
      const mxReloadBaseline = { markerKey: '__mxReloadMarker', timeOrigin: ssrMx.timeOrigin, docRequests: documentRequests }
      await routerPush('/')
      const afterReloadBackMain = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, initialMainExpected) ? s : null
      }, 'SPA /mx/ -> /')
      await assertSameDoc(mxReloadBaseline, 'SPA /mx/ -> / after reload')
      assertSyncedSite(afterReloadBackMain, initialMainExpected, 'SPA /mx/ -> / after reload')

      // 6. MX 独立域名 mx.medwish.test/ 正常入口进入，保持 MX 且站内链接不带 /mx，SPA 跳转与 Logo 返回后仍保持 MX
      await send('Page.navigate', { url: 'http://mx.medwish.test/' })
      const mxHostHomeExpected = {
        pathname: '/',
        routeName: 'index',
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-host',
        requestBasePath: '',
        basePath: '',
        legacyBasePath: '',
        logicalPath: '/',
        language: 'es',
        currency: 'MXN',
        canonical: 'https://www.medwish.com/mx/',
        footerContactHref: '/contact-us',
        expectContactPage: false
      }
      const mxHostState = await waitOrThrow(async () => {
        const s = await readLiveState()
        return s.mounted && s.footerVisible && isClickTransitionReady(s, mxHostHomeExpected) ? s : null
      }, 'MX host home')
      assertSyncedSite(mxHostState, mxHostHomeExpected, 'MX host direct /')

      await evalInPage(`window.__mxMarker = 'alive'`)
      const mxHostBaseline = { markerKey: '__mxMarker', timeOrigin: mxHostState.timeOrigin, docRequests: documentRequests }

      // 6b. MX 独立域名真实点击页脚 Contact Us -> 点击 Logo 返回首页，严格校验路径、路由名、正文与 canonical
      await evalInPage(`document.querySelector('[data-testid="footer-contact-us"]').click()`)
      const mxHostContactExpected = {
        pathname: '/mx/contact-us',
        routeName: 'mx-contact-us',
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-host',
        requestBasePath: '',
        basePath: '',
        legacyBasePath: '',
        logicalPath: '/contact-us',
        language: 'es',
        currency: 'MXN',
        canonical: 'https://www.medwish.com/mx/contact-us',
        footerContactHref: '/contact-us',
        expectContactPage: true
      }
      const mxHostAfterContact = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mxHostContactExpected) ? s : null
      }, 'MX host footer contact-us click')
      await assertSameDoc(mxHostBaseline, 'MX host footer-contact-us click')
      assertSyncedSite(mxHostAfterContact, mxHostContactExpected, 'MX host footer-contact-us click')

      await evalInPage(`document.querySelector('button.layout-logo').click()`)
      const mxHostLogoExpected = {
        pathname: '/mx/index',
        routeName: 'mx-index',
        siteCode: 'mx',
        siteId: 1,
        matchedBy: 'mx-host',
        requestBasePath: '',
        basePath: '',
        legacyBasePath: '',
        logicalPath: '/',
        language: 'es',
        currency: 'MXN',
        canonical: 'https://www.medwish.com/mx/',
        footerContactHref: '/contact-us',
        expectContactPage: false
      }
      const mxHostAfterLogo = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mxHostLogoExpected) ? s : null
      }, 'MX host Logo goHome -> /mx/index (mx-index)')
      await assertSameDoc(mxHostBaseline, 'MX host Logo goHome')
      assert.ok(!mxHostAfterLogo.pathname.includes('/mx/mx'), 'MX host Logo pathname must not contain /mx/mx')
      assertSyncedSite(mxHostAfterLogo, mxHostLogoExpected, 'MX host Logo goHome')

      // 6c. MX 独立域名 /site-only 真实点击 site-only-ssr -> /ssr-test -> 真实点击返回首页 -> /
      await routerPush('/site-only')
      await waitOrThrow(() => evalInPage(`location.pathname === '/site-only' && Boolean(document.querySelector('[data-testid="site-only-ssr"]'))`), 'MX host /site-only')
      assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]')?.getAttribute('href')`), '/ssr-test')
      await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').click()`)
      await waitOrThrow(() => evalInPage(`location.pathname === '/ssr-test' && document.querySelector('h1')?.textContent === 'SSR 测试页'`), 'MX host site-only-ssr click')
      await assertSameDoc(mxHostBaseline, 'MX host site-only-ssr click')
      await evalInPage(`document.querySelector('.nav-links a[href="/"]').click()`)
      const mxHostAfterNav = await waitOrThrow(async () => {
        const s = await readLiveState()
        return isClickTransitionReady(s, mxHostHomeExpected) ? s : null
      }, 'MX host SPA back to /')
      await assertSameDoc(mxHostBaseline, 'MX host SPA back to /')
      assertSyncedSite(mxHostAfterNav, mxHostHomeExpected, 'MX host back to /')
      assert.deepEqual(await evalInPage('window.__vueWarnings || []'), [], 'No Vue hydration warnings across all SPA transitions')
      assert.deepEqual(consoleErrors.filter((line) => /hydration|mismatch|vue-router|warn/i.test(line)), [])
    } finally {
      try { ws?.close() } catch {}
      if (chrome.exitCode === null) {
        chrome.kill('SIGKILL')
        await Promise.race([
          once(chrome, 'exit'),
          new Promise((resolve) => setTimeout(resolve, 2000))
        ])
      }
      proxy.closeAllConnections?.()
      await new Promise((resolve) => proxy.close(resolve))
      rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    }
  })
})
