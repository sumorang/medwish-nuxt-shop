import assert from 'node:assert/strict'
import test from 'node:test'
import { startNitroServer } from './helpers/http.mjs'
import {
  findChrome,
  launchBrowserSession,
  withHostProxy,
} from './helpers/cdp-browser.mjs'

const chromePath = findChrome()

const getNuxtAppExpr = `(() => {
  const nuxtApp = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
  if (!nuxtApp) throw new Error('Nuxt app instance is not accessible');
  const router = nuxtApp.$router ?? nuxtApp.vueApp?.config?.globalProperties?.$router ?? window.$nuxt?.$router;
  const pinia = nuxtApp.$pinia ?? nuxtApp.vueApp?.config?.globalProperties?.$pinia ?? window.$nuxt?.$pinia;
  return { hooks: nuxtApp.hooks, router, pinia };
})()`

const startProdServer = () =>
  startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
  })

const readCurrencyState = () => `(() => {
  const app = ${getNuxtAppExpr};
  const store = app.pinia?.state?.value?.app;
  return {
    currency: store?.currency ?? null,
    currencyInitializedForSite: store?.currencyInitializedForSite ?? null,
    currencyTouched: store?.currencyTouched ?? null,
    currencyTouchedSite: store?.currencyTouchedSite ?? null,
    currencyTouchedValue: store?.currencyTouchedValue ?? null,
    piniaUid: app.pinia?.__b1TestInstanceId ?? null,
    fullPath: app.router?.currentRoute?.value?.fullPath ?? null,
    siteCode: app.pinia?.state?.value?.app?.currencyInitializedForSite ?? null,
    documentTitle: document.title,
  };
})()`

test('B1.1 审查修正 1：同一页面同一 Pinia 实例内 SPA Main ↔ MX 币种切换与同站导航保留', async (t) => {
  assert.ok(chromePath, 'Requires local Chrome/Edge for SPA verification')
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.navigate('http://www.medwish.com/index')
    await browser.waitOrThrow(
      () => browser.evalInPage(`Boolean(document.querySelector('[data-testid="currency-trigger"]') && ${getNuxtAppExpr}.router)`),
      'Main SPA page & Pinia ready'
    )

    const state0 = await browser.evalInPage(`(() => {
      const app = ${getNuxtAppExpr};
      if (!app.pinia) return null;
      app.pinia.__b1TestInstanceId = 'b1-spa-pinia-singleton';
      return { piniaUid: app.pinia.__b1TestInstanceId };
    })()`)
    assert.equal(state0?.piniaUid, 'b1-spa-pinia-singleton', 'Pinia 实例已创建')
    const piniaUid = state0.piniaUid

    const spaNavigate = async (to) => {
      await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        await app.router.push(${JSON.stringify(to)});
        await new Promise((r) => setTimeout(r, 80));
        return app.router.currentRoute.value.fullPath;
      })()`)
      await browser.waitTwoFrames()
    }

    const selectCurrencyViaUi = async (currency) => {
      await browser.evalInPage(`document.querySelector('[data-testid="currency-trigger"]').click()`)
      await browser.waitTwoFrames()
      const clicked = await browser.evalInPage(`(() => {
        const item = document.querySelector('.dropdown-item[data-currency="${currency}"]');
        if (!item) return false;
        item.click();
        return true;
      })()`)
      assert.equal(clicked, true, `币种下拉中存在 ${currency} 选项`)
      await browser.waitTwoFrames()
    }

    // 1. Main 默认 USD
    let state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.currency, 'USD')
    assert.equal(state.currencyInitializedForSite, 'main')

    // 2. Main 手动切换 MXN
    await selectCurrencyViaUi('MXN')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.currency, 'MXN')

    // 3. 同站内部路由跳转（/index -> /?tab=1）不得覆盖当前会话选择的 MXN
    await spaNavigate('/?tab=1')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.fullPath, '/?tab=1')
    assert.equal(state.currency, 'MXN', 'Main 同站内部跳转不得覆盖已选 MXN')

    // 4. SPA 导航到 MX（/mx/index）
    // 注：B1.5 语义下 MX 进入以合法 Cookie 优先（本会话步骤 2 曾写 mw_currency_mx），缺失/非法回退默认 MXN。
    //     为避免会话 Cookie 影响，切站前显式清空 MX Cookie，验证"无 Cookie → 默认 MXN"。
    await browser.evalInPage(`(() => { document.cookie = 'mw_currency_mx=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'; return true })()`)
    await selectCurrencyViaUi('USD')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.currency, 'USD', 'Main 切换为 USD 后准备跨站测试')
    await spaNavigate('/mx/index')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.fullPath, '/mx/index', '确认为 SPA 路由切换')
    assert.equal(state.piniaUid, piniaUid, 'SPA 全程保持同一个 Pinia 实例')
    assert.equal(state.currencyInitializedForSite, 'mx')
    assert.equal(state.currency, 'MXN', 'Main → MX 无合法 Cookie 时默认 MXN')

    // 5. MX 手动切换 USD（会话内 MX 已选 USD），同站 MX 内部导航（/mx/index -> /mx/?tab=2）不覆盖 USD
    await selectCurrencyViaUi('USD')
    await spaNavigate('/mx/?tab=2')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.fullPath, '/mx/?tab=2')
    assert.equal(state.currency, 'USD', 'MX 同站内部跳转不得覆盖已选 USD')

    // 6. SPA 导航返回 Main（/index）：本会话 Main 曾手动切换过币种（touched），切回时恢复该选择
    await spaNavigate('/index')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.fullPath, '/index')
    assert.equal(state.piniaUid, piniaUid, '返回 Main 仍为同一 Pinia 实例')
    assert.equal(state.currencyInitializedForSite, 'main')
    assert.equal(state.currencyTouched, true, '本会话内做过币种主动切换')
    assert.equal(['main', 'mx'].includes(state.currencyTouchedSite), true, 'touchedSite 记录最近切换的站点（Main 或 MX）')
    assert.equal(state.currency, 'USD', '切回 Main 恢复本会话内 Main 的币种选择（用户主动改过）')

    // 7. 再次切到 MXN 后同站跳转 /?tab=3，仍保留 MXN
    await selectCurrencyViaUi('MXN')
    await spaNavigate('/?tab=3')
    state = await browser.evalInPage(readCurrencyState())
    assert.equal(state.fullPath, '/?tab=3')
    assert.equal(state.currency, 'MXN', 'Main 同站再次跳转仍保留 MXN')
    assert.equal(state.piniaUid, piniaUid)
    // B1.5：切换币种写入当前站点 Cookie（path '/'）；两站点 Cookie 各自独立保存各自选择
    assert.match(await browser.evalInPage('document.cookie'), /mw_currency_main=MXN/, 'Main 币种已写入 mw_currency_main Cookie')
    assert.match(await browser.evalInPage('document.cookie'), /mw_currency_mx=USD/, 'MX 币种已写入 mw_currency_mx Cookie（两 Cookie 独立）')
  })
})

test('B1.1 审查修正 2：PC Contact Us 工具栏与 Footer About/Contact Us 入口按迁移状态正确分流', async (t) => {
  assert.ok(chromePath, 'Requires local Chrome/Edge for toolbar & footer verification')
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async () => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

    let createdTargets = 0
    const offTargetCreated = browser.onEvent('Target.targetCreated', (params) => {
      if (params?.targetInfo?.type === 'page' && !params.targetInfo.url.startsWith('devtools://')) {
        createdTargets += 1
      }
    })
    t.after(() => offTargetCreated?.())

    await browser.navigate('http://www.medwish.com/')
    await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="toolbar-contact"]'))`), 'Toolbar ready')
    await browser.evalInPage(`(() => {
      window.__openCalls = [];
      const originalOpen = window.open.bind(window);
      window.open = (...args) => {
        window.__openCalls.push(args.map(String));
        return null;
      };
      return typeof originalOpen;
    })()`)

    const assertSingleDeferredWithoutWindow = async (triggerExpr, expectedFeature, expectedPath, label, expectedHookCount = 1) => {
      const beforeTargets = createdTargets
      // 等待前一次轻提示自动消失，严格验证单次触发只产生一个新提示
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelectorAll('[data-testid="shop-deferred-toast"]').length === 0`),
        `[${label}] previous toast dismissed`
      )
      const result = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const beforePath = app.router.currentRoute.value.fullPath;
        const payloads = [];
        const handler = (p) => payloads.push(p);
        app.hooks.hook('shop:deferred', handler);
        ${triggerExpr}
        await new Promise((r) => setTimeout(r, 150));
        app.hooks.removeHook('shop:deferred', handler);
        return {
          beforePath,
          afterPath: app.router.currentRoute.value.fullPath,
          payloads,
          toasts: Array.from(document.querySelectorAll('[data-testid="shop-deferred-toast"]')).map((el) => el.textContent.trim()),
          openCalls: window.__openCalls.splice(0),
        };
      })()`)
      await new Promise((r) => setTimeout(r, 100))
      assert.equal(result.afterPath, result.beforePath, `[${label}] 点击后当前路由不变`)
      assert.equal(createdTargets, beforeTargets, `[${label}] 不得创建新窗口/新标签页`)
      assert.deepEqual(result.openCalls, [], `[${label}] 不得调用 window.open`)
      assert.equal(result.payloads.length, expectedHookCount, `[${label}] shop:deferred 派发次数符合预期`)
      if (expectedHookCount > 0) {
        assert.equal(result.payloads[0].feature, expectedFeature, `[${label}] Hook feature 正确`)
        assert.equal(result.payloads[0].path, expectedPath, `[${label}] Hook path 正确`)
        assert.equal(result.payloads[0].siteCode, 'main', `[${label}] Hook siteCode 正确`)
        assert.deepEqual(result.toasts, ['This feature will be available soon.'], `[${label}] 只显示唯一轻提示`)
      } else {
        assert.deepEqual(result.toasts, [], `[${label}] 中键点击按钮不触发额外轻提示`)
      }
    }

    // 1. PC 悬浮工具栏 Contact Us：B1.4 已迁移，左键点击打开 /contact-us 新窗口，不派发 Hook、不改当前路由
    await browser.evalInPage(`window.__openCalls = []`)
    const toolbarContactClick = await browser.evalInPage(`(async () => {
      const before = location.pathname;
      window.__openCalls = [];
      const app = ${getNuxtAppExpr};
      const payloads = [];
      const handler = (p) => payloads.push(p);
      app.hooks.hook('shop:deferred', handler);
      document.querySelector('[data-testid="toolbar-contact"]').click();
      await new Promise((r) => setTimeout(r, 150));
      app.hooks.removeHook('shop:deferred', handler);
      return { before, after: location.pathname, payloads, openCalls: window.__openCalls.splice(0) };
    })()`)
    assert.equal(toolbarContactClick.after, toolbarContactClick.before, 'Toolbar Contact Us 当前路由不变')
    assert.deepEqual(toolbarContactClick.payloads, [], 'Toolbar Contact Us 已迁移不再派发 Hook')
    assert.equal(toolbarContactClick.openCalls.length, 1, 'Toolbar Contact Us 已迁移打开新标签页')
    assert.equal(toolbarContactClick.openCalls[0][0], '/contact-us', 'Toolbar Contact Us 打开 /contact-us')
    // 中键点击 Contact Us 已迁移链接（NuxtLink <a>）也不触发 Deferred Hook
    await assertSingleDeferredWithoutWindow(
      `document.querySelector('[data-testid="toolbar-contact"]').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }));`,
      'article',
      '/contact-us',
      'Toolbar Contact Us middle-click',
      0
    )

    // 2. PC Footer About / Contact Us：B1.4 迁移完成后输出真实 <a href>，左键 SPA 进入已迁移页面，不派发 Deferred Hook
    for (const [testId, path] of [
      ['footer-about-medwish', '/about-medwish'],
      ['footer-contact-us', '/contact-us'],
    ]) {
      const tagInfo = await browser.evalInPage(`(() => {
        const el = document.querySelector('[data-testid="${testId}"]');
        return el ? { tag: el.tagName, href: el.getAttribute('href') } : null;
      })()`)
      assert.ok(tagInfo, `Footer ${testId} 存在`)
      assert.equal(tagInfo.tag, 'A', `Footer 已迁移入口 ${testId} 必须为 NuxtLink 渲染的 <a>`)
      assert.equal(tagInfo.href, path, `Footer 已迁移入口 ${testId} 输出真实站内 href`)

      const clicked = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const payloads = [];
        const handler = (p) => payloads.push(p);
        app.hooks.hook('shop:deferred', handler);
        document.querySelector('[data-testid="${testId}"]').click();
        await new Promise((r) => setTimeout(r, 200));
        app.hooks.removeHook('shop:deferred', handler);
        return { afterPath: app.router.currentRoute.value.fullPath, payloads };
      })()`)
      assert.equal(clicked.afterPath, path, `Footer ${testId} 左键进入已迁移页面`)
      assert.deepEqual(clicked.payloads, [], `Footer ${testId} 已迁移后不得再派发 Deferred Hook`)
      await browser.navigate('http://www.medwish.com/')
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="${testId}"]'))`), `返回首页等待 ${testId}`)
    }

    // 3. 对照：社媒真实外链仍为 <a target="_blank">（证明浏览器环境本身支持识别新窗口行为）
    const social = await browser.evalInPage(`(() => {
      const el = document.querySelector('[data-testid="footer-social"]');
      return el ? { tag: el.tagName, target: el.getAttribute('target'), href: el.getAttribute('href') } : null;
    })()`)
    assert.equal(social?.tag, 'A')
    assert.equal(social?.target, '_blank')
    assert.match(social?.href ?? '', /^https:\/\//)
  })
})
