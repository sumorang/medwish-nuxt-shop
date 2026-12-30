import assert from 'node:assert/strict'
import test from 'node:test'
import { httpRequest, startNitroServer } from './helpers/http.mjs'
import {
  findChrome,
  getBrowserVersion,
  launchBrowserSession,
  waitFor,
  withHostProxy,
} from './helpers/cdp-browser.mjs'

const chromePath = findChrome()

const startProdServer = () =>
  startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
  })

const getNuxtAppExpr = `(() => {
  const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
  if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
  const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router ?? window.$nuxt?.$router;
  const route = router?.currentRoute?.value;
  const pinia = nuxtApp.$pinia ?? nuxtApp.vueApp?.config?.globalProperties?.$pinia ?? window.$nuxt?.$pinia;
  return { hooks: nuxtApp.hooks, router, route, pinia };
})()`

const serializeTarget = (expr) => expr

test('B1.1 生产 SSR 首屏：PC/H5 结构、Main/MX 币种默认值序列化、不写 Cookie、SSR 请求隔离', async (t) => {
  const server = await startProdServer()
  t.after(() => server.stop())

  const pcUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
  const mobileUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'

  for (const [label, headers, host, path, expectedSite, expectedCurrency, isPc] of [
    ['Main PC', { Host: 'www.medwish.com', 'User-Agent': pcUa }, 'www.medwish.com', '/', 'main', 'USD', true],
    ['Main H5', { Host: 'www.medwish.com', 'User-Agent': mobileUa }, 'www.medwish.com', '/index', 'main', 'USD', false],
    ['Main H5 root', { Host: 'www.medwish.com', 'User-Agent': mobileUa }, 'www.medwish.com', '/', 'main', 'USD', false],
    ['MX 子路径 H5', { Host: 'www.medwish.com', 'User-Agent': mobileUa }, 'www.medwish.com', '/mx/', 'mx', 'MXN', false],
    ['MX 子路径 PC', { Host: 'www.medwish.com', 'User-Agent': pcUa }, 'www.medwish.com', '/mx/', 'mx', 'MXN', true],
    ['MX 独立域名 PC', { Host: 'mx.medwish.test', 'User-Agent': pcUa }, 'mx.medwish.test', '/', 'mx', 'MXN', true],
    ['MX 独立域名 H5', { Host: 'mx.medwish.test', 'User-Agent': mobileUa }, 'mx.medwish.test', '/', 'mx', 'MXN', false],
  ]) {
    const res = await httpRequest(server.port, path, headers)
    assert.equal(res.status, 200, `[${label}] HTTP 200`)
    const html = res.body
    assert.equal(/__NUXT_DATA__/.test(html), true, `[${label}] 包含 Nuxt SSR 序列化数据`)

    // 站点默认币种：通过 SSR 序列化 Pinia store 状态验证（兼容 devalue 索引引用）
    assert.match(html, /"currencyInitializedForSite"/, `[${label}] 序列化币种初始化站点`)
    assert.equal(html.includes(`"${expectedCurrency}"`), true, `[${label}] 序列化包含默认币种 ${expectedCurrency}`)
    assert.equal(html.includes(`"${expectedSite}"`), true, `[${label}] 序列化包含站点 ${expectedSite}`)

    const setCookie = res.headers['set-cookie'] ?? []
    assert.equal(
      setCookie.some((item) => /currency|googtrans/i.test(item)),
      false,
      `[${label}] B1.1 不得写入币种或翻译 Cookie`
    )

    if (isPc) {
      assert.match(html, /<header class="com-head"/, `[${label}] SSR 直出 PC Header`)
      assert.match(html, /class="footer-box/, `[${label}] SSR 直出 PC Footer`)
      assert.doesNotMatch(html, /class="com-footer-warp/, `[${label}] PC 不渲染 H5 Tabbar`)
      assert.doesNotMatch(html, /class="com-head-warp/, `[${label}] PC 不渲染 H5 Header`)
    } else {
      const header = Array.from(html.matchAll(/<div\b[^>]*\bclass="([^"]*)"/g), m => m[1].split(/\s+/))
        .find(classes => classes.includes('com-head-warp'))
      assert.ok(header?.includes('is-transparent'), `[${label}] SSR 首页 H5 Header 顶部透明叠加`)
      assert.match(html, /class="com-footer-warp/, `[${label}] SSR 直出 H5 Tabbar`)
      assert.doesNotMatch(html, /class="footer-box/, `[${label}] H5 不渲染 PC Footer`)
      assert.doesNotMatch(html, /<header class="com-head"/, `[${label}] H5 不渲染 PC Header`)
    }
    assert.equal(html.includes('data-testid="shop-deferred-toast"'), false, `[${label}] 初始不显示轻提示`)
  }

  // 混合并发 SSR 验证币种与站点状态零串扰
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) => {
      const isMx = i % 2 === 1
      const isMobile = i % 4 >= 2
      return httpRequest(
        server.port,
        isMx ? '/mx/' : '/',
        { Host: 'www.medwish.com', 'User-Agent': isMobile ? mobileUa : pcUa }
      ).then((res) => ({ isMx, isMobile, res }))
    })
  )
  for (const { isMx, isMobile, res } of results) {
    assert.equal(res.status, 200)
    assert.equal(res.body.includes(`"${isMx ? 'MXN' : 'USD'}"`), true)
    if (isMobile) {
      assert.match(res.body, /class="com-footer-warp/)
    } else {
      assert.match(res.body, /class="com-head/)
    }
  }
})

test('B1.1 真实浏览器：PC/H5 响应式布局、未迁移入口轻提示唯一且不跳 404、Hook payload、Hydration 零告警', async (t) => {
  assert.ok(chromePath, 'B1.1 requires local Chrome or Edge for real-browser verification')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async (proxy) => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())

    const assertNoVueWarnings = async (label) => {
      const warnings = await browser.evalInPage('window.__vueWarnings')
      const hydration = warnings.filter((w) => /hydration|mismatch/i.test(w))
      assert.deepEqual(hydration, [], `[${label}] 不得出现 Hydration / mismatch 告警: ${hydration.join(' | ')}`)
    }

    const setViewport = async (width, height) => {
      await browser.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width <= 750,
      })
      await browser.waitTwoFrames()
    }

    // Legacy H5 home contract: transparent over the first slide at y=0,
    // theme green once scrolled, and transparent again on returning to the top.
    const assertMobileHomeHeader = async (label) => {
      const readHeader = `(() => {
        const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
        const header = document.querySelector('.com-head-warp');
        if (!app || app.isHydrating !== false || !header) return null;
        return { y: window.scrollY, transparent: header.classList.contains('is-transparent'),
          background: getComputedStyle(header).backgroundColor };
      })()`
      const waitHeader = async (atTop) => {
        await browser.waitOrThrow(async () => {
          const state = await browser.evalInPage(readHeader)
          if (!state) return null
          return (atTop ? state.y === 0 : state.y > 0)
            && state.transparent === atTop
            && state.background === (atTop ? 'rgba(0, 0, 0, 0)' : 'rgb(0, 128, 22)')
        }, `${label}: H5 header ${atTop ? 'transparent at top' : 'green after scrolling'}`)
      }
      await browser.evalInPage('window.scrollTo(0, 0); true')
      await waitHeader(true)
      // The first-screen-only homepage may not fill the viewport yet. A test-only
      // spacer makes a real scroll possible without changing product markup.
      await browser.evalInPage(`(() => {
        const spacer = document.createElement('div');
        spacer.id = 'qa-home-scroll-spacer';
        spacer.style.cssText = 'height: 160vh; pointer-events: none;';
        document.body.appendChild(spacer);
        window.scrollTo(0, 160);
        return true;
      })()`)
      try {
        await waitHeader(false)
        await browser.evalInPage('window.scrollTo(0, 0); true')
        await waitHeader(true)
      } finally {
        await browser.evalInPage("document.getElementById('qa-home-scroll-spacer')?.remove(); window.scrollTo(0, 0); true")
      }
    }

    const clickAndCaptureDeferred = async (selector, label) => {
      const result = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const beforePath = app.route?.fullPath;
        const payloads = [];
        const handler = (p) => payloads.push(p);
        app.hooks.hook('shop:deferred', handler);
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) {
          app.hooks.removeHook('shop:deferred', handler);
          return { ok: false, reason: 'element not found' };
        }
        const tag = el.tagName;
        const href = el.getAttribute('href');
        el.click();
        await new Promise((r) => setTimeout(r, 120));
        app.hooks.removeHook('shop:deferred', handler);
        const toasts = Array.from(document.querySelectorAll('[data-testid="shop-deferred-toast"]'));
        return {
          ok: true,
          tag,
          href,
          beforePath,
          afterPath: app.router?.currentRoute?.value?.fullPath ?? app.route?.fullPath,
          payloads,
          toastCount: toasts.length,
          toastText: toasts.map((t) => t.textContent.trim()),
        };
      })()`)
      assert.equal(result.ok, true, `[${label}] ${result.reason ?? ''}`)
      if (result.tag === 'BUTTON') {
        assert.equal(result.afterPath, result.beforePath, `[${label}] 未迁移入口不得改变路由或跳 404`)
        assert.equal(result.payloads.length, 1, `[${label}] notifyDeferred 只派发一次 shop:deferred`)
        assert.equal(result.toastCount, 1, `[${label}] LayoutDeferredFeatureHost 只渲染唯一轻提示`)
        assert.deepEqual(result.toastText, ['This feature will be available soon.'])
      } else {
        assert.equal(result.tag, 'A', `[${label}] 已迁移入口必须为 <a>`)
        assert.notEqual(result.afterPath, result.beforePath, `[${label}] 已迁移入口 SPA 导航到目标路由`)
        assert.deepEqual(result.payloads, [], `[${label}] 已迁移入口不派发 shop:deferred`)
      }
      return result
    }

    // 1. PC 端（1440px）
    await setViewport(1440, 900)
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.com-head') && document.querySelector('.footer-box'))`),
      'PC Header & Footer rendered'
    )
    const pcLayout = await browser.evalInPage(serializeTarget(`(() => {
      const header = document.querySelector('.com-head').getBoundingClientRect();
      const logo = document.querySelector('.layout-logo img').getBoundingClientRect();
      const search = document.querySelector('.layout-search-box input').getBoundingClientRect();
      const footer = document.querySelector('.footer-box').getBoundingClientRect();
      const currency = document.querySelector('[data-testid="currency-trigger"]');
      return {
        innerWidth: window.innerWidth,
        rootFontSize: document.documentElement.style.fontSize,
        headerTop: header.top,
        headerHeight: header.height,
        searchFrameWidth: document.querySelector('.layout-search-box').getBoundingClientRect().width,
        searchFrameTop: document.querySelector('.layout-search-box').getBoundingClientRect().top,
        logoHeight: logo.height,
        headerBadges: Array.from(document.querySelectorAll('.right-cont .badge-icon-box'), el => ({
          width: el.getBoundingClientRect().width,
          height: el.getBoundingClientRect().height,
          top: el.getBoundingClientRect().top,
          iconHeight: el.querySelector('.badge-img').getBoundingClientRect().height,
        })),
        logoWidth: logo.width,
        searchWidth: search.width,
        footerTop: footer.top,
        hasTabbar: Boolean(document.querySelector('.com-footer-warp')),
        hasMobileHeader: Boolean(document.querySelector('.com-head-warp')),
        currencyText: currency ? currency.textContent.trim() : document.querySelector('.right-cont').textContent,
      storeCurrency: ${getNuxtAppExpr}.pinia?.state?.value?.app?.currency ?? null,
        bannerScriptLoaded: Boolean(window.google?.translate?.TranslateElement) || Array.from(document.scripts).some((s) => /translate\.google/.test(s.src)),
        cookie: document.cookie,
      };
    })()`))
    assert.equal(pcLayout.innerWidth, 1440)
    assert.equal(pcLayout.rootFontSize, '75px', '1440px 下 rem 根字号为 75px')
    assert.equal(pcLayout.headerTop, 0, 'PC Header 固定顶部')
    assert.equal(pcLayout.headerHeight, 117, 'legacy PC header height')
    assert.equal(pcLayout.searchFrameWidth, 566, 'legacy PC search width at 1440px')
    assert.equal(pcLayout.searchFrameTop, 18, 'legacy PC search top inset')
    assert.equal(pcLayout.logoHeight, 29, 'legacy logo height')
    assert.equal(pcLayout.headerBadges.length, 6, 'all six legacy header entries')
    for (const badge of pcLayout.headerBadges) {
      assert.ok(badge.width >= 60, 'legacy header entry minimum width')
      assert.equal(badge.height, 45)
      assert.equal(badge.top, 18)
      assert.equal(badge.iconHeight, 24)
    }
    assert.ok(pcLayout.logoWidth > 80, 'PC Logo 正常展示')
    assert.ok(pcLayout.searchWidth > 200, 'PC 搜索框正常展示')
    assert.equal(pcLayout.hasTabbar, false)
    assert.equal(pcLayout.hasMobileHeader, false)
    assert.equal(pcLayout.currencyText, 'currency', 'PC 顶栏币种入口与旧站一致显示 currency 文案')
    assert.equal(pcLayout.storeCurrency, 'USD', 'Main PC Pinia 默认币种 USD')
    assert.equal(pcLayout.bannerScriptLoaded, true, 'B1.5 客户端加载 Google Translate 脚本（B1.1 不加载约束已被 B1.5 取代）')
    assert.equal(/currency|googtrans/i.test(pcLayout.cookie), false, '不写币种/翻译 Cookie')

    // PC 未迁移入口：购物车、收藏、登录按钮（先展开用户菜单）、搜索联想按钮、Footer 静态页
    for (const [selector, feature] of [
      ['[data-testid="cart-entry"]', 'cart'],
      ['[data-testid="fav-entry"]', 'favourite'],
      ['.layout-search-box .pic-btn', 'search'],
    ]) {
      const captured = await clickAndCaptureDeferred(selector, `PC ${feature}`)
      assert.equal(captured.payloads[0].feature, feature)
      assert.equal(captured.payloads[0].siteCode, 'main')
    }

    // 点击用户下拉中的 Login 按钮（受控展开后点击）
    // Legacy login menu opens on hover; the actual local sign-in logos are stacked.
    await browser.evalInPage(`document.querySelector('[data-testid="user-entry-trigger"]').closest('.layout-dropdown').dispatchEvent(new MouseEvent('mouseenter')); true`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`(() => {
        const root = document.querySelector('[data-testid="user-entry-trigger"]').closest('.layout-dropdown');
        const logos = Array.from(root.querySelectorAll('.social-btn img'));
        return root.querySelector('.dropdown-trigger').getAttribute('aria-expanded') === 'true'
          && root.querySelector('.dropdown-panel').getBoundingClientRect().height > 0
          && logos.length === 2
          && logos.every(img => img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().height === 24)
          && logos[1].getBoundingClientRect().top > logos[0].getBoundingClientRect().bottom;
      })()`),
      'legacy login menu opens on hover and displays original stacked social icons'
    )
    await browser.evalInPage(`document.querySelector('[data-testid="user-entry-trigger"]').closest('.layout-dropdown').dispatchEvent(new MouseEvent('mouseleave')); true`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`document.querySelector('[data-testid="user-entry-trigger"]').closest('.layout-dropdown').querySelector('.dropdown-trigger').getAttribute('aria-expanded') === 'false'`),
      'legacy login menu closes on mouse leave'
    )
    await browser.evalInPage(`document.querySelector('[data-testid="user-entry-trigger"]').click()`)
    await browser.waitTwoFrames()
    const loginCaptured = await clickAndCaptureDeferred('[data-testid="user-login-btn"]', 'PC Login')
    assert.equal(loginCaptured.payloads[0].feature, 'auth')
    assert.equal(loginCaptured.payloads[0].siteCode, 'main')

    // Footer 未迁移静态页点击（Financing）：保持 Deferred 轻提示，不改变路由
    const footerFinancing = await clickAndCaptureDeferred('[data-testid="footer-financing"]', 'PC Footer Financing')
    assert.equal(footerFinancing.tag, 'BUTTON')
    assert.equal(footerFinancing.payloads[0].feature, 'financing')
    assert.equal(footerFinancing.payloads[0].path, '/financing-services')
    assert.equal(footerFinancing.payloads[0].siteCode, 'main')

    // Footer 已迁移静态页点击（About Medwish.com）：B1.4 后渲染为真实 NuxtLink 并 SPA 导航
    const footerAbout = await clickAndCaptureDeferred('[data-testid="footer-about-medwish"]', 'PC Footer About')
    assert.equal(footerAbout.tag, 'A')
    assert.equal(footerAbout.href, '/about-medwish')
    assert.equal(footerAbout.afterPath, '/about-medwish')
    assert.deepEqual(footerAbout.payloads, [])
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="static-page-about-medwish"]'))`), 'PC Footer About 页面渲染')
    await browser.evalInPage(`${getNuxtAppExpr}.router.push('/')`)
    await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/'`))

    // 2. MX 子路径 PC：默认币种 MXN，Footer 链接带 /mx 前缀
    await browser.navigate('http://www.medwish.com/mx/')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('.footer-box'))`), 'MX PC Footer')
    const mxPc = await browser.evalInPage(serializeTarget(`({
      storeCurrency: ${getNuxtAppExpr}.pinia?.state?.value?.app?.currency ?? null,
      aboutTag: document.querySelector('[data-testid="footer-about-medwish"]')?.tagName ?? null,
      aboutHref: document.querySelector('[data-testid="footer-about-medwish"]')?.getAttribute('href') ?? null,
    })`))
    assert.equal(mxPc.storeCurrency, 'MXN', 'MX PC 默认币种 MXN')
    assert.equal(mxPc.aboutTag, 'A', 'MX Footer 已迁移静态页渲染为 NuxtLink')
    assert.equal(mxPc.aboutHref, '/mx/about-medwish', 'MX Footer 已迁移静态页使用 /mx 前缀链接')

    // 3. H5 端（375px）：Main 与 MX
    await setViewport(375, 812)
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.com-head-warp') && document.querySelector('.com-footer-warp'))`),
      'H5 Header & Tabbar rendered'
    )
    const h5Layout = await browser.evalInPage(serializeTarget(`(() => {
      const tabbar = document.querySelector('.com-footer-warp').getBoundingClientRect();
      const header = document.querySelector('.com-head-warp').getBoundingClientRect();
      return {
        rootFontSize: document.documentElement.style.fontSize,
        headerTop: header.top,
        headerWidth: Math.round(header.width),
        tabbarBottom: Math.round(tabbar.bottom),
        innerHeight: window.innerHeight,
        hasPcHeader: Boolean(document.querySelector('.com-head')),
        hasPcFooter: Boolean(document.querySelector('.footer-box')),
        tabbarText: document.querySelector('.com-footer-warp').textContent,
      };
    })()`))
    assert.equal(h5Layout.rootFontSize, '50px', '375px 下 rem 根字号为 50px')
    assert.equal(h5Layout.headerTop, 0)
    assert.equal(h5Layout.headerWidth, 375)
    assert.equal(h5Layout.tabbarBottom, h5Layout.innerHeight, 'H5 Tabbar 固定底部')
    assert.equal(h5Layout.hasPcHeader, false)
    assert.equal(h5Layout.hasPcFooter, false)
    assert.match(h5Layout.tabbarText, /Home/)
    assert.match(h5Layout.tabbarText, /Cart/)
    assert.match(h5Layout.tabbarText, /Me/)
    await assertMobileHomeHeader('Main H5')

    // H5 顶栏搜索图标（未迁移 /search）
    const h5Search = await clickAndCaptureDeferred('[data-testid="mobile-search-trigger"]', 'H5 Header Search')
    assert.equal(h5Search.payloads[0].feature, 'search')
    assert.equal(h5Search.payloads[0].path, '/search')

    // H5 分类抽屉打开与关闭
    const drawerCheck = await browser.evalInPage(`(async () => {
      const trigger = document.querySelector('[data-testid="mobile-category-trigger"]');
      if (!trigger) return { ok: false };
      trigger.click();
      await new Promise((r) => setTimeout(r, 100));
      const drawer = document.querySelector('.category-drawer');
      const text = drawer?.textContent ?? '';
      drawer?.querySelector('.drawer-mask')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return { ok: true, drawerExists: Boolean(drawer), bodyText: text };
    })()`)
    assert.equal(drawerCheck.ok, true, 'H5 分类抽屉触发按钮存在')
    assert.equal(drawerCheck.drawerExists, true, 'H5 分类抽屉容器正常打开')
    assert.match(drawerCheck.bodyText, /All|No categories available/i)

    // H5 Tabbar 未迁移入口（Cart / Me）
    const cartTab = await clickAndCaptureDeferred('[data-testid="tabbar-cart"]', 'H5 Tabbar Cart')
    assert.equal(cartTab.payloads[0].feature, 'cart')
    const meTab = await clickAndCaptureDeferred('[data-testid="tabbar-me"]', 'H5 Tabbar Me')
    assert.equal(meTab.payloads[0].feature, 'account')

    // H5 MX：默认币种 MXN + Home Tab 正确高亮
    await browser.navigate('http://mx.medwish.test/')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('.com-footer-warp'))`), 'MX H5 Tabbar')
    const mxH5 = await browser.evalInPage(serializeTarget(`({
      homeActive: document.querySelector('[data-testid="tabbar-home"]')?.classList.contains('active') ?? false,
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? null,
      appStore: (() => {
        const a = ${getNuxtAppExpr}.pinia?.state?.value?.app;
        return a ? { currency: a.currency, currencyInitializedForSite: a.currencyInitializedForSite } : null;
      })(),
    })`))
    assert.equal(mxH5.homeActive, true, 'MX H5 首页 Home Tab 高亮')
    assert.equal(mxH5.appStore?.currency, 'MXN', 'MX H5 默认币种 MXN')
    assert.equal(mxH5.canonical, 'https://www.medwish.com/mx/', 'MX 首页 Canonical 保持 M3.1 契约')

    await assertMobileHomeHeader('MX 独立域名 H5')
    await browser.navigate('http://www.medwish.com/mx/')
    await assertMobileHomeHeader('MX 子路径 H5')

    // 水合后检查无 Vue/Hydration 告警、无未捕获异常
    await assertNoVueWarnings('PC Main')
    assert.deepEqual(browser.consoleErrors, [], `浏览器不得有控制台错误: ${browser.consoleErrors.join(' | ')}`)
  })
})
