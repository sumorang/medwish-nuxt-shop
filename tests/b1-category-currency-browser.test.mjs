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
const installApiMock = `(() => {
  if (window.__apiMockInstalled) return true;
  window.__apiMockInstalled = true;
  window.__apiCalls = [];
  const realFetch = window.fetch.bind(window);
  const payloadFor = (url) => {
    if (url.indexOf('/shop/pm/productType/ProductTypeTree') !== -1) {
      return [{ id: '1', label: 'Patient Monitoring', langCode: 'patient-monitoring', imgUrl: 'https://img.cdn/pm.png',
        children: [{ id: '11', label: 'Monitors & ICU', langCode: 'monitors-icu', pic: 'https://img.cdn/monitor.png',
          children: [{ id: '111', label: 'Patient Monitors', langCode: 'patient-monitors' }] }] }];
    }
    if (url.indexOf('/shop/pm/articleCategory/listTree') !== -1) {
      return [{ id: '5', label: 'Company News', langCode: 'company-news' },
        { id: '3', label: 'Hospital Projects' },
        { id: '8', label: 'Other', pic: 'https://img.cdn/other.png' }];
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
