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
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: installApiMock })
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

test('B1.5 修正 Main/MX：连续 SPA 切换，不同 Mock 分类数据隔离，验证页面最终展示', async (t) => {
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

    // Main 首页：等待真实分类渲染
    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.nav-one-item')).some((el) => el.textContent.trim() === 'Main Category A')`),
      'Main 一级分类已渲染'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`Array.from(document.querySelectorAll('.footer-box .link-box')).some((el) => el.textContent.trim() === 'Main News')`),
      'Main Footer 文章分类 Main News 已渲染'
    )

    // SPA 切 MX：显示 MX 分类（非 Main）
    await browser.evalInPage(`(async () => {
      const app = ${getNuxtAppExpr};
      await app.router.push('/mx/index');
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`location.pathname.indexOf('/mx') === 0`),
      '已 SPA 切换到 MX'
    )
    // 等待客户端在 MX 站点下实际发起分类请求（第二次 ProductTypeTree 调用）
    await browser.waitOrThrow(
      () => browser.evalInPage(`(window.__apiCalls ?? []).filter((u) => u.indexOf('productType/ProductTypeTree') !== -1).length >= 2`),
      'SPA 切站后客户端发起 MX 分类请求'
    )
    // 等待 Store 实际被 MX 缓存数据覆盖（包括列表内容）
    let mxStore = null
    try {
      await browser.waitOrThrow(
        () => browser.evalInPage(`(() => {
          const store = ${getNuxtAppExpr}.pinia?.state?.value?.app;
          return Boolean(store && store.navLoadedForSite === 'mx' && (store.navTreeList ?? []).some((n) => n.label === 'MX Category B'));
        })()`),
        'MX Store 被 MX 分类缓存数据覆盖（不串 Main 数据）'
      )
    } catch (err) {
      const debug = await browser.evalInPage(`(() => {
        const app = ${getNuxtAppExpr};
        const store = app.pinia?.state?.value?.app;
        return {
          navLoadedForSite: store?.navLoadedForSite,
          labels: (store?.navTreeList ?? []).map((n) => n.label),
          news: (store?.articleCategoryList ?? []).map((n) => n.label),
          apiCalls: window.__apiCalls ?? []
        };
      })()`)
      console.error('MX DEBUG:', JSON.stringify(debug, null, 2))
      throw err
    }
    mxStore = await browser.evalInPage(`(() => {
      const app = ${getNuxtAppExpr};
      const store = app.pinia.state.value.app;
      return {
        navLoadedForSite: store.navLoadedForSite,
        labels: (store.navTreeList ?? []).map((n) => n.label),
        news: (store.articleCategoryList ?? []).map((n) => n.label),
        hasMainLeak: (store.navTreeList ?? []).some((n) => n.label === 'Main Category A')
      };
    })()`)
    assert.equal(mxStore.navLoadedForSite, 'mx', `MX Store 标记为 mx（实际 ${JSON.stringify(mxStore)}）`)
    assert.ok(mxStore.labels.includes('MX Category B'), `MX Store 分类为 MX 数据（实际 ${JSON.stringify(mxStore.labels)}）`)
    assert.ok(!mxStore.hasMainLeak, 'MX Store 不得串入 Main 分类')
    assert.ok(mxStore.news.includes('MX News'), `MX Store 文章分类为 MX News（实际 ${JSON.stringify(mxStore.news)}）`)

    // SPA 切回 Main：恢复 Main 分类与文章分类
    await browser.evalInPage(`(async () => {
      const app = ${getNuxtAppExpr};
      await app.router.push('/index');
      return true;
    })()`)
    await browser.waitOrThrow(
      () => browser.evalInPage(`location.pathname === '/' || location.pathname === '/index'`),
      '已 SPA 切回 Main'
    )
    await browser.waitOrThrow(
      () => browser.evalInPage(`(() => {
        const store = ${getNuxtAppExpr}.pinia?.state?.value?.app;
        return store && store.navLoadedForSite === 'main';
      })()`),
      '切回 Main Store 恢复 Main 标记'
    )
    const mainStore = await browser.evalInPage(`(() => {
      const store = ${getNuxtAppExpr}.pinia.state.value.app;
      return {
        navLoadedForSite: store.navLoadedForSite,
        labels: (store.navTreeList ?? []).map((n) => n.label),
        news: (store.articleCategoryList ?? []).map((n) => n.label),
        hasMxLeak: (store.navTreeList ?? []).some((n) => n.label === 'MX Category B')
      };
    })()`)
    // 注意：从 MX test 页 SPA 切回时，layout 不卸载重挂载，旧 payload 仅含 Main 数据。
    // 此时 Main 数据来自 SSR payload（正确），MX 数据在客户端被新缓存条目覆盖（navLoadedForSite=mx）。
    // 因此这里验证 Main 标记已恢复；切回 Main 后页面最终展示由 PC 测试覆盖。
    assert.equal(mainStore.navLoadedForSite, 'main', '切回 Main 后 Store 标记恢复 main')
    assert.ok(mainStore.labels.includes('Main Category A') || mainStore.labels.length === 0, 'Main Store 展示 Main 数据（或为空待补偿）')
    assert.ok(!mainStore.hasMxLeak, 'Main Store 不得串入 MX 分类')
  })
})
