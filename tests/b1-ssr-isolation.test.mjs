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
 * 重点验证：站点/设备状态互不污染；登录 Token 不回显泄漏；SSR HTML/Payload 不串站。
 *
 * 说明：B1.5 已确认 SSR 序列化的 pinia currency 恒为站点默认（SSR 首渲染不写币种偏好进 store state，
 * Cookie 币种在客户端 initializeCurrencyForSite 生效），故 SSR 币种并发“互不污染”天然成立（无共享可变状态），
 * 此处不再对恒为默认值的字段重复断言；币种 Cookie 隔离由客户端实测（b1-currency / b1-category-currency-browser）覆盖。
 */

/** 从 SSR payload 中解析 device store 的估算类型/宽度（真实 UA 驱动的 SSR 估算） */
const extractDeviceEstimate = (body) => {
  const match = body.match(/"estimatedWidth":\d+,"source":\d+\},\\"([a-z]+)\\",(\d+),\\"ua\\"/)
    ?? body.match(/"estimatedWidth":\d+,"source":\d+\},"([a-z]+)",(\d+),"ua"/)
  if (!match) return null
  return { type: match[1], width: Number(match[2]) }
}

const UA = {
  mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  tablet: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
}

test('B1.6 SSR 并发隔离：Main/MX 多请求真实同发，站点/设备/币种上下文互不污染、登录 Token 不回显、HTML/Payload 不串站', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  // 期望：每个请求的 siteCode / basePath / device 类型；token 仅作注入，不得回显
  const specs = [
    { label: 'Main桌面', host: 'www.medwish.com', path: '/', siteCode: 'main', basePath: '', ua: UA.desktop, cookie: 'mw_currency_main=USD', token: null, expectDevice: 'pc' },
    { label: 'Main手机', host: 'www.medwish.com', path: '/', siteCode: 'main', basePath: '', ua: UA.mobile, cookie: 'mw_currency_main=USD', token: null, expectDevice: 'mobile' },
    { label: 'MX子路径桌面', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', basePath: '/mx', ua: UA.desktop, cookie: 'mw_currency_mx=MXN', token: 'TOKEN_MAIN_USER_1', expectDevice: 'pc' },
    { label: 'MX独立域名手机', host: 'mx.medwish.test', path: '/', siteCode: 'mx', basePath: '', ua: UA.mobile, cookie: 'mw_currency_mx=MXN', token: null, expectDevice: 'mobile' },
    { label: 'Main平板', host: 'www.medwish.com', path: '/', siteCode: 'main', basePath: '', ua: UA.tablet, cookie: 'mw_currency_main=USD', token: 'TOKEN_ADMIN_9', expectDevice: 'pc' },
    { label: 'MX子路径平板', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', basePath: '/mx', ua: UA.tablet, cookie: 'mw_currency_mx=MXN', token: null, expectDevice: 'pc' },
  ]

  // runBoundBatch 需要 { port, path, host, headers }；把业务期望通过 label 关联回来
  const cases = specs.map((s) => ({
    port: server.port,
    path: s.path,
    host: s.host,
    headers: { 'user-agent': s.ua, ...(s.cookie ? { cookie: s.cookie } : {}), ...(s.token ? { 'x-access-token': s.token } : {}) },
    label: s.label,
  }))

  const batch = await runBoundBatch(cases)
  assert.equal(batch.overlap.peakConcurrency, specs.length, '所有请求真实并发同时在途（Barrier 全量放行）')
  assert.equal(batch.results.length, specs.length, '每个请求都有响应')

  // 按 label 顺序对应 specs（runBoundBatch 保持 cases 顺序）
  const results = batch.results.map((res, i) => ({ ...specs[i], res }))

  for (const { label, res } of results) {
    assert.equal(res.status, 200, `[${label}] 并发下 SSR 返回 200`)
  }

  // 站点状态隔离：每个响应的站点上下文必须是它自己的请求站点，绝不串站
  for (const { label, res, siteCode, basePath } of results) {
    const ctx = extractSiteState(res.body)
    assert.ok(ctx, `[${label}] 并发下可解析站点上下文`)
    assert.equal(ctx.siteCode, siteCode, `[${label}] 并发下 siteCode=${siteCode}（不串站）`)
    assert.equal(ctx.requestBasePath, basePath, `[${label}] 并发下 requestBasePath 正确`)
    // 币种上下文为本站点默认（SSR 恒为默认；并发下不得被其它请求的币种 Cookie 污染成非默认）
    const expectedDefault = siteCode === 'mx' ? 'MXN' : 'USD'
    assert.equal(ctx.currency, expectedDefault, `[${label}] 并发下 SSR 币种=站点默认 ${expectedDefault}（不受他请求币种 Cookie 污染）`)
  }

  // 设备状态隔离：每个响应按自身 UA 估算 device 类型，不同 UA 不得互相污染
  for (const { label, res, expectDevice } of results) {
    const dev = extractDeviceEstimate(res.body)
    assert.ok(dev, `[${label}] 并发下可解析 device 估算`)
    assert.equal(dev.type, expectDevice, `[${label}] 并发下 device.type=${expectDevice}（UA 隔离）`)
  }

  // 登录状态隔离：任一响应都不得回显他人 Token / 请求 Cookie 原文
  for (const { label, res } of results) {
    assert.ok(!res.body.includes('TOKEN_MAIN_USER_1'), `[${label}] 不泄漏 TOKEN_MAIN_USER_1`)
    assert.ok(!res.body.includes('TOKEN_ADMIN_9'), `[${label}] 不泄漏 TOKEN_ADMIN_9`)
    assert.ok(!res.body.includes('mw_currency_main='), `[${label}] 不回显请求 Cookie 原文`)
    assert.ok(!res.body.includes('mw_currency_mx='), `[${label}] 不回显请求 Cookie 原文`)
  }

  // 无运行时错误 / 绝对路径泄漏（并发压力下 Nitro 不抛错）
  for (const { label, res } of results) {
    assert.ok(!/window is not defined|document is not defined|Cannot find module/.test(res.body), `[${label}] 并发下无运行时错误`)
    assert.ok(!/file:\/\/[A-Za-z]:[\\/]/.test(res.body), `[${label}] 并发下不泄漏构建机绝对路径`)
  }
})

test('B1.6 SSR 并发隔离：静态页 + 混合路径并发互不污染、Token 不泄漏', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  const entries = [
    { label: 'Main/about', host: 'www.medwish.com', path: '/about-medwish', siteCode: 'main', basePath: '', ua: UA.desktop, cookie: 'mw_currency_main=USD', token: null },
    { label: 'MX/privacy', host: 'www.medwish.com', path: '/mx/privacy-policy', siteCode: 'mx', basePath: '/mx', ua: UA.mobile, cookie: 'mw_currency_mx=MXN', token: 'TOKEN_USER_X' },
    { label: 'Main/contact', host: 'www.medwish.com', path: '/contact-us', siteCode: 'main', basePath: '', ua: UA.tablet, cookie: 'mw_currency_main=USD', token: null },
    { label: 'MX域名/level', host: 'mx.medwish.test', path: '/level-rules', siteCode: 'mx', basePath: '', ua: UA.desktop, cookie: 'mw_currency_mx=MXN', token: null },
    { label: 'Main/terms', host: 'www.medwish.com', path: '/terms-and-conditions', siteCode: 'main', basePath: '', ua: UA.mobile, cookie: 'mw_currency_main=USD', token: null },
  ]

  const cases = entries.map((e) => ({
    port: server.port,
    path: e.path,
    host: e.host,
    headers: { 'user-agent': e.ua, ...(e.cookie ? { cookie: e.cookie } : {}), ...(e.token ? { 'x-access-token': e.token } : {}) },
    label: e.label,
  }))

  const batch = await runBoundBatch(cases)
  const results = batch.results.map((res, i) => ({ ...entries[i], res }))

  for (const { label, res, siteCode, basePath } of results) {
    assert.equal(res.status, 200, `[${label}] 并发静态页 SSR 200`)
    const ctx = extractSiteState(res.body)
    assert.equal(ctx.siteCode, siteCode, `[${label}] 并发静态页站点隔离`)
    assert.equal(ctx.requestBasePath, basePath, `[${label}] 并发静态页 basePath 隔离`)
    assert.ok(!res.body.includes('TOKEN_USER_X'), `[${label}] 不泄漏 Token`)
    assert.ok(!/window is not defined|document is not defined/.test(res.body), `[${label}] 并发下无运行时错误`)
  }
})
