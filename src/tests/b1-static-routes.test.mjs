import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { findChrome, launchBrowserSession, withHostProxy } from './helpers/cdp-browser.mjs'
import { extractSiteState, httpRequest, startNitroServer } from './helpers/http.mjs'

/**
 * B1.6 维度1：Main/MX 全部静态路由与页面（路由正确、SSR 200、正文直出、链接正确、
 *            Main/MX 路径隔离、图片/静态资源加载、无重复路由及错误跳转）。
 * B1.6 维度2：PC/H5 六档视口（1920×1080 / 1366×768 / 1000×800 / 390×844 / 375×667 / 750×1000）
 *            响应式布局、750px 断点行为、手机/平板/桌面 UA 设备检测验证。
 * 复用现有 SSR Harness（startNitroServer + httpRequest + extractSiteState）与真实 Chrome 驱动。
 */
const rootDir = resolve(import.meta.dirname, '..')
const chromePath = findChrome()

/** 11 个已迁移静态页（逻辑路径；保留 pntellectual 原始拼写） */
const STATIC_PAGES = [
  'about-medwish',
  'contact-us',
  'certifications',
  'privacy-policy',
  'terms-and-conditions',
  'shipping-policy',
  'return-and-refund-policy',
  'transaction-rules',
  'pntellectual-property-policy',
  'logistics-terms',
  'level-rules',
]

const nuxtPublicDir = join(rootDir, '.output', 'public', '_nuxt')

/** 在 .output/public/_nuxt 中按文件 stem+ext 定位带内容 hash 的产物 */
const findNuxtAsset = (baseName) => {
  const stem = baseName.replace(/\.[^.]+$/, '')
  const ext = baseName.slice(stem.length)
  return readdirSync(nuxtPublicDir).find((f) => f.startsWith(stem) && f.endsWith(ext)) ?? null
}

// 从 SSR HTML 的 Nuxt Payload（window.__NUXT_DATA__，devalue 引用序列化）中解析真实序列化的 device state。
// devalue 把对象属性值编码为扁平数组索引，必须按引用解析，不能靠正则匹配字面量。
const parseNuxtPayload = (body) => {
  const html = body
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return null
  const pool = JSON.parse(m[1].trim())
  const resolve = (ref) => (typeof ref === 'number' ? pool[ref] : ref)
  return { pool, resolve }
}

/** 读取 useDevice 的 device state（SSR UA 估算类型） */
const extractDeviceType = (body) => {
  const parsed = parseNuxtPayload(body)
  if (!parsed) return null
  const { pool, resolve } = parsed
  const di = pool.findIndex((x) => x && typeof x === 'object' && 'estimatedWidth' in x && 'source' in x)
  if (di < 0) return null
  return resolve(pool[di].type)
}

test('B1.6 静态路由：11 页 Main/MX 共 22 URL 路由正确、SSR 200、正文直出、Main/MX 路径隔离、无重复路由', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  const cases = []
  for (const slug of STATIC_PAGES) {
    cases.push({ label: `Main /${slug}`, host: 'www.medwish.com', path: `/${slug}`, siteCode: 'main', basePath: '' })
    cases.push({ label: `MX /mx/${slug}`, host: 'www.medwish.com', path: `/mx/${slug}`, siteCode: 'mx', basePath: '/mx' })
    cases.push({ label: `MX独立域名 /${slug}`, host: 'mx.medwish.test', path: `/${slug}`, siteCode: 'mx', basePath: '' })
  }

  for (const c of cases) {
    const res = await httpRequest(server.port, c.path, { host: c.host })
    assert.equal(res.status, 200, `[${c.label}] SSR 返回 HTTP 200`)
    assert.ok(res.body.includes('id="__nuxt"'), `[${c.label}] SSR 直出应用根节点`)
    assert.ok(res.body.length > 2000, `[${c.label}] SSR 直出非空正文`)
    // Main/MX 路径隔离：序列化站点上下文必须为本请求站点，绝不串站
    const ctx = extractSiteState(res.body)
    assert.ok(ctx, `[${c.label}] 可解析站点上下文`)
    assert.equal(ctx.siteCode, c.siteCode, `[${c.label}] siteCode=${c.siteCode}（Main/MX 路径隔离）`)
    assert.equal(ctx.requestBasePath, c.basePath, `[${c.label}] requestBasePath=${c.basePath || '(空)'}（子路径/独立域名隔离）`)
    // Canonical 路径正确
    const expectedCanonical = `https://www.medwish.com${c.siteCode === 'mx' ? '/mx' : ''}/${c.path.split('/').filter(Boolean).pop()}`
    assert.equal(ctx.canonicalUrl, expectedCanonical, `[${c.label}] canonicalUrl 路径正确`)
    // 无报错 / 服务器绝对路径 / window|document undefined
    assert.ok(!/file:\/\/[A-Za-z]:[\\/]/.test(res.body), `[${c.label}] 不泄漏构建机绝对路径`)
    assert.ok(!/Cannot find module|window is not defined|document is not defined/.test(res.body),
      `[${c.label}] 无 window/document undefined 运行时错误`)
  }

  // 无重复路由：11 个逻辑 slug 唯一；MX 克隆 path/name 唯一由 config/mx-routes 强校验（mx-routes.test.mjs 覆盖）
  assert.equal(new Set(STATIC_PAGES).size, STATIC_PAGES.length, '11 个静态页 slug 无重复')

  // 无错误跳转：已迁移页不得返回 404/500
  for (const slug of STATIC_PAGES) {
    const r = await httpRequest(server.port, `/${slug}`, { host: 'www.medwish.com' })
    assert.notEqual(r.status, 404, `[${slug}] 已迁移页不得返回 404`)
    assert.notEqual(r.status, 500, `[${slug}] 已迁移页不得返回 500`)
  }
})

test('B1.6 静态资源：页面引用的图片与构建 chunk 可正常加载（HTTP 200，Content-Type 正确）', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  // 静态页面实际引用的图片产物。注：about-medwish 6 张 + contact-us fly.png（6841B > 4KB Vite
  // assetsInlineLimit，生成独立 /_nuxt/ 产物）；hours.png（2841B < 4KB）被内联为 data URI，不生成独立 URL。
  const expectedImages = ['about.jpg', 'aboutWrap.png', 'aboutjpg1.png', 'aboutjpg2.jpg', 'aboutjpg3.jpg', 'aboutjpg4.jpg', 'fly.png']
  for (const name of expectedImages) {
    const file = findNuxtAsset(name)
    assert.ok(file, `[资源] _nuxt 下存在产物 ${name}`)
    const res = await httpRequest(server.port, `/_nuxt/${file}`, { host: 'www.medwish.com' })
    assert.equal(res.status, 200, `[资源] /_nuxt/${file} 返回 200`)
    assert.match(res.headers['content-type'] ?? '', /image\//, `[资源] /_nuxt/${file} Content-Type 为 image/*`)
  }

  // hours.png 被内联（无独立 /_nuxt/ 产物），验证其作为 data URI 出现在 Contact Us SSR HTML 中
  const contactRes = await httpRequest(server.port, '/contact-us', { host: 'www.medwish.com' })
  assert.ok(!findNuxtAsset('hours.png'), '[资源] hours.png 按 <4KB 内联语义不生成独立 /_nuxt 产物')
  assert.ok(contactRes.body.includes('data:image/png;base64'), '[资源] Contact Us SSR HTML 内联 hours.png（data:image/png;base64）')

  // SSR HTML 中以 /_nuxt/ 绝对路径引用图片（客户端可加载）
  const aboutRes = await httpRequest(server.port, '/about-medwish', { host: 'www.medwish.com' })
  assert.ok(aboutRes.body.includes('/_nuxt/'), '[资源] About 页 SSR HTML 引用 /_nuxt/ 构建资源')
})

test('B1.6 PC/H5 六档视口：1920/1366/1000/390/375/750 布局、750px 断点、PC/H5 结构显隐正确', { timeout: 120000 }, async (t) => {
  assert.ok(chromePath, 'B1.6 响应式测试需要本机 Chrome/Edge')
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())

    const viewports = [
      { width: 1920, height: 1080, mobile: false, label: 'PC 1920×1080' },
      { width: 1366, height: 768, mobile: false, label: 'PC 1366×768' },
      { width: 1000, height: 800, mobile: false, label: 'PC 1000×800' },
      { width: 390, height: 844, mobile: true, label: 'H5 390×844' },
      { width: 375, height: 667, mobile: true, label: 'H5 375×667' },
      { width: 750, height: 1000, mobile: true, label: 'H5 750×1000（750 断点）' },
    ]

    for (const vp of viewports) {
      await browser.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile })
      await browser.navigate('http://www.medwish.com/')
      const state = await browser.evalInPage(`({
        innerWidth: window.innerWidth,
        hasPcHeader: Boolean(document.querySelector('.com-head:not(.com-head-warp)')),
        hasMobileHeader: Boolean(document.querySelector('.com-head-warp')),
        hasTabbar: Boolean(document.querySelector('.com-footer-warp')),
        hasPcFooter: Boolean(document.querySelector('.footer-box')),
        horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      })`)
      const expectPc = vp.width > 750
      assert.equal(state.innerWidth, vp.width, `[${vp.label}] innerWidth 等于视口宽`)
      assert.equal(state.hasPcHeader, expectPc, `[${vp.label}] PC Header(.com-head) 显隐符合 750 断点`)
      assert.equal(state.hasMobileHeader, !expectPc, `[${vp.label}] H5 Header(.com-head-warp) 显隐符合 750 断点`)
      assert.equal(state.hasTabbar, !expectPc, `[${vp.label}] H5 Tabbar(.com-footer-warp) 显隐符合 750 断点`)
      assert.equal(state.hasPcFooter, expectPc, `[${vp.label}] PC Footer(.footer-box) 显隐符合 750 断点`)
      assert.equal(state.horizontalOverflow, false, `[${vp.label}] 无横向溢出`)
    }

    // 750px 断点边界：>750 为 PC、<=750 为 H5（750 本身属 H5）
    for (const [w, expectPc] of [[751, true], [750, false]]) {
      await browser.send('Emulation.setDeviceMetricsOverride', { width: w, height: 800, deviceScaleFactor: 1, mobile: !expectPc })
      await browser.navigate('http://www.medwish.com/')
      const s = await browser.evalInPage(`({
        isPc: window.innerWidth > 750,
        hasMobileHeader: Boolean(document.querySelector('.com-head-warp')),
      })`)
      assert.equal(s.isPc, expectPc, `[750 断点 ${w}px] winW>750 判定`)
      assert.equal(s.hasMobileHeader, !expectPc, `[750 断点 ${w}px] H5 导航显隐`)
    }
  })
})

test('B1.6 设备检测：手机/平板/桌面 UA 组合 SSR 估算 device 类型正确、Hydration 一致、无 window/document undefined', { timeout: 120000 }, async (t) => {
  assert.ok(chromePath, 'B1.6 设备检测测试需要本机 Chrome/Edge')
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  const UA = {
    mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    tablet: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  }

  // SSR：不同 UA 均 200，且估算 device 类型已序列化到 Nuxt Payload；无 window/document undefined（维度4 设备隔离的单请求基础）
  const results = {}
  for (const [key, ua] of Object.entries(UA)) {
    const res = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': ua })
    assert.equal(res.status, 200, `[设备] ${key} UA SSR 200`)
    assert.ok(!/window is not defined|document is not defined/.test(res.body), `[设备] ${key} UA 无 window/document undefined`)
    results[key] = res.body
  }
  // useDevice 策略：mobile UA→mobile；tablet / desktop UA→pc（无独立 tablet 类型，平板归 pc）。
  // 断言真实 SSR Payload 序列化的 device 类型（非仅 HTTP 200）。
  assert.equal(extractDeviceType(results.mobile), 'mobile', '[设备] 手机 UA 序列化 device.type=mobile')
  assert.equal(extractDeviceType(results.tablet), 'pc', '[设备] 平板 UA 按已批准策略归 pc（无独立 tablet 类型）')
  assert.equal(extractDeviceType(results.desktop), 'pc', '[设备] 桌面 UA 序列化 device.type=pc')

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())

    // 手机 UA + 手机视口直出 H5
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await browser.send('Network.setUserAgentOverride', { userAgent: UA.mobile })
    await browser.navigate('http://www.medwish.com/')
    const mState = await browser.evalInPage(`({
      hasMobileHeader: Boolean(document.querySelector('.com-head-warp')),
      warnings: (window.__vueWarnings ?? []).length,
    })`)
    assert.equal(mState.hasMobileHeader, true, '[设备] 手机 UA 直出 H5 Header')
    assert.equal(mState.warnings, 0, '[设备] 手机 UA 零 Hydration/Vue 告警')

    // 桌面 UA + 桌面视口直出 PC
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    await browser.send('Network.setUserAgentOverride', { userAgent: UA.desktop })
    await browser.navigate('http://www.medwish.com/')
    const dState = await browser.evalInPage(`({
      hasPcHeader: Boolean(document.querySelector('.com-head:not(.com-head-warp)')),
      warnings: (window.__vueWarnings ?? []).length,
    })`)
    assert.equal(dState.hasPcHeader, true, '[设备] 桌面 UA 直出 PC Header')
    assert.equal(dState.warnings, 0, '[设备] 桌面 UA 零 Hydration/Vue 告警')

    // 桌面 UA 缩窗至 <=750 自动切 H5（客户端 rem/device 更新）
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 700, height: 900, deviceScaleFactor: 1, mobile: true })
    await new Promise((r) => setTimeout(r, 300))
    const resized = await browser.evalInPage(`({
      hasMobileHeader: Boolean(document.querySelector('.com-head-warp')),
    })`)
    assert.equal(resized.hasMobileHeader, true, '[设备] 桌面 UA 缩窗至 <=750 自动切换 H5')
  })
})
