import assert from 'node:assert/strict'
import test from 'node:test'
import { extractSiteState, startNitroServer } from './helpers/http.mjs'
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
