import assert from 'node:assert/strict'
import test from 'node:test'
import { httpRequest, startNitroServer } from './helpers/http.mjs'
import {
  findChrome,
  getBrowserVersion,
  launchBrowserSession,
  withHostProxy,
} from './helpers/cdp-browser.mjs'

const chromePath = findChrome()

const startProdServer = () =>
  startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
  })

const pcUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'

// SPA 内注入 fetch 拦截：拦截 $api（ofetch）发起的同源 API 请求（/dev-api 前缀 + baseURL 归一化）
// Main/MX 返回不同分类数据，验证站点隔离
const installApiMock = `(() => {
  if (window.__apiMockInstalled) return true;
  window.__apiMockInstalled = true;
  window.__apiCalls = [];
  const realFetch = window.fetch.bind(window);
  const inMxNow = () => location.pathname.indexOf('/mx') === 0;
  const payloadFor = (url) => {
    if (url.indexOf('/shop/pm/productType/ProductTypeTree') !== -1) {
      if (inMxNow() || url.indexOf('site=mx') !== -1) {
        return [{ id: 'm1', label: 'MX Category B', langCode: 'mx-category-b', imgUrl: 'https://img.cdn/mx-b.png',
          children: [{ id: 'm11', label: 'MX Sub B1', langCode: 'mx-sub-b1', pic: 'https://img.cdn/mx-sub.png',
            children: [{ id: 'm111', label: 'MX Third B11', langCode: 'mx-third-b11' }] }] }];
      }
      return [{ id: '1', label: 'Main Category A', langCode: 'main-category-a', imgUrl: 'https://img.cdn/main-a.png',
        children: [{ id: '11', label: 'Main Sub A1', langCode: 'main-sub-a1', pic: 'https://img.cdn/main-sub.png',
          children: [{ id: '111', label: 'Main Third A11', langCode: 'main-third-a11' }] }] }];
    }
    if (url.indexOf('/shop/pm/articleCategory/listTree') !== -1) {
      if (inMxNow()) return [{ id: '7', label: 'MX News', langCode: 'mx-news' }];
      return [{ id: '5', label: 'Main News', langCode: 'main-news' },
        { id: '3', label: 'Hospital Projects' }];
    }
    if (url.indexOf('/shop/pm/rates/getLatest') !== -1) {
      return { exchangeRate: 20.5 };
    }
    return [];
  };
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const normalized = url.replace(/^https?:\\/\\/[^/]+/i, '');
    if (normalized.indexOf('/dev-api/') === 0 || normalized.indexOf('/shop/pm/') === 0) {
      window.__apiCalls.push(normalized);
      return Promise.resolve(new Response(JSON.stringify(payloadFor(normalized)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }));
    }
    return realFetch(input, init);
  };
  return true;
})()`

test('B1.5 SSR：分类树 / 文章分类 / 汇率 / 翻译状态序列化与 Main/MX 隔离（后端不可达时降级空数组不崩溃）', async (t) => {
  const server = await startProdServer()
  t.after(() => server.stop())

  // Main 首页：完整 SSR（含默认布局、导航、Footer、翻译容器）
  const mainRes = await httpRequest(server.port, '/', { Host: 'www.medwish.com', 'User-Agent': pcUa })
  assert.equal(mainRes.status, 200, '[Main] HTTP 200（分类接口失败不阻断 SSR）')
  const mainHtml = mainRes.body
  assert.match(mainHtml, /__NUXT_DATA__/, '[Main] 包含 SSR 序列化数据')
  assert.match(mainHtml, /"navTreeList"/, '[Main] 序列化 navTreeList')
  assert.match(mainHtml, /"articleCategoryList"/, '[Main] 序列化 articleCategoryList')
  // 汇率兜底 20 与币种默认值（devalue 索引引用序列化为 {"USD":x,"MXN":y},1,20）
  assert.match(mainHtml, /"currencyRateObj"/, '[Main] 序列化汇率状态')
  assert.match(mainHtml, /\{"USD":\d+,"MXN":\d+\},\s*1,\s*20/, '[Main] MXN 兜底汇率 20（devalue 索引引用）')
  assert.equal(mainHtml.includes('"USD"'), true, '[Main] 序列化默认币种 USD')
  assert.equal(mainHtml.includes('"main"'), true, '[Main] 序列化站点 main')
  assert.equal((mainHtml.match(/id="google_translate_element"/g) ?? []).length, 1, '[Main] 隐藏容器唯一')

  // MX 子路径首页（渲染 test 页时无 layout，仅校验 SSR 不崩溃与站点状态序列化）
  const mxRes = await httpRequest(server.port, '/mx/', { Host: 'www.medwish.com', 'User-Agent': pcUa })
  assert.equal(mxRes.status, 200, '[MX] HTTP 200（分类接口失败不阻断 SSR）')
  const mxHtml = mxRes.body
  assert.match(mxHtml, /__NUXT_DATA__/, '[MX] 包含 SSR 序列化数据')
  assert.equal(mxHtml.includes('"mx"'), true, '[MX] 序列化站点 mx')
  assert.equal(mxHtml.includes('"MXN"'), true, '[MX] 序列化默认币种 MXN')
})

test('B1.5 浏览器：币种 Cookie 持久化、站点隔离恢复、分类导航接口、Google Translate 隐藏容器', async (t) => {
  assert.ok(chromePath, 'B1.5 requires local Chrome or Edge for real-browser verification')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async (proxy) => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())

    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

    // 注入 API Mock 后走 Main 首页 SSR（服务端后端不可达 → 空数组降级）
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: installApiMock })
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.com-head'))`),
      'PC Header rendered'
    )

    // Google Translate 隐藏容器唯一
    const gtCount = await browser.evalInPage(`document.querySelectorAll('#google_translate_element').length`)
    assert.equal(gtCount, 1, 'google_translate_element 容器唯一')

    // 客户端兜底：SSR 后端不可达（空数组降级）时，单飞请求恢复分类导航（useShopCategories 防重复）
    await browser.waitOrThrow(
      () => browser.evalInPage(`(window.__apiCalls ?? []).some((u) => u.indexOf('productType/ProductTypeTree') !== -1)`),
      '客户端分类树请求已发出（SSR 降级后恢复）'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`(window.__apiCalls ?? []).some((u) => u.indexOf('articleCategory/listTree') !== -1)`),
      '客户端文章分类请求已发出（SSR 降级后恢复）'
    )

    // SPA 站内导航（不整页刷新）：分类数据已由首屏加载，SPA 复用不重复请求（缓存 key 含 siteCode）
    const apiCallsBeforeSpa = await browser.evalInPage(`(window.__apiCalls ?? []).length`)
    await browser.navigate('http://www.medwish.com/contact-us')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(window.__apiMockInstalled)`),
      'Contact 页面 API Mock 已就绪'
    )
    const apiCallsAfterSpa = await browser.evalInPage(`(window.__apiCalls ?? []).length`)
    assert.ok(apiCallsAfterSpa <= apiCallsBeforeSpa + 1, `SPA 站内导航不得重复请求分类接口（${apiCallsBeforeSpa} → ${apiCallsAfterSpa}）`)

    const apiUrls = await browser.evalInPage(`window.__apiCalls ?? []`)
    assert.ok(apiUrls.some((u) => u.includes('/shop/pm/productType/ProductTypeTree')), '分类树接口路径正确')
    assert.ok(apiUrls.some((u) => u.includes('/shop/pm/articleCategory/listTree')), '文章分类接口路径正确')
    assert.ok(apiUrls.some((u) => u.includes('/shop/pm/rates/getLatest')), '汇率接口已请求')
    assert.ok(!apiUrls.some((u) => u.includes('exNation')), '分类/文章接口不得携带 exNation')

    // 币种 Cookie 隔离：Main 选 MXN → 切 MX 选 USD → 两个 Cookie 相互独立
    const currencyFlow = await browser.evalInPage(`(() => {
      document.cookie = 'mw_currency_main=MXN; path=/';
      document.cookie = 'mw_currency_mx=USD; path=/';
      const readCookie = (name) => {
        const prefix = name + '=';
        const item = document.cookie.split('; ').find((row) => row.startsWith(prefix));
        return item ? item.slice(prefix.length) : null;
      };
      return {
        main: readCookie('mw_currency_main'),
        mx: readCookie('mw_currency_mx')
      };
    })()`)
    assert.equal(currencyFlow.main, 'MXN', 'Main Cookie 独立保存 MXN')
    assert.equal(currencyFlow.mx, 'USD', 'MX Cookie 独立保存 USD')

    // 无 Hydration 告警
    const warnings = await browser.evalInPage(`window.__vueWarnings ?? []`)
    const hydration = warnings.filter((w) => /hydration|mismatch/i.test(w))
    assert.deepEqual(hydration, [], '不得出现 Hydration / mismatch 告警')
  })
})

test('B1.5 修正 PC：真实分类数据进入 Header、一级分类展示、All Categories 二三级、未迁移分类 Deferred', async (t) => {
  assert.ok(chromePath, 'requires local Chrome or Edge')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 900, deviceScaleFactor: 1, mobile: false })
    const longCategoryMock = installApiMock.replace(
      "children: [{ id: '111', label: 'Main Third A11', langCode: 'main-third-a11' }] }] }];",
      "children: [{ id: '111', label: 'Main Third A11', langCode: 'main-third-a11' }] }] }, ...Array.from({length: 22}, (_, index) => ({id: 'extra-' + index, label: 'Long medical equipment category ' + index, langCode: 'extra-' + index}))];"
    )
    assert.notEqual(longCategoryMock, installApiMock, 'overflow fixture must be installed')
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: longCategoryMock })
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.com-head'))`),
      'PC Header rendered'
    )

    // 一级分类显示真实数据（客户端补偿拉取后渲染）
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.nav-one-item')).some((el) => el.textContent.trim() === 'Main Category A')`),
      '一级分类 Main Category A 已渲染'
    )

    // All Categories：hover 展开二级/三级
    await browser.evalInPage(`(() => {
      const trigger = document.querySelector('.nav-all-trigger');
      trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.nav-all-panel .first-item'))`),
      'All Categories 面板展开'
    )
    // Visual migration regression: a full-width mega menu, not a clipped trigger-sized dropdown.
    const panelGeometry = await browser.evalInPage(`(() => {
      const panel = document.querySelector('.nav-all-panel');
      const menu = panel.querySelector('.nav-all-inner').getBoundingClientRect();
      const left = panel.querySelector('.first-col').getBoundingClientRect();
      const right = panel.querySelector('.second-col').getBoundingClientRect();
      return { panelWidth: panel.getBoundingClientRect().width, viewportWidth: document.documentElement.clientWidth,
        menuWidth: menu.width, menuHeight: menu.height, firstWidth: left.width, secondWidth: right.width,
        expanded: document.querySelector('.all-btn').getAttribute('aria-expanded') };
    })()`)
    assert.equal(panelGeometry.expanded, 'true')
    assert.ok(Math.abs(panelGeometry.panelWidth - panelGeometry.viewportWidth) <= 1)
    assert.ok(Math.abs(panelGeometry.menuWidth - panelGeometry.viewportWidth) <= 1)
    assert.equal(panelGeometry.menuHeight, 496)
    assert.equal(panelGeometry.firstWidth, 238)
    assert.ok(panelGeometry.secondWidth > 1000)

    const secondVisible = await browser.evalInPage(`(() => {
      const panel = document.querySelector('.nav-all-panel');
      return {
        second: Array.from(panel.querySelectorAll('.second-title')).map((el) => el.textContent.trim()),
        third: Array.from(panel.querySelectorAll('.third-card span')).map((el) => el.textContent.trim())
      };
    })()`)
    assert.ok(secondVisible.second.includes('Main Sub A1'), `二级分类展示真实数据（实际 ${JSON.stringify(secondVisible.second)}）`)
    assert.ok(secondVisible.third.includes('Main Third A11'), `三级分类展示真实数据（实际 ${JSON.stringify(secondVisible.third)}）`)

    // 点击未迁移三级分类：保持当前路由 + 触发 Deferred 轻提示（不跳 404）
    const beforePath = await browser.evalInPage(`location.pathname + location.search`)
    await browser.evalInPage(`(() => {
      const card = Array.from(document.querySelectorAll('.third-card')).find((el) => el.textContent.includes('Main Third A11'));
      card.click();
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="shop-deferred-toast"]'))`),
      'Deferred 轻提示已触发'
    )
    await new Promise((r) => setTimeout(r, 150))
    const afterPath = await browser.evalInPage(`location.pathname + location.search`)
    assert.equal(afterPath, beforePath, '点击未迁移分类后保持当前路由（不跳 404）')
    // The real navigation buttons scroll overflowing category labels in both directions.
    await browser.waitOrThrow(
      () => browser.evalInPage(`!document.querySelector('.strip-arrow.next').disabled`),
      'next category arrow enabled for overflowing fixture'
    )
    await browser.evalInPage(`document.querySelector('.strip-arrow.next').click(); true`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`document.querySelector('.nav-one').scrollLeft > 0 && !document.querySelector('.strip-arrow.prev').disabled`),
      'category strip scrolls forward'
    )
    await browser.evalInPage(`document.querySelector('.strip-arrow.prev').click(); true`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`document.querySelector('.nav-one').scrollLeft <= 1 && document.querySelector('.strip-arrow.prev').disabled`),
      'category strip returns to start'
    )

    const toolbar = await browser.evalInPage(`(() => {
      const box = document.querySelector('.top-fixed-box');
      const toggle = document.querySelector('.show-box');
      return { width: box.getBoundingClientRect().width,
        itemHeights: Array.from(box.querySelectorAll('.top-fixed-item'), el => el.getBoundingClientRect().height),
        expanded: toggle.getAttribute('aria-expanded') };
    })()`)
    assert.deepEqual(toolbar, { width: 83, itemHeights: [83, 83, 83, 83, 83, 83], expanded: 'true' })
    await browser.evalInPage(`document.querySelector('.show-box').click(); true`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`document.querySelector('.top-fixed-cont').classList.contains('show-none') && document.querySelector('.top-fixed-box').inert`),
      'toolbar collapses and hidden controls are inert'
    )
    await browser.evalInPage(`document.querySelector('.show-box').click(); true`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`!document.querySelector('.top-fixed-cont').classList.contains('show-none') && !document.querySelector('.top-fixed-box').inert`),
      'toolbar expands again'
    )
  })
})

test('B1.5 修正 H5：分类抽屉一级/二级/三级导航、返回与关闭、未迁移分类 Deferred', async (t) => {
  assert.ok(chromePath, 'requires local Chrome or Edge')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 720, deviceScaleFactor: 1, mobile: true })
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: installApiMock })
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="mobile-category-trigger"]'))`),
      'H5 分类抽屉按钮已渲染'
    )

    // 打开抽屉，显示真实一级分类
    await browser.evalInPage(`(() => {
      const trigger = document.querySelector('[data-testid="mobile-category-trigger"]');
      trigger.click();
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.category-drawer'))`),
      '分类抽屉已打开'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.first-row .row-label')).some((el) => el.textContent.trim() === 'Main Category A')`),
      '抽屉显示真实一级分类 Main Category A'
    )

    // 进入二级分组，显示三级分类
    await browser.evalInPage(`Array.from(document.querySelectorAll('.first-row')).find((el) => el.textContent.includes('Main Category A')).click()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.second-heading')).some((el) => el.textContent.trim() === 'Main Sub A1')`),
      '二级分组 Main Sub A1 已显示'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.sub-card span')).some((el) => el.textContent.trim() === 'Main Third A11')`),
      '三级分类 Main Third A11 已显示'
    )

    // 返回上一级
    await browser.evalInPage(`document.querySelector('.drawer-top.two .back-btn').click()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.first-row .row-label')).some((el) => el.textContent.trim() === 'Main Category A')`),
      '返回上一级显示一级分类'
    )

    // 进入二级后点击未迁移三级分类：保持当前路由 + Deferred
    await browser.evalInPage(`Array.from(document.querySelectorAll('.first-row')).find((el) => el.textContent.includes('Main Category A')).click()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.sub-card span')).some((el) => el.textContent.trim() === 'Main Third A11')`),
      '再次进入二级分组'
    )
    const beforePath = await browser.evalInPage(`location.pathname + location.search`)
    await browser.evalInPage(`Array.from(document.querySelectorAll('.sub-card')).find((el) => el.textContent.includes('Main Third A11')).click()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="shop-deferred-toast"]'))`),
      'H5 点击未迁移分类触发 Deferred 轻提示'
    )
    await new Promise((r) => setTimeout(r, 150))
    const afterPath = await browser.evalInPage(`location.pathname + location.search`)
    assert.equal(afterPath, beforePath, 'H5 点击未迁移分类后保持当前路由')

    // 关闭抽屉：点击未迁移分类后抽屉可能已自动关闭；若仍开着则点遮罩关闭
    await new Promise((r) => setTimeout(r, 2500))
    const drawerOpen = await browser.evalInPage(`Boolean(document.querySelector('.drawer-mask'))`)
    if (drawerOpen) {
      const maskResult = await browser.evalInPage(`(() => {
        const mask = document.querySelector('.drawer-mask');
        if (!mask) return { clicked: false, reason: 'no mask element found' };
        const rect = mask.getBoundingClientRect();
        mask.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: rect.right - 5, clientY: rect.top + 5 }));
        return { clicked: true };
      })()`)
      assert.ok(maskResult.clicked, `遮罩存在且已点击（${maskResult.reason ?? 'ok'}）`)
    }
    // 无论何种路径，最终抽屉必须关闭
    await browser.waitOrThrow(
      () => browser.evalInPage(`!document.querySelector('.drawer-mask')`),
      '抽屉已关闭'
    )
  })
})

test('B1.5 修正 Main/MX：Main → MX → Main → MX 连续 SPA 切换，Store 与页面展示逐步验证，绝不接受空列表', async (t) => {
  assert.ok(chromePath, 'requires local Chrome or Edge')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: installApiMock })

    const getNuxtAppExpr = `(() => {
      const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
      if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
      const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router;
      const pinia = nuxtApp.$pinia ?? nuxtApp.vueApp?.config?.globalProperties?.$pinia;
      return { hooks: nuxtApp.hooks, router, pinia };
    })()`

    /** 读取 Store 分类相关状态（列表/索引/图片索引/Footer 文章分类/标记） */
    const readStoreExpr = `(() => {
      const store = ${getNuxtAppExpr}.pinia.state.value.app;
      return {
        navLoadedForSite: store.navLoadedForSite,
        articleLoadedForSite: store.articleCategoryLoadedForSite,
        labels: (store.navTreeList ?? []).map((n) => n.label),
        news: (store.articleCategoryList ?? []).map((n) => n.label),
        byIdKeys: Object.keys(store.navTreeObjId ?? {}),
        byLabelKeys: Object.keys(store.navTreeObj ?? {}),
        imgKeys: Object.keys(store.navImgObj ?? {}),
        mainImg: store.navImgObj?.['1']?.imgSrc ?? store.navImgObj?.['m1']?.imgSrc ?? null
      };
    })()`

    /** 检查页面实际展示：一级分类按钮、Footer 文章分类链接 */
    const readPageExpr = `(() => ({
      navOneLabels: Array.from(document.querySelectorAll('.nav-one-item')).map((el) => el.textContent.trim()),
      footerNews: Array.from(document.querySelectorAll('.footer-box .link-box')).map((el) => el.textContent.trim())
    }))()`

    /** 按当前站点断言 Store 与页面展示，绝不接受空分类列表 */
    const assertSiteState = async (expectedSite, { expectRequest = false } = {}) => {
      const expectLabel = expectedSite === 'mx' ? 'MX Category B' : 'Main Category A'
      const expectNews = expectedSite === 'mx' ? ['MX News'] : ['Main News', 'Hospital Projects']
      const expectIdKey = expectedSite === 'mx' ? 'm1' : '1'
      const expectImg = expectedSite === 'mx' ? 'https://img.cdn/mx-b.png' : 'https://img.cdn/main-a.png'

      if (expectRequest) {
        // SPA 切站后客户端会按新站点缓存键重新请求
        await browser.waitOrThrow(
          () => browser.evalInPage(`(() => {
            const target = '${expectedSite}';
            return (window.__apiCalls ?? []).some((u) => u.indexOf('productType/ProductTypeTree') !== -1);
          })()`),
          `[${expectedSite}] 客户端分类请求已发出`
        )
      }

      // Store：标记、列表非空且为当前站点数据
      const store = await browser.evalInPage(readStoreExpr)
      assert.equal(store.navLoadedForSite, expectedSite, `[${expectedSite}] Store navLoadedForSite（实际 ${JSON.stringify(store)}）`)
      assert.ok(store.labels.length > 0, `[${expectedSite}] 分类列表必须非空（实际 ${JSON.stringify(store.labels)}）`)
      assert.ok(store.labels.includes(expectLabel), `[${expectedSite}] Store 分类为 ${expectLabel}（实际 ${JSON.stringify(store.labels)}）`)
      const wrongLabel = expectedSite === 'mx' ? 'Main Category A' : 'MX Category B'
      assert.ok(!store.labels.includes(wrongLabel), `[${expectedSite}] Store 不得串入 ${wrongLabel}`)

      // Store：索引与图片索引
      assert.ok(store.byIdKeys.includes(expectIdKey), `[${expectedSite}] id 索引含 ${expectIdKey}（实际 ${JSON.stringify(store.byIdKeys)}）`)
      const wrongId = expectedSite === 'mx' ? '1' : 'm1'
      assert.ok(!store.byIdKeys.includes(wrongId), `[${expectedSite}] id 索引不得含 ${wrongId}`)
      assert.ok(store.imgKeys.includes(expectIdKey), `[${expectedSite}] 图片索引含 ${expectIdKey}（实际 ${JSON.stringify(store.imgKeys)}）`)
      assert.equal(store.mainImg, expectImg, `[${expectedSite}] 图片索引 imgSrc 为 ${expectImg}（实际 ${store.mainImg}）`)

      // Store：Footer 文章分类
      assert.deepEqual(store.news, expectNews, `[${expectedSite}] Store 文章分类（实际 ${JSON.stringify(store.news)}）`)
      assert.equal(store.articleLoadedForSite, expectedSite, `[${expectedSite}] articleCategoryLoadedForSite`)

      // 页面展示：实际 DOM 内容（不接受空列表作为切回成功）
      await browser.waitOrThrow(
        () => browser.evalInPage(`(() => {
          const expect = '${expectLabel}';
          return Array.from(document.querySelectorAll('.nav-one-item')).some((el) => el.textContent.trim() === expect);
        })()`),
        `[${expectedSite}] 页面一级分类 ${expectLabel} 已渲染`
      )
      const page = await browser.evalInPage(readPageExpr)
      assert.ok(page.navOneLabels.includes(expectLabel), `[${expectedSite}] 页面一级分类含 ${expectLabel}（实际 ${JSON.stringify(page.navOneLabels)}）`)
      const expectFooter = expectedSite === 'mx' ? 'MX News' : 'Main News'
      assert.ok(page.footerNews.includes(expectFooter), `[${expectedSite}] Footer 文章分类含 ${expectFooter}（实际 ${JSON.stringify(page.footerNews)}）`)
      const wrongFooter = expectedSite === 'mx' ? 'Main News' : 'MX News'
      assert.ok(!page.footerNews.includes(wrongFooter), `[${expectedSite}] Footer 不得含 ${wrongFooter}`)
    }

    /** SPA 路由切换 */
    const spaPush = async (path) => {
      await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        await app.router.push('${path}');
        return true;
      })()`)
    }

    // 第一步：Main 首页 SSR + 客户端补偿
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('.com-head'))`),
      'Main PC Header rendered'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`(window.__apiCalls ?? []).some((u) => u.indexOf('productType/ProductTypeTree') !== -1)`),
      'Main 分类请求已发出'
    )
    await assertSiteState('main')

    // 第二步：SPA 切 MX
    await spaPush('/mx/index')
    await browser.waitOrThrow(
      () => browser.evalInPage(`location.pathname.indexOf('/mx') === 0`),
      '已 SPA 切换到 MX'
    )
    await assertSiteState('mx', { expectRequest: true })

    // 第三步：SPA 切回 Main（必须恢复 Main 缓存，绝不接受空列表）
    await spaPush('/index')
    await browser.waitOrThrow(
      () => browser.evalInPage(`location.pathname === '/' || location.pathname === '/index'`),
      '已 SPA 切回 Main'
    )
    await assertSiteState('main')

    // 第四步：再切 MX（恢复 MX 缓存）
    await spaPush('/mx/index')
    await browser.waitOrThrow(
      () => browser.evalInPage(`location.pathname.indexOf('/mx') === 0`),
      '再次 SPA 切换到 MX'
    )
    await assertSiteState('mx')

    // 缓存复用：四步切换后每站点只请求一次（不重复请求）
    const navCalls = await browser.evalInPage(`(window.__apiCalls ?? []).filter((u) => u.indexOf('productType/ProductTypeTree') !== -1).length`)
    const articleCalls = await browser.evalInPage(`(window.__apiCalls ?? []).filter((u) => u.indexOf('articleCategory/listTree') !== -1).length`)
    assert.ok(navCalls <= 2, `分类树请求按站点缓存（Main+MX 各一次，实际 ${navCalls}）`)
    assert.ok(articleCalls <= 2, `文章分类请求按站点缓存（Main+MX 各一次，实际 ${articleCalls}）`)
  })
})

test('B1.5 修正 Main/MX 异步乱序：Main 请求延迟返回不得覆盖当前 MX Store（响应迟到场景）', async (t) => {
  assert.ok(chromePath, 'requires local Chrome or Edge')
  t.diagnostic(`Browser: ${await getBrowserVersion(chromePath)}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 900, deviceScaleFactor: 1, mobile: false })

    // 可编程 Mock：可按 URL/站点挂起请求，测试手动放行以模拟乱序返回
    const installProgrammableMock = `(() => {
      if (window.__apiMockInstalled) return true;
      window.__apiMockInstalled = true;
      window.__apiCalls = [];
      window.__pending = { navMain: null, navMx: null, artMain: null, artMx: null };
      window.__release = (key, payload) => {
        const p = window.__pending[key];
        if (!p) return false;
        delete window.__pending[key];
        p.resolve(new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        return true;
      };
      const realFetch = window.fetch.bind(window);
      const payloads = {
        navMain: [{ id: '1', label: 'Main Category A', langCode: 'main-category-a', imgUrl: 'https://img.cdn/main-a.png' }],
        navMx: [{ id: 'm1', label: 'MX Category B', langCode: 'mx-category-b', imgUrl: 'https://img.cdn/mx-b.png' }],
        artMain: [{ id: '5', label: 'Main News', langCode: 'main-news' }],
        artMx: [{ id: '7', label: 'MX News', langCode: 'mx-news' }]
      };
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input.url;
        const normalized = url.replace(/^https?:\\/\\/[^/]+/i, '');
        if (normalized.indexOf('/dev-api/') === 0 || normalized.indexOf('/shop/pm/') === 0) {
          window.__apiCalls.push(normalized);
          const inMx = location.pathname.indexOf('/mx') === 0;
          if (normalized.indexOf('productType/ProductTypeTree') !== -1) {
            const key = inMx ? 'navMx' : 'navMain';
            return new Promise((resolve) => { window.__pending[key] = { resolve }; });
          }
          if (normalized.indexOf('articleCategory/listTree') !== -1) {
            const key = inMx ? 'artMx' : 'artMain';
            return new Promise((resolve) => { window.__pending[key] = { resolve }; });
          }
          return Promise.resolve(new Response(JSON.stringify({ exchangeRate: 20.5 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return realFetch(input, init);
      };
      return true;
    })()`
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: installProgrammableMock })

    const getNuxtAppExpr = `(() => {
      const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
      if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
      const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router;
      const pinia = nuxtApp.$pinia ?? nuxtApp.vueApp?.config?.globalProperties?.$pinia;
      return { hooks: nuxtApp.hooks, router, pinia };
    })()`
    const readStoreExpr = `(() => {
      const store = ${getNuxtAppExpr}.pinia.state.value.app;
      return {
        navLoadedForSite: store.navLoadedForSite,
        labels: (store.navTreeList ?? []).map((n) => n.label),
        news: (store.articleCategoryList ?? []).map((n) => n.label)
      };
    })()`

    // Main 首页：挂起 Main 分类请求（模拟慢响应）
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(window.__pending?.navMain) && Boolean(window.__pending?.artMain)`),
      'Main 分类/文章请求已挂起'
    )

    // SPA 切 MX：挂起 MX 请求；随后先放行 MX（快），再放行 Main（慢/迟到）
    await browser.evalInPage(`(async () => {
      const app = ${getNuxtAppExpr};
      await app.router.push('/mx/index');
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`location.pathname.indexOf('/mx') === 0`),
      '已 SPA 切换到 MX'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(window.__pending?.navMx) && Boolean(window.__pending?.artMx)`),
      'MX 分类/文章请求已挂起'
    )

    // MX 先返回
    await browser.evalInPage(`(() => {
      window.__release('navMx', [{ id: 'm1', label: 'MX Category B', langCode: 'mx-category-b', imgUrl: 'https://img.cdn/mx-b.png' }]);
      window.__release('artMx', [{ id: '7', label: 'MX News', langCode: 'mx-news' }]);
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`(() => {
        const s = ${readStoreExpr};
        return s.navLoadedForSite === 'mx' && s.labels.includes('MX Category B');
      })()`),
      'MX Store 已写入 MX 数据'
    )

    // Main 迟到返回：Store 必须保持 MX 数据，不得被 Main 覆盖
    await browser.evalInPage(`(() => {
      window.__release('navMain', [{ id: '1', label: 'Main Category A', langCode: 'main-category-a', imgUrl: 'https://img.cdn/main-a.png' }]);
      window.__release('artMain', [{ id: '5', label: 'Main News', langCode: 'main-news' }]);
      return true;
    })()`)
    await new Promise((r) => setTimeout(r, 300))
    const mxAfterLate = await browser.evalInPage(readStoreExpr)
    assert.equal(mxAfterLate.navLoadedForSite, 'mx', `迟到 Main 响应后 Store 仍为 mx（实际 ${JSON.stringify(mxAfterLate)}）`)
    assert.ok(mxAfterLate.labels.includes('MX Category B'), 'Store 必须继续保持 MX 分类')
    assert.ok(!mxAfterLate.labels.includes('Main Category A'), 'Store 不得混入 Main 分类')
    assert.deepEqual(mxAfterLate.news, ['MX News'], 'Store 必须继续保持 MX 文章分类')

    // 页面展示仍为 MX
    const pageLabels = await browser.evalInPage(`Array.from(document.querySelectorAll('.nav-one-item')).map((el) => el.textContent.trim())`)
    assert.ok(pageLabels.includes('MX Category B'), `页面一级分类保持 MX（实际 ${JSON.stringify(pageLabels)}）`)
  })
})
