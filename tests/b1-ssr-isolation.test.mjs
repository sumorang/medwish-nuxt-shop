import assert from 'node:assert/strict'
import http from 'node:http'
import test from 'node:test'
import { extractSiteState, httpRequest, startNitroServer } from './helpers/http.mjs'
import { runBoundBatch } from './helpers/concurrency-barrier.mjs'

/**
 * B1.6 维度4：SSR 并发隔离。
 * 针对真实生产构建产物（startNitroServer 直接加载 .output/server/index.mjs，非独立模拟逻辑），
 * 用 runBoundBatch 预建全部 Socket 后由 Barrier 统一放行，保证所有请求真实同时在途，
 * 使用不同 Cookie / Main-MX 币种 Cookie / User-Agent / 登录 Token / Host / Path。
 *
 * 重点验证：站点/设备状态互不污染；币种按各自站点 Cookie 隔离（Pinia app Store）；
 *          登录 Token / Authorization / Cookie 数据不泄漏（SSR 隔离与非回显，不验证完整登录业务）。
 *
 * 注：B1 未创建 user Store，本测试只验证请求级 Cookie/Authorization 数据的 SSR 隔离与不回显，
 *    不声称验证完整登录业务或用户 Store 隔离。
 */

// 从 SSR HTML 的 Nuxt Payload（window.__NUXT_DATA__，devalue 引用序列化）中解析真实序列化的状态。
// devalue 把对象属性值编码为扁平数组的索引，因此必须按引用解析，不能靠正则匹配字面量。
const decodeHtml = (text) => text
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const parseNuxtPayload = (body) => {
  const html = decodeHtml(body)
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return null
  const pool = JSON.parse(m[1].trim())
  const resolve = (ref) => (typeof ref === 'number' ? pool[ref] : ref)
  return { pool, resolve }
}

/** 读取 Pinia app Store 真实序列化的 currency（SSR 首屏状态，反映当前请求币种 Cookie） */
const extractAppCurrency = (body) => {
  const parsed = parseNuxtPayload(body)
  if (!parsed) return null
  const { pool, resolve } = parsed
  const appIdx = pool.findIndex((x) => x && typeof x === 'object' && 'currencyInitializedForSite' in x)
  if (appIdx < 0) return null
  return resolve(pool[appIdx].currency)
}

/** 读取 useDevice 的 device state（SSR UA 估算：mobile/pc） */
const extractDeviceType = (body) => {
  const parsed = parseNuxtPayload(body)
  if (!parsed) return null
  const { pool, resolve } = parsed
  const di = pool.findIndex((x) => x && typeof x === 'object' && 'estimatedWidth' in x && 'source' in x)
  if (di < 0) return null
  return resolve(pool[di].type)
}

const UA = {
  mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  tablet: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
}

/** 真实 Token 传递方式（plugins/api.ts）：Cookie `shop_Admin-Token` + Authorization Header */
const TOKEN_COOKIE = 'shop_Admin-Token'
const uniqueToken = (n) => `B16_ISO_TOKEN_${n}`

test('B1.6 SSR 并发币种隔离：Main/MX 携带相互冲突的币种 Cookie，Pinia app.currency 按各自站点 Cookie 隔离', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  // 复审矩阵：同时携带 mw_currency_main 与 mw_currency_mx（相互冲突），预期 app.currency 按本站点 Cookie
  const specs = [
    { label: 'Main A', host: 'www.medwish.com', path: '/', siteCode: 'main', cookie: 'mw_currency_main=MXN; mw_currency_mx=USD', expectCurrency: 'MXN' },
    { label: 'MX A', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', cookie: 'mw_currency_main=MXN; mw_currency_mx=USD', expectCurrency: 'USD' },
    { label: 'Main B', host: 'www.medwish.com', path: '/', siteCode: 'main', cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', expectCurrency: 'USD' },
    { label: 'MX B', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', expectCurrency: 'MXN' },
  ]

  const cases = specs.map((s) => ({
    port: server.port,
    path: s.path,
    host: s.host,
    headers: { 'user-agent': UA.desktop, cookie: s.cookie },
    label: s.label,
  }))

  const batch = await runBoundBatch(cases)
  assert.equal(batch.overlap.peakConcurrency, specs.length, '所有币种请求真实并发同时在途')
  const results = batch.results.map((res, i) => ({ ...specs[i], res }))

  for (const { label, res, siteCode, expectCurrency } of results) {
    assert.equal(res.status, 200, `[${label}] 并发下 SSR 200`)
    const appCurrency = extractAppCurrency(res.body)
    assert.ok(appCurrency, `[${label}] 可解析 Pinia app.currency`)
    assert.equal(appCurrency, expectCurrency, `[${label}] Pinia app.currency=${expectCurrency}（本站点币种 Cookie 生效，未被另一站点 Cookie 污染）`)
    // RequestSiteContext 站点默认币种单独验证（与用户 Cookie 偏好区分：main→USD、mx→MXN）
    const ctx = extractSiteState(res.body)
    const expectedDefault = siteCode === 'mx' ? 'MXN' : 'USD'
    assert.equal(ctx.currency, expectedDefault, `[${label}] RequestSiteContext 默认币种=${expectedDefault}（站点配置，区别于用户 Cookie 偏好 ${expectCurrency}）`)
  }

  // 请求 Cookie 原文不回显
  for (const { label, res } of results) {
    assert.ok(!res.body.includes('mw_currency_main='), `[${label}] 不回显请求 Cookie 原文`)
    assert.ok(!res.body.includes('mw_currency_mx='), `[${label}] 不回显请求 Cookie 原文`)
  }
})

test('B1.6 SSR 并发隔离：Main/MX 多请求真实同发，站点/设备/币种上下文互不污染、Token 不回显、HTML/Payload 不串站', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  // Token：按 plugins/api.ts 真实传递方式注入唯一 Cookie（shop_Admin-Token）+ 唯一 Authorization Header。
  // Cookie Token 与 Authorization Token 使用不同唯一值，便于分别追踪是否被任一并发响应回显/泄漏。
  const specs = [
    { label: 'Main桌面', host: 'www.medwish.com', path: '/', siteCode: 'main', basePath: '', ua: UA.desktop, cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', tokenN: 1, expectDevice: 'pc', expectCurrency: 'USD' },
    { label: 'Main手机', host: 'www.medwish.com', path: '/', siteCode: 'main', basePath: '', ua: UA.mobile, cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', tokenN: null, expectDevice: 'mobile', expectCurrency: 'USD' },
    { label: 'MX子路径桌面', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', basePath: '/mx', ua: UA.desktop, cookie: 'mw_currency_main=MXN; mw_currency_mx=USD', tokenN: 2, expectDevice: 'pc', expectCurrency: 'USD' },
    { label: 'MX独立域名手机', host: 'mx.medwish.test', path: '/', siteCode: 'mx', basePath: '', ua: UA.mobile, cookie: 'mw_currency_main=MXN; mw_currency_mx=MXN', tokenN: null, expectDevice: 'mobile', expectCurrency: 'MXN' },
    { label: 'Main平板', host: 'www.medwish.com', path: '/', siteCode: 'main', basePath: '', ua: UA.tablet, cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', tokenN: 3, expectDevice: 'pc', expectCurrency: 'USD' },
    { label: 'MX子路径平板', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', basePath: '/mx', ua: UA.tablet, cookie: 'mw_currency_main=USD; mw_currency_mx=USD', tokenN: null, expectDevice: 'pc', expectCurrency: 'USD' },
  ]
  const authTokens = specs.filter((s) => s.tokenN).map((s) => uniqueToken(s.tokenN))
  const cookieTokens = specs.filter((s) => s.tokenN).map((s) => `B16_ISO_COOKIE_${s.tokenN}`)

  const cases = specs.map((s) => {
    const headers = { 'user-agent': s.ua }
    // 币种 Cookie + 每个请求独立的 shop_Admin-Token Cookie
    const cookies = [s.cookie]
    if (s.tokenN) cookies.push(`${TOKEN_COOKIE}=B16_ISO_COOKIE_${s.tokenN}`)
    headers.cookie = cookies.join('; ')
    if (s.tokenN) headers.authorization = uniqueToken(s.tokenN)
    return { port: server.port, path: s.path, host: s.host, headers, label: s.label }
  })

  const batch = await runBoundBatch(cases)
  assert.equal(batch.overlap.peakConcurrency, specs.length, '所有请求真实并发同时在途（Barrier 全量放行）')
  assert.equal(batch.results.length, specs.length, '每个请求都有响应')

  const results = batch.results.map((res, i) => ({ ...specs[i], res }))

  for (const { label, res } of results) {
    assert.equal(res.status, 200, `[${label}] 并发下 SSR 返回 200`)
  }

  // 站点状态隔离
  for (const { label, res, siteCode, basePath } of results) {
    const ctx = extractSiteState(res.body)
    assert.ok(ctx, `[${label}] 并发下可解析站点上下文`)
    assert.equal(ctx.siteCode, siteCode, `[${label}] 并发下 siteCode=${siteCode}（不串站）`)
    assert.equal(ctx.requestBasePath, basePath, `[${label}] 并发下 requestBasePath 正确`)
  }

  // Pinia app.currency 隔离：按本站点币种 Cookie，不同站点 Cookie 偏好不同
  for (const { label, res, expectCurrency } of results) {
    const appCurrency = extractAppCurrency(res.body)
    assert.ok(appCurrency, `[${label}] 可解析 Pinia app.currency`)
    assert.equal(appCurrency, expectCurrency, `[${label}] Pinia app.currency=${expectCurrency}（币种 Cookie 隔离）`)
  }

  // 设备状态隔离：useDevice 策略 mobile→mobile、tablet/desktop→pc
  for (const { label, res, expectDevice } of results) {
    const devType = extractDeviceType(res.body)
    assert.ok(devType, `[${label}] 可解析 device 类型`)
    assert.equal(devType, expectDevice, `[${label}] device.type=${expectDevice}（UA 隔离）`)
  }

  // 请求 Cookie / Authorization 数据 SSR 隔离与非回显：任一响应不得出现任何请求的 Authorization 或 Cookie Token
  for (const { label, res } of results) {
    for (const tok of authTokens) {
      assert.ok(!res.body.includes(tok), `[${label}] 不泄漏 Authorization Token ${tok}`)
    }
    for (const tok of cookieTokens) {
      assert.ok(!res.body.includes(tok), `[${label}] 不泄漏 Cookie Token ${tok}`)
    }
    assert.ok(!res.body.includes(`${TOKEN_COOKIE}=`), `[${label}] 不回显 ${TOKEN_COOKIE} Cookie 原文`)
    assert.ok(!res.body.includes('mw_currency_main='), `[${label}] 不回显请求 Cookie 原文`)
    assert.ok(!res.body.includes('mw_currency_mx='), `[${label}] 不回显请求 Cookie 原文`)
  }

  // 无运行时错误 / 绝对路径泄漏
  for (const { label, res } of results) {
    assert.ok(!/window is not defined|document is not defined|Cannot find module/.test(res.body), `[${label}] 并发下无运行时错误`)
    assert.ok(!/file:\/\/[A-Za-z]:[\\/]/.test(res.body), `[${label}] 并发下不泄漏构建机绝对路径`)
  }
})

test('B1.6 SSR 并发隔离：静态页 + 混合路径并发互不污染、Token 不泄漏', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  const entries = [
    { label: 'Main/about', host: 'www.medwish.com', path: '/about-medwish', siteCode: 'main', basePath: '', ua: UA.desktop, cookie: 'mw_currency_main=MXN; mw_currency_mx=USD', tokenN: 1 },
    { label: 'MX/privacy', host: 'www.medwish.com', path: '/mx/privacy-policy', siteCode: 'mx', basePath: '/mx', ua: UA.mobile, cookie: 'mw_currency_main=MXN; mw_currency_mx=USD', tokenN: null },
    { label: 'Main/contact', host: 'www.medwish.com', path: '/contact-us', siteCode: 'main', basePath: '', ua: UA.tablet, cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', tokenN: null },
    { label: 'MX域名/level', host: 'mx.medwish.test', path: '/level-rules', siteCode: 'mx', basePath: '', ua: UA.desktop, cookie: 'mw_currency_main=MXN; mw_currency_mx=MXN', tokenN: null },
    { label: 'Main/terms', host: 'www.medwish.com', path: '/terms-and-conditions', siteCode: 'main', basePath: '', ua: UA.mobile, cookie: 'mw_currency_main=USD; mw_currency_mx=MXN', tokenN: null },
  ]
  // 与第一组一致：带 Token 请求同时发唯一 shop_Admin-Token Cookie + 唯一 Authorization（不同值分别追踪）
  const authTokens = entries.filter((e) => e.tokenN).map((e) => uniqueToken(e.tokenN))
  const cookieTokens = entries.filter((e) => e.tokenN).map((e) => `B16_ISO_COOKIE_${e.tokenN}`)

  const cases = entries.map((e) => {
    const headers = { 'user-agent': e.ua }
    const cookies = [e.cookie]
    if (e.tokenN) cookies.push(`${TOKEN_COOKIE}=B16_ISO_COOKIE_${e.tokenN}`)
    headers.cookie = cookies.join('; ')
    if (e.tokenN) headers.authorization = uniqueToken(e.tokenN)
    return { port: server.port, path: e.path, host: e.host, headers, label: e.label }
  })

  const batch = await runBoundBatch(cases)
  const results = batch.results.map((res, i) => ({ ...entries[i], res }))

  for (const { label, res, siteCode, basePath } of results) {
    assert.equal(res.status, 200, `[${label}] 并发静态页 SSR 200`)
    const ctx = extractSiteState(res.body)
    assert.equal(ctx.siteCode, siteCode, `[${label}] 并发静态页站点隔离`)
    assert.equal(ctx.requestBasePath, basePath, `[${label}] 并发静态页 basePath 隔离`)
    for (const tok of authTokens) assert.ok(!res.body.includes(tok), `[${label}] 不泄漏 Authorization Token ${tok}`)
    for (const tok of cookieTokens) assert.ok(!res.body.includes(tok), `[${label}] 不泄漏 Cookie Token ${tok}`)
    assert.ok(!res.body.includes(`${TOKEN_COOKIE}=`), `[${label}] 不回显 ${TOKEN_COOKIE} Cookie 原文`)
    assert.ok(!/window is not defined|document is not defined/.test(res.body), `[${label}] 并发下无运行时错误`)
  }
})

// ---------------------------------------------------------------------------
// SSR-PERF-01：公共布局两组分类数据并行获取 & 单侧失败独立降级回归
// ---------------------------------------------------------------------------

const NAV_TREE_PATH = '/shop/pm/productType/ProductTypeTree'
const ARTICLE_CAT_PATH = '/shop/pm/articleCategory/listTree'

/** 启动仅监听 127.0.0.1 的临时分类 Mock 服务，确保测试结束后可靠释放连接、定时器与端口 */
const startCategoryMockServer = async (handler) => {
  const timers = new Set()
  const sockets = new Set()
  const openResponses = new Set()

  const schedule = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
    return id
  }

  const cancelTimer = (id) => {
    if (id != null) {
      clearTimeout(id)
      timers.delete(id)
    }
  }

  const server = http.createServer((req, res) => {
    openResponses.add(res)
    res.once('close', () => openResponses.delete(res))
    res.once('finish', () => openResponses.delete(res))
    const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    handler({ req, res, pathname, schedule, cancelTimer })
  })

  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const { port } = server.address()
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      for (const id of timers) clearTimeout(id)
      timers.clear()
      for (const res of openResponses) {
        if (!res.writableEnded) {
          res.statusCode = 503
          res.end()
        }
      }
      openResponses.clear()
      for (const s of sockets) s.destroy()
      sockets.clear()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

const sendJson = (res, statusCode, payload) => {
  if (res.writableEnded) return
  res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(payload))
}

/** 从 SSR HTML 的 devalue __NUXT_DATA__ 精确读取 useAsyncData 序列化结果 */
const extractSerializedAsyncData = (body, key) => {
  const parsed = parseNuxtPayload(body)
  if (!parsed) return undefined
  const { pool, resolve } = parsed
  const resolveDeep = (ref, depth = 0) => {
    if (depth > 8) return ref
    const val = resolve(ref)
    if (Array.isArray(val)) return val.map((item) => resolveDeep(item, depth + 1))
    if (val && typeof val === 'object') {
      const out = {}
      for (const [k, v] of Object.entries(val)) out[k] = resolveDeep(v, depth + 1)
      return out
    }
    return val
  }
  for (const item of pool) {
    if (item && typeof item === 'object' && !Array.isArray(item) && Object.prototype.hasOwnProperty.call(item, key)) {
      return resolveDeep(item[key])
    }
  }
  return undefined
}

const extractSection = (html, startRe, endTag) => {
  const m = startRe.exec(html)
  if (!m) return ''
  const endIdx = html.indexOf(endTag, m.index)
  return endIdx > m.index ? html.slice(m.index, endIdx + endTag.length) : html.slice(m.index)
}

test('SSR-PERF-01 并行预取：同一次 SSR 的商品分类与文章分类在首份响应发出前均已到达，首屏按钮与序列化一致', async (t) => {
  const navLabel = 'SSR_PERF_NAV_DIAGNOSTICS'
  const articleLabel = 'SSR_PERF_ARTICLE_GUIDES'

  const events = {
    navArrivals: [],
    articleArrivals: [],
    firstReleaseAt: null,
    bothArrivedBeforeFirstResponse: false,
    timedOutWaitingPeer: false,
  }
  let pending = []
  let barrierTimer = null

  const releaseAll = (timedOut) => {
    if (barrierTimer) {
      clearTimeout(barrierTimer)
      barrierTimer = null
    }
    if (pending.length === 0) return
    const batch = pending
    pending = []
    if (timedOut) {
      events.timedOutWaitingPeer = true
    } else if (events.navArrivals.length >= 1 && events.articleArrivals.length >= 1) {
      events.bothArrivedBeforeFirstResponse = true
    }
    if (events.firstReleaseAt === null) events.firstReleaseAt = Date.now()
    for (const item of batch) {
      if (item.kind === 'nav') {
        sendJson(item.res, 200, {
          code: 200,
          msg: 'ok',
          data: [{ id: 9101, label: navLabel, langCode: 'diagnostics', children: [] }],
        })
      } else {
        sendJson(item.res, 200, {
          code: 200,
          msg: 'ok',
          data: [{ id: 9201, label: articleLabel, langCode: 'guides' }],
        })
      }
    }
  }

  const mock = await startCategoryMockServer(({ res, pathname, schedule, cancelTimer }) => {
    if (pathname === NAV_TREE_PATH || pathname === ARTICLE_CAT_PATH) {
      const kind = pathname === NAV_TREE_PATH ? 'nav' : 'article'
      const now = Date.now()
      if (kind === 'nav') events.navArrivals.push(now)
      else events.articleArrivals.push(now)

      pending.push({ kind, res })
      const hasNav = pending.some((p) => p.kind === 'nav')
      const hasArticle = pending.some((p) => p.kind === 'article')

      if (hasNav && hasArticle) {
        cancelTimer(barrierTimer)
        barrierTimer = null
        releaseAll(false)
      } else if (!barrierTimer) {
        // 限时保护：串行旧实现下第二个接口不会先到达，超时后放行并明确判失败
        barrierTimer = schedule(() => releaseAll(true), 1500)
      }
      return
    }
    sendJson(res, 404, { code: 404, msg: 'unexpected mock path' })
  })
  t.after(() => mock.close())

  const server = await startNitroServer({
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: mock.baseUrl,
  })
  t.after(() => server.stop())

  const res = await httpRequest(server.port, '/about-medwish', {
    host: 'www.medwish.com',
    'user-agent': UA.desktop,
  })

  assert.equal(res.status, 200, '主站 /about-medwish 返回 HTTP 200')
  assert.equal(events.navArrivals.length, 1, '同一次 SSR 商品分类仅请求 1 次')
  assert.equal(events.articleArrivals.length, 1, '同一次 SSR 文章分类仅请求 1 次')
  assert.equal(events.timedOutWaitingPeer, false, '两个分类接口必须并行重叠到达，不得因串行等待触发限时释放')
  assert.equal(events.bothArrivedBeforeFirstResponse, true, '首份响应发出前两个分类请求均已到达')
  assert.ok(
    events.firstReleaseAt !== null &&
      events.firstReleaseAt >= Math.max(events.navArrivals[0], events.articleArrivals[0]),
    '首份响应释放时间不早于第二个接口到达时间'
  )

  // 验证页面正文、导航按钮与页脚按钮（非仅整页字符串搜索）
  assert.ok(res.body.includes('data-testid="static-page-about-medwish"'), 'SSR 输出 About 页面正文')
  const navOneHtml = extractSection(res.body, /<div[^>]*class="[^"]*\bnav-one\b[^"]*"[^>]*>/, '</div>')
  assert.match(
    navOneHtml,
    new RegExp(`<button[^>]*class="[^"]*\\bnav-one-item\\b[^"]*"[^>]*>\\s*${navLabel}\\s*</button>`),
    'LayoutNavOne 导航按钮包含商品分类名'
  )
  const footerHtml = extractSection(res.body, /<footer[^>]*class="[^"]*\bfooter-box\b[^"]*"[^>]*>/, '</footer>')
  assert.match(
    footerHtml,
    new RegExp(`<button[^>]*class="[^"]*\\blink-box\\b[^"]*"[^>]*>\\s*${articleLabel}\\s*</button>`),
    'LayoutPcFooter 页脚按钮包含文章分类名'
  )

  // 验证 Nuxt Payload 序列化结果
  const serializedNav = extractSerializedAsyncData(res.body, 'nav-tree-main')
  const serializedArticle = extractSerializedAsyncData(res.body, 'article-category-main')
  assert.ok(Array.isArray(serializedNav) && serializedNav.some((n) => n.label === navLabel), '序列化 nav-tree-main 包含商品分类')
  assert.ok(Array.isArray(serializedArticle) && serializedArticle.some((n) => n.label === articleLabel), '序列化 article-category-main 包含文章分类')
})

test('SSR-PERF-01 单侧失败独立降级：商品分类失败与文章分类失败互不影响，且不残留上一请求数据', async (t) => {
  let mode = 'both-ok'
  const hits = { nav: 0, article: 0 }

  const mock = await startCategoryMockServer(({ res, pathname }) => {
    if (pathname === NAV_TREE_PATH) {
      hits.nav += 1
      if (mode === 'nav-fail') {
        sendJson(res, 500, { code: 500, msg: 'simulated nav failure' })
        return
      }
      const label = mode === 'both-ok' ? 'PREV_REQ_NAV_STALE' : 'SSR_PERF_NAV_SURVIVED'
      sendJson(res, 200, { code: 200, msg: 'ok', data: [{ id: 9301, label, langCode: 'nav-ok', children: [] }] })
      return
    }
    if (pathname === ARTICLE_CAT_PATH) {
      hits.article += 1
      if (mode === 'article-fail') {
        sendJson(res, 500, { code: 500, msg: 'simulated article failure' })
        return
      }
      const label = mode === 'both-ok' ? 'PREV_REQ_ARTICLE_STALE' : 'SSR_PERF_ARTICLE_SURVIVED'
      sendJson(res, 200, { code: 200, msg: 'ok', data: [{ id: 9401, label, langCode: 'article-ok' }] })
      return
    }
    sendJson(res, 404, { code: 404, msg: 'unexpected mock path' })
  })
  t.after(() => mock.close())

  const server = await startNitroServer({
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: mock.baseUrl,
  })
  t.after(() => server.stop())

  // 预热 1 次双成功请求，确保后续失败场景验证不残留上一请求数据
  const warmRes = await httpRequest(server.port, '/about-medwish', {
    host: 'www.medwish.com',
    'user-agent': UA.desktop,
  })
  assert.equal(warmRes.status, 200)
  assert.ok(warmRes.body.includes('PREV_REQ_NAV_STALE'))
  assert.ok(warmRes.body.includes('PREV_REQ_ARTICLE_STALE'))

  // 场景 1：商品分类失败（HTTP 500），文章分类成功
  mode = 'nav-fail'
  hits.nav = 0
  hits.article = 0
  const navFailRes = await httpRequest(server.port, '/about-medwish', {
    host: 'www.medwish.com',
    'user-agent': UA.desktop,
  })
  assert.equal(navFailRes.status, 200, '商品分类失败时页面仍返回 HTTP 200')
  assert.ok(navFailRes.body.includes('data-testid="static-page-about-medwish"'), '商品分类失败时保留正文')
  // 区分逻辑调用与 HTTP 500 重试：成功侧仅请求 1 次，失败侧至少请求 1 次（含 ofetch GET 5xx 重试）
  assert.equal(hits.article, 1, '文章分类成功侧仅 1 次 HTTP 请求')
  assert.ok(hits.nav >= 1, `商品分类失败侧产生 HTTP 请求（实测 ${hits.nav} 次，含 ofetch 5xx 重试）`)
  const footerAfterNavFail = extractSection(navFailRes.body, /<footer[^>]*class="[^"]*\bfooter-box\b[^"]*"[^>]*>/, '</footer>')
  assert.match(footerAfterNavFail, /<button[^>]*class="[^"]*\blink-box\b[^"]*"[^>]*>\s*SSR_PERF_ARTICLE_SURVIVED\s*<\/button>/, '文章分类按钮正常输出')
  assert.ok(!navFailRes.body.includes('PREV_REQ_NAV_STALE'), '不残留上一请求的商品分类数据')
  assert.deepEqual(extractSerializedAsyncData(navFailRes.body, 'nav-tree-main'), [], '失败侧 nav-tree-main 降级为空数组')
  const artDataAfterNavFail = extractSerializedAsyncData(navFailRes.body, 'article-category-main')
  assert.ok(Array.isArray(artDataAfterNavFail) && artDataAfterNavFail.some((n) => n.label === 'SSR_PERF_ARTICLE_SURVIVED'), '成功侧 article-category-main 序列化保留')

  // 场景 2：文章分类失败（HTTP 500），商品分类成功
  mode = 'article-fail'
  hits.nav = 0
  hits.article = 0
  const artFailRes = await httpRequest(server.port, '/about-medwish', {
    host: 'www.medwish.com',
    'user-agent': UA.desktop,
  })
  assert.equal(artFailRes.status, 200, '文章分类失败时页面仍返回 HTTP 200')
  assert.ok(artFailRes.body.includes('data-testid="static-page-about-medwish"'), '文章分类失败时保留正文')
  assert.equal(hits.nav, 1, '商品分类成功侧仅 1 次 HTTP 请求')
  assert.ok(hits.article >= 1, `文章分类失败侧产生 HTTP 请求（实测 ${hits.article} 次，含 ofetch 5xx 重试）`)
  const navAfterArtFail = extractSection(artFailRes.body, /<div[^>]*class="[^"]*\bnav-one\b[^"]*"[^>]*>/, '</div>')
  assert.match(navAfterArtFail, /<button[^>]*class="[^"]*\bnav-one-item\b[^"]*"[^>]*>\s*SSR_PERF_NAV_SURVIVED\s*<\/button>/, '商品分类导航按钮正常输出')
  assert.ok(!artFailRes.body.includes('PREV_REQ_ARTICLE_STALE') && !artFailRes.body.includes('SSR_PERF_ARTICLE_SURVIVED'), '不残留上一请求的文章分类数据')
  assert.deepEqual(extractSerializedAsyncData(artFailRes.body, 'article-category-main'), [], '失败侧 article-category-main 降级为空数组')
  const navDataAfterArtFail = extractSerializedAsyncData(artFailRes.body, 'nav-tree-main')
  assert.ok(Array.isArray(navDataAfterArtFail) && navDataAfterArtFail.some((n) => n.label === 'SSR_PERF_NAV_SURVIVED'), '成功侧 nav-tree-main 序列化保留')
})
