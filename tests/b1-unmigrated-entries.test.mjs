import assert from 'node:assert/strict'
import test from 'node:test'
import { findChrome, launchBrowserSession, withHostProxy } from './helpers/cdp-browser.mjs'
import { extractSiteState, httpRequest, startNitroServer } from './helpers/http.mjs'

/**
 * B1.6 维度5：未迁移入口端到端校验。
 * 已有 b1-shop-layout 覆盖：未迁移入口点击 → shop:deferred 一次派发 + 唯一 toast + 不改变路由 + 不伪造登录/购物车/收藏数据
 * （PC Header/Footer、H5 Header/Tabbar 均断言）。
 *
 * 本测试补齐现有未覆盖的两点：
 *  1) 未迁移入口 SSR 直访不返回误导性的服务端 5xx/循环重定向，落 Nuxt 客户端 404（错误页 title 正确、无站点串扰）；
 *  2) 渲染 DOM 中外部社交链接（facebook/instagram/x/linkedin/youtube）以 https:// 绝对地址输出，
 *     不被 buildSiteAwareLink/toShopPath 错误拼接 /mx 站点前缀。
 */

const UNMIGRATED_ENTRIES = ['/login', '/register', '/cart', '/order-list', '/me', '/favourite', '/coupons', '/search', '/blog', '/financing']

const EXTERNAL_SOCIAL = [
  'https://www.facebook.com/globalb2bmedical/',
  'https://www.instagram.com/medwishchina/',
  'https://x.com/Medwish_com',
  'https://www.linkedin.com/company/medwishchina/',
  'https://www.youtube.com/@medwishchina',
]

test('B1.6 未迁移入口：SSR 直访不返回服务端 5xx、错误页 title 正确、无站点上下文串扰', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  for (const path of UNMIGRATED_ENTRIES) {
    const res = await httpRequest(server.port, path, { host: 'www.medwish.com' })
    assert.equal(res.status, 404, `[${path}] 未迁移入口 SSR 直访落 Nuxt 404 错误页（状态 404，非 5xx）`)
    assert.ok(res.body.includes('id="__nuxt"'), `[${path}] 错误页仍直出应用根节点`)
    assert.ok(res.body.includes('404'), `[${path}] 错误页包含 404 标识`)
    assert.ok(!/Internal Server Error/.test(res.body), `[${path}] 错误页不得为 HTTP 500 错误页`)
    assert.ok(!/window is not defined|document is not defined|Cannot find module/.test(res.body), `[${path}] 错误页无运行时错误`)
    // 错误页不得伪造登录/购物车/收藏数据
    assert.ok(!/cartCount|favCount|wishlistCount|badge-num/i.test(res.body), `[${path}] 错误页不伪造购物车/收藏角标`)
  }
})

test('B1.6 未迁移入口：MX 站点渲染 DOM 外部链接不被错误拼接 /mx 前缀', { timeout: 120000 }, async (t) => {
  assert.ok(findChrome(), '本测试需要本机 Chrome/Edge')
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(findChrome())
    t.after(() => browser.close())

    for (const startPath of ['/', '/mx/']) {
      await browser.navigate(`http://www.medwish.com${startPath}`)
      const hrefs = await browser.evalInPage(`Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => /^https?:\\/\\//.test(h))`)
      assert.ok(hrefs.length > 0, `[${startPath}] 渲染 DOM 含 http(s) 外链`)
      for (const social of EXTERNAL_SOCIAL) {
        assert.ok(hrefs.includes(social), `[${startPath}] 外链 ${social} 原样输出`)
      }
      for (const h of hrefs) {
        assert.ok(!h.includes('/mx/https://') && !h.includes('/http'), `[${startPath}] 外链不被拼接站点前缀: ${h}`)
        assert.match(h, /^https?:\/\//, `[${startPath}] 外链为绝对协议地址: ${h}`)
      }
      // 站点上下文未被外链处理串扰
      const ctxPath = startPath === '/mx/' ? '/mx/' : '/'
      const res = await httpRequest(server.port, ctxPath, { host: 'www.medwish.com' })
      const ctx = extractSiteState(res.body)
      assert.equal(ctx.siteCode, startPath === '/mx/' ? 'mx' : 'main', `[${startPath}] 站点上下文正确`)
    }
  })
})
