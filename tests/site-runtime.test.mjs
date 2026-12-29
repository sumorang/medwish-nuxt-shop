import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { extractSerializedSiteEnv, expectNitroStartupFailure, extractSiteState, httpRequest, startNitroServer } from './helpers/http.mjs'
import { findChrome, launchBrowserSession, withHostProxy } from './helpers/cdp-browser.mjs'

test('M2.5.2 运行时环境：同一 prod 构建产物启动时注入 NUXT_PUBLIC_SITE_ENV / NUXT_SITE_ENV 生效且 SSR/CSR 一致', { timeout: 90000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before `pnpm test:site`.')

  await t.test('启动 NUXT_PUBLIC_SITE_ENV=staging：staging Host 输出 noindex 且下发客户端 staging', async (st) => {
    const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'mx.medwish.test' })
    st.after(async () => server.stop())

    const res = await httpRequest(server.port, '/site-only', { host: 'staging.medwish.com' })
    assert.equal(res.status, 200)
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractSerializedSiteEnv(res.body), 'staging')
    const ctx = extractSiteState(res.body)
    assert.equal(ctx.siteCode, 'main')
    assert.equal(ctx.matchedBy, 'main-host')
    assert.equal(ctx.isStagingHost, true)

    const mainProdHost = await httpRequest(server.port, '/', { host: 'www.medwish.com' })
    assert.equal(mainProdHost.status, 200)
    assert.equal(extractSiteState(mainProdHost.body).siteCode, 'main')
  })

  await t.test('启动 NUXT_PUBLIC_SITE_ENV=prod：可信正式域名不输出 noindex，未知 Host 仍输出 noindex', async (st) => {
    const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.test' })
    st.after(async () => server.stop())

    const res = await httpRequest(server.port, '/site-only', { host: 'www.medwish.com' })
    assert.equal(res.status, 200)
    assert.equal(res.headers['x-robots-tag'], undefined)
    assert.equal(extractSerializedSiteEnv(res.body), 'prod')
    assert.equal(extractSiteState(res.body).siteCode, 'main')

    const mxRes = await httpRequest(server.port, '/site-only', { host: 'mx.medwish.test' })
    assert.equal(mxRes.headers['x-robots-tag'], undefined)
    assert.equal(extractSiteState(mxRes.body).matchedBy, 'mx-host')

    const unknown = await httpRequest(server.port, '/site-only', { host: 'unknown.example.com' })
    assert.equal(unknown.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractSiteState(unknown.body).matchedBy, 'fallback')
  })

  await t.test('兼容别名 NUXT_SITE_ENV=staging 启动时生效并同步客户端；显式 NUXT_PUBLIC_SITE_ENV 优先', async (st) => {
    const aliasServer = await startNitroServer({ NUXT_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'mx.medwish.test' })
    st.after(async () => aliasServer.stop())
    const aliasRes = await httpRequest(aliasServer.port, '/site-only', { host: 'staging.medwish.com' })
    assert.equal(aliasRes.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractSerializedSiteEnv(aliasRes.body), 'staging')

    const overrideServer = await startNitroServer({
      NUXT_SITE_ENV: 'staging',
      NUXT_PUBLIC_SITE_ENV: 'prod',
      NUXT_MX_HOSTS: 'mx.medwish.test'
    })
    st.after(async () => overrideServer.stop())
    const overrideRes = await httpRequest(overrideServer.port, '/site-only', { host: 'www.medwish.com' })
    assert.equal(overrideRes.headers['x-robots-tag'], undefined)
    assert.equal(extractSerializedSiteEnv(overrideRes.body), 'prod')
  })

  await t.test('浏览器：仅 useSite() 场景 / ↔ /mx/ SPA 双向切换、导航取消不串站、MX 独立域名保持、staging SPA 环境一致', async (st) => {
    const chromePath = findChrome()
    if (!chromePath) {
      st.skip('No local Chrome/Edge binary found; CSR browser check skipped')
      return
    }

    await st.test('prod：仅 useSite() 页面 SPA 双向切换 + 取消导航保持主站 + MX 独立域名保持', async (sub) => {
      const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.test' })
      sub.after(async () => server.stop())

      await withHostProxy(server.port, async (proxy) => {
        const browser = await launchBrowserSession(chromePath)
        sub.after(async () => browser.close())
        const { send, evalInPage, waitOrThrow, consoleErrors, getDocState } = browser

        await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

        const readLiveState = (markerKey = null) => evalInPage(`(() => {
          const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
          const router = app?.$router ?? document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$router;
          const ctx = app?.payload?.state?.['$srequest-site-context'] ?? null;
          const legacySite = app?.payload?.state?.['$ssite'] ?? null;
          const siteEnv = app?.payload?.state?.['$ssite-env'] ?? null;
          const allFooterContacts = Array.from(document.querySelectorAll('[data-testid="footer-contact-us"]'));
          const inFooterAnchors = Array.from(document.querySelectorAll('footer.footer-box a[data-testid="footer-contact-us"]'));
          const footer = document.querySelector('footer.footer-box');
          const footerRect = footer ? footer.getBoundingClientRect() : null;
          const mk = ${JSON.stringify(markerKey)};
          return {
            readyState: document.readyState,
            host: location.host,
            pathname: location.pathname,
            isHydrating: app ? Boolean(app.isHydrating) : null,
            interactiveReady: Boolean(document.readyState === 'complete' && app && app.isHydrating === false && router && router.currentRoute?.value?.name),
            hasRouter: Boolean(router && router.currentRoute?.value),
            routeName: router?.currentRoute?.value?.name ?? null,
            footerVisible: Boolean(footer && getComputedStyle(footer).display !== 'none' && footerRect && footerRect.width > 0 && footerRect.height > 0),
            footerContactTotalCount: allFooterContacts.length,
            footerContactInFooterCount: inFooterAnchors.length,
            footerContactHref: inFooterAnchors.length === 1 ? inFooterAnchors[0].getAttribute('href') : null,
            windowMarker: mk ? (window[mk] ?? null) : null,
            timeOrigin: performance.timeOrigin,
            siteEnv,
            ctx: ctx ? JSON.parse(JSON.stringify(ctx)) : null,
            legacySite: legacySite ? JSON.parse(JSON.stringify(legacySite)) : null
          };
        })()`)

        const waitValidLoaderId = async (label) => waitOrThrow(() => {
          const id = getDocState()?.loaderId
          return typeof id === 'string' && id.length > 0 ? id : null
        }, `${label}: valid main-frame loaderId`)

        const buildSameDocDiagnostic = (baseline, label, liveState, currentLoaderId, currentDocReqs, extra = {}) => JSON.stringify({
          label,
          selector: extra.selector ?? null,
          targetHref: baseline?.targetHref ?? extra.targetHref ?? null,
          before: baseline ? {
            host: baseline.host ?? null,
            pathname: baseline.pathname ?? null,
            routeName: baseline.routeName ?? null,
            isHydrating: baseline.isHydrating ?? null,
            markerKey: baseline.markerKey ?? null,
            timeOrigin: baseline.timeOrigin,
            docRequests: baseline.docRequests,
            loaderId: baseline.loaderId ?? null
          } : null,
          after: liveState && !liveState.evalError ? {
            host: liveState.host,
            pathname: liveState.pathname,
            routeName: liveState.routeName,
            isHydrating: liveState.isHydrating,
            windowMarker: liveState.windowMarker,
            timeOrigin: liveState.timeOrigin,
            docRequestsDelta: baseline ? currentDocReqs - baseline.docRequests : null,
            loaderId: currentLoaderId
          } : {
            ...(liveState || {}),
            docRequestsDelta: baseline ? currentDocReqs - baseline.docRequests : null,
            loaderId: currentLoaderId
          },
          ...extra
        })

        const checkSameDocViolation = async (baseline, label, liveState = null) => {
          const currentDoc = getDocState()
          const currentLoaderId = currentDoc?.loaderId ?? null
          const currentDocReqs = proxy.getDocumentRequests()
          let s = liveState
          let readErr = null
          if (!s) {
            try {
              s = await readLiveState(baseline.markerKey)
            } catch (err) {
              readErr = err
              s = { evalError: err.message }
            }
          }
          const reasons = []
          if (readErr) reasons.push(`readLiveState threw: ${readErr.message}`)
          else {
            if (s.windowMarker !== 'alive') reasons.push(`window.${baseline.markerKey}=${JSON.stringify(s.windowMarker)}`)
            if (s.timeOrigin !== baseline.timeOrigin) reasons.push(`timeOrigin=${s.timeOrigin} (expected ${baseline.timeOrigin})`)
          }
          if (currentDocReqs !== baseline.docRequests) reasons.push(`docRequestsDelta=${currentDocReqs - baseline.docRequests}`)
          if (typeof baseline?.loaderId !== 'string' || baseline.loaderId.length === 0) {
            reasons.push(`baseline loaderId missing (${JSON.stringify(baseline?.loaderId ?? null)})`)
          } else if (typeof currentLoaderId !== 'string' || currentLoaderId.length === 0) {
            reasons.push(`current loaderId missing (${JSON.stringify(currentLoaderId)})`)
          } else if (currentLoaderId !== baseline.loaderId) {
            reasons.push(`loaderId=${currentLoaderId} (expected ${baseline.loaderId})`)
          }
          if (reasons.length > 0) {
            const diag = buildSameDocDiagnostic(baseline, label, s, currentLoaderId, currentDocReqs, { sameDocReasons: reasons })
            assert.fail(`${label}: unexpected document navigation or invalid loaderId (${reasons.join('; ')}); diag=${diag}`)
          }
        }

        let navOpSeq = 0
        const routerPushTracked = async (target, baseline, stepLabel, { expectCancelled = false } = {}) => {
          const opId = `prod_nav_${++navOpSeq}`
          const started = await evalInPage(`(() => {
            const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
            const router = app?.$router ?? document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$router;
            if (!router) return { ok: false, reason: 'router unavailable' };
            window.__navOps = window.__navOps || {};
            const from = location.pathname;
            const op = { id: ${JSON.stringify(opId)}, step: ${JSON.stringify(stepLabel)}, from, to: ${JSON.stringify(target)}, status: 'pending', failureType: null, error: null, promise: null };
            window.__navOps[op.id] = op;
            op.promise = Promise.resolve(router.push(${JSON.stringify(target)})).then(
              (failure) => {
                op.status = failure ? 'cancelled' : 'resolved';
                op.failureType = failure?.type ?? null;
              },
              (err) => {
                op.status = 'rejected';
                op.error = err?.message || String(err);
              }
            );
            return { ok: true, id: op.id, from, to: op.to };
          })()`)
          assert.equal(started.ok, true, `${stepLabel}: router.push(${target}) failed to start (${started.reason})`)
          const res = await waitOrThrow(async () => {
            await checkSameDocViolation(baseline, `${stepLabel} (during router.push)`)
            const st = await evalInPage(`(() => {
              const op = window.__navOps?.[${JSON.stringify(opId)}];
              return op ? { status: op.status, failureType: op.failureType, error: op.error, from: op.from, to: op.to } : null;
            })()`)
            if (!st || st.status === 'pending') return null
            return st
          }, `${stepLabel}: router.push(${target}) settle`)
          await evalInPage(`delete window.__navOps?.[${JSON.stringify(opId)}]`).catch(() => {})
          if (expectCancelled) {
            assert.equal(res.status, 'cancelled', `${stepLabel}: expected cancelled navigation, got ${JSON.stringify(res)}`)
            assert.ok(res.failureType !== null && res.failureType !== undefined, `${stepLabel}: expected failureType`)
          } else {
            assert.equal(res.status, 'resolved', `${stepLabel}: router.push(${res.from} -> ${res.to}) expected resolved, got ${JSON.stringify(res)}`)
          }
          return res
        }

        const clickElementWithMouse = async (selector, baseline, label) => {
          const prep = await evalInPage(`(() => {
            const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
            if (els.length !== 1) return { ok: false, reason: 'expected 1 element, found ' + els.length };
            const el = els[0];
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
              return { ok: false, reason: 'element not visible/interactive' };
            }
            el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return { ok: false, reason: 'zero bounding rect' };
            const x = rect.left + rect.width / 2;
            const y = rect.top + rect.height / 2;
            const hit = document.elementFromPoint(x, y);
            const hitMatched = Boolean(hit && (hit === el || el.contains(hit)));
            window.__lastMouseClick = null;
            window.addEventListener('click', (e) => {
              window.__lastMouseClick = {
                isTrusted: Boolean(e.isTrusted),
                targetMatched: Boolean(e.target && (e.target === el || el.contains(e.target)))
              };
            }, { capture: true, once: true });
            return { ok: true, x, y, hitMatched, hitTag: hit ? hit.tagName : null, href: el.getAttribute('href') };
          })()`)
          assert.equal(prep.ok, true, `${label}: target ${selector} not ready (${prep.reason})`)
          assert.equal(prep.hitMatched, true, `${label}: elementFromPoint hit ${prep.hitTag} instead of ${selector}`)
          if (baseline) baseline.targetHref = prep.href
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: prep.x, y: prep.y, button: 'none' })
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: prep.x, y: prep.y, button: 'left', clickCount: 1 })
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: prep.x, y: prep.y, button: 'left', clickCount: 1 })

          let clickMeta
          let readError = null
          const deadline = Date.now() + 500
          while (true) {
            try {
              clickMeta = await evalInPage('window.__lastMouseClick')
            } catch (err) {
              readError = err
              break
            }
            if (clickMeta !== null && clickMeta !== undefined) break
            if (Date.now() >= deadline) break
            await new Promise((r) => setTimeout(r, 25))
          }

          if (readError || !clickMeta || clickMeta.isTrusted !== true || clickMeta.targetMatched !== true) {
            const currentDoc = getDocState()
            const currentLoaderId = currentDoc?.loaderId ?? null
            const currentDocReqs = proxy.getDocumentRequests()
            let liveSnap = null
            try {
              liveSnap = baseline ? await readLiveState(baseline.markerKey) : null
            } catch (err) {
              liveSnap = { evalError: err.message }
            }
            const diag = buildSameDocDiagnostic(baseline, label, liveSnap, currentLoaderId, currentDocReqs, {
              selector,
              targetHref: prep.href ?? null,
              clickMeta: clickMeta ?? null,
              readError: readError ? readError.message : null
            })
            if (readError) {
              assert.fail(`${label}: failed to read click evidence (${readError.message}); diag=${diag}`)
            }
            if (!clickMeta) {
              assert.fail(`${label}: missing click evidence (window.__lastMouseClick=${JSON.stringify(clickMeta)}); diag=${diag}`)
            }
            if (clickMeta.isTrusted !== true) {
              assert.fail(`${label}: mouse click must be isTrusted=true (actual ${JSON.stringify(clickMeta.isTrusted)}); diag=${diag}`)
            }
            assert.fail(`${label}: mouse click must hit ${selector} (targetMatched=${JSON.stringify(clickMeta.targetMatched)}); diag=${diag}`)
          }
        }

        const readOnlyState = () => evalInPage(`JSON.parse(document.querySelector('[data-testid="site-only-state"]')?.textContent || '{}')`)

        await send('Page.navigate', { url: 'http://www.medwish.com/site-only' })
        await waitOrThrow(async () => {
          const s = await readLiveState()
          if (s.host !== 'www.medwish.com' || s.pathname !== '/site-only' || !s.interactiveReady) return null
          const only = await readOnlyState()
          return only.matchedBy === 'main-host' ? s : null
        }, 'SSR /site-only main-host interactive')
        await evalInPage(`new Promise((r) => requestAnimationFrame(() => r(true)))`)

        const initial = await readOnlyState()
        assert.equal(initial.siteCode, 'main')
        assert.equal(initial.requestBasePath, '')
        assert.deepEqual(initial.mxAllowedHosts, ['mx.medwish.test'])
        assert.equal(initial.legacySite.siteCode, 'main')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-home"]').getAttribute('href')`), '/')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').getAttribute('href')`), '/ssr-test')

        // 注册全局守卫取消所有进入 /mx/ 的导航，验证 afterEach 收到 failure 时不更新上下文
        const initialTimeOrigin = await evalInPage('performance.timeOrigin')
        const initialDocReqs = proxy.getDocumentRequests()
        await evalInPage(`window.__spaMarker = 'alive'`)
        const mainBaseline = { markerKey: '__spaMarker', timeOrigin: initialTimeOrigin, docRequests: initialDocReqs, loaderId: await waitValidLoaderId('prod main /site-only') }
        await evalInPage(`(() => {
          const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
          const router = app?.$router ?? document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$router;
          window.__removeCancelGuard = router.beforeEach((to) => to.path === '/mx/' ? false : undefined);
        })()`)
        await routerPushTracked('/mx/', mainBaseline, 'prod cancel guard /site-only -> /mx/', { expectCancelled: true })
        const afterCancel = await readOnlyState()
        const afterCancelLive = await readLiveState('__spaMarker')
        await checkSameDocViolation(mainBaseline, 'after cancelled navigation', afterCancelLive)
        assert.equal(afterCancelLive.pathname, '/site-only', 'URL must stay /site-only after cancelled navigation')
        assert.equal(afterCancel.siteCode, 'main')
        assert.equal(afterCancel.requestBasePath, '')
        assert.equal(afterCancel.legacySite.siteCode, 'main')
        assert.equal(afterCancelLive.ctx.siteCode, 'main')
        assert.equal(afterCancelLive.legacySite.siteCode, 'main')

        // 移除取消守卫，验证正常 SPA 进入 /mx/（通过实时 payload.state 与真实页脚链接校验，不依赖占位卡）并返回 /site-only
        await evalInPage(`window.__removeCancelGuard()`)
        await routerPushTracked('/mx/', mainBaseline, 'prod /site-only -> /mx/')
        const inMx = await waitOrThrow(async () => {
          const s = await readLiveState('__spaMarker')
          await checkSameDocViolation(mainBaseline, 'SPA enter /mx/', s)
          return s.pathname === '/mx/' && s.routeName === 'mx-index' && s.ctx?.siteCode === 'mx' && s.ctx?.requestBasePath === '/mx' && s.footerVisible ? s : null
        }, 'SPA enter /mx/')
        assert.equal(inMx.ctx.language, 'es')
        assert.equal(inMx.ctx.currency, 'MXN')
        assert.equal(inMx.legacySite.siteCode, 'mx')
        assert.equal(inMx.legacySite.language, 'es')
        assert.equal(inMx.legacySite.currency, 'MXN')
        assert.equal(inMx.legacySite.basePath, '/mx')
        assert.equal(inMx.footerContactTotalCount, 1)
        assert.equal(inMx.footerContactInFooterCount, 1)
        assert.equal(inMx.footerContactHref, '/mx/contact-us')
        await checkSameDocViolation(mainBaseline, 'SPA enter /mx/', inMx)

        await routerPushTracked('/site-only', mainBaseline, 'prod /mx/ -> /site-only')
        const backSiteOnly = await waitOrThrow(async () => {
          const live = await readLiveState('__spaMarker')
          await checkSameDocViolation(mainBaseline, 'SPA back to /site-only', live)
          if (live.pathname !== '/site-only') return null
          const s = await readOnlyState()
          return s.siteCode === 'main' && s.requestBasePath === '' ? s : null
        }, 'SPA back to /site-only')
        assert.equal(backSiteOnly.legacySite.siteCode, 'main')
        assert.equal(backSiteOnly.legacySite.basePath, '')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-home"]').getAttribute('href')`), '/')

        // 再从 /site-only 进入 /mx/ 后 push('/')，验证双向切换回到主站首页
        await routerPushTracked('/mx/', mainBaseline, 'prod second /site-only -> /mx/')
        await waitOrThrow(async () => {
          const s = await readLiveState('__spaMarker')
          await checkSameDocViolation(mainBaseline, 'second SPA enter /mx/', s)
          return s.pathname === '/mx/' && s.ctx?.siteCode === 'mx'
        }, 'second SPA enter /mx/')
        await routerPushTracked('/', mainBaseline, 'prod second /mx/ -> /')
        const backMainHome = await waitOrThrow(async () => {
          const s = await readLiveState('__spaMarker')
          await checkSameDocViolation(mainBaseline, 'second SPA back to /', s)
          return s.pathname === '/' && s.routeName === 'index' && s.ctx?.siteCode === 'main' && s.ctx?.requestBasePath === '' && s.footerVisible ? s : null
        }, 'second SPA back to /')
        assert.equal(backMainHome.legacySite.siteCode, 'main')
        assert.equal(backMainHome.legacySite.basePath, '')
        assert.equal(backMainHome.footerContactTotalCount, 1)
        assert.equal(backMainHome.footerContactInFooterCount, 1)
        assert.equal(backMainHome.footerContactHref, '/contact-us')
        await checkSameDocViolation(mainBaseline, 'second SPA back to /', backMainHome)

        // 从 MX 独立域名进入同一页面：不调用 useSitePath() 也保持 MX 与空 requestBasePath
        await send('Page.navigate', { url: 'http://mx.medwish.test/site-only' })
        await waitOrThrow(async () => {
          const s = await readLiveState()
          if (s.host !== 'mx.medwish.test' || s.pathname !== '/site-only' || !s.interactiveReady) return null
          const only = await readOnlyState()
          return only.matchedBy === 'mx-host' && only.requestBasePath === '' ? s : null
        }, 'SSR /site-only on MX host interactive')
        await evalInPage(`new Promise((r) => requestAnimationFrame(() => r(true)))`)
        const mxTimeOrigin = await evalInPage('performance.timeOrigin')
        const mxDocReqs = proxy.getDocumentRequests()
        await evalInPage(`window.__mxMarker = 'alive'`)
        const mxBaseline = { markerKey: '__mxMarker', timeOrigin: mxTimeOrigin, docRequests: mxDocReqs, loaderId: await waitValidLoaderId('prod MX /site-only') }
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').getAttribute('href')`), '/ssr-test')
        await clickElementWithMouse('[data-testid="site-only-ssr"]', mxBaseline, 'MX host site-only-ssr click')
        await waitOrThrow(async () => {
          const s = await readLiveState('__mxMarker')
          await checkSameDocViolation(mxBaseline, 'MX host SPA to /ssr-test', s)
          if (s.pathname !== '/ssr-test' || !s.hasRouter) return null
          const hasMarker = await evalInPage(`Boolean(document.querySelector('[data-testid="site-context"]')) && document.querySelector('h1')?.textContent === 'SSR 测试页'`)
          return hasMarker ? s : null
        }, 'MX host SPA to /ssr-test ready')
        await checkSameDocViolation(mxBaseline, 'MX host SPA to /ssr-test')
        await routerPushTracked('/site-only', mxBaseline, 'MX host /ssr-test -> /site-only')
        const mxBack = await waitOrThrow(async () => {
          const live = await readLiveState('__mxMarker')
          await checkSameDocViolation(mxBaseline, 'MX host SPA back to /site-only', live)
          if (live.pathname !== '/site-only') return null
          const s = await readOnlyState()
          return s.siteCode === 'mx' && s.matchedBy === 'mx-host' && s.requestBasePath === '' ? s : null
        }, 'MX host SPA back to /site-only')
        const mxBackLive = await readLiveState('__mxMarker')
        assert.equal(mxBack.legacySite.siteCode, 'mx')
        assert.equal(mxBackLive.ctx.matchedBy, 'mx-host')
        assert.equal(mxBackLive.legacySite.siteCode, 'mx')
        assert.equal(mxBackLive.legacySite.basePath, '')
        await checkSameDocViolation(mxBaseline, 'MX host SPA back to /site-only', mxBackLive)
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-home"]').getAttribute('href')`), '/')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').getAttribute('href')`), '/ssr-test')
        assert.deepEqual(await evalInPage('window.__vueWarnings || []'), [])
        assert.deepEqual(consoleErrors.filter((line) => /hydration|mismatch|vue-router|warn/i.test(line)), [])
      })
    })

    await st.test('staging：启动环境为 staging 时客户端 SSR 首屏与 SPA 切换均读取 staging', async (sub) => {
      const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'mx.medwish.test' })
      sub.after(async () => server.stop())

      await withHostProxy(server.port, async (proxy) => {
        const browser = await launchBrowserSession(chromePath)
        sub.after(async () => browser.close())
        const { send, evalInPage, waitOrThrow, consoleErrors, getDocState } = browser

        await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

        const readLiveState = (markerKey = null) => evalInPage(`(() => {
          const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
          const router = app?.$router ?? document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$router;
          const ctx = app?.payload?.state?.['$srequest-site-context'] ?? null;
          const legacySite = app?.payload?.state?.['$ssite'] ?? null;
          const siteEnv = app?.payload?.state?.['$ssite-env'] ?? null;
          const allFooterContacts = Array.from(document.querySelectorAll('[data-testid="footer-contact-us"]'));
          const inFooterAnchors = Array.from(document.querySelectorAll('footer.footer-box a[data-testid="footer-contact-us"]'));
          const footer = document.querySelector('footer.footer-box');
          const footerRect = footer ? footer.getBoundingClientRect() : null;
          const mk = ${JSON.stringify(markerKey)};
          return {
            readyState: document.readyState,
            host: location.host,
            pathname: location.pathname,
            isHydrating: app ? Boolean(app.isHydrating) : null,
            interactiveReady: Boolean(document.readyState === 'complete' && app && app.isHydrating === false && router && router.currentRoute?.value?.name),
            routeName: router?.currentRoute?.value?.name ?? null,
            footerVisible: Boolean(footer && getComputedStyle(footer).display !== 'none' && footerRect && footerRect.width > 0 && footerRect.height > 0),
            footerContactTotalCount: allFooterContacts.length,
            footerContactInFooterCount: inFooterAnchors.length,
            footerContactHref: inFooterAnchors.length === 1 ? inFooterAnchors[0].getAttribute('href') : null,
            windowMarker: mk ? (window[mk] ?? null) : null,
            timeOrigin: performance.timeOrigin,
            siteEnv,
            ctx: ctx ? JSON.parse(JSON.stringify(ctx)) : null,
            legacySite: legacySite ? JSON.parse(JSON.stringify(legacySite)) : null
          };
        })()`)

        const waitValidLoaderId = async (label) => waitOrThrow(() => {
          const id = getDocState()?.loaderId
          return typeof id === 'string' && id.length > 0 ? id : null
        }, `${label}: valid main-frame loaderId`)

        const checkSameDocViolation = async (baseline, label, liveState = null) => {
          const currentDoc = getDocState()
          const currentLoaderId = currentDoc?.loaderId ?? null
          const currentDocReqs = proxy.getDocumentRequests()
          let s = liveState
          let readErr = null
          if (!s) {
            try {
              s = await readLiveState(baseline.markerKey)
            } catch (err) {
              readErr = err
              s = { evalError: err.message }
            }
          }
          const reasons = []
          if (readErr) reasons.push(`readLiveState threw: ${readErr.message}`)
          else {
            if (s.windowMarker !== 'alive') reasons.push(`window.${baseline.markerKey}=${JSON.stringify(s.windowMarker)}`)
            if (s.timeOrigin !== baseline.timeOrigin) reasons.push(`timeOrigin=${s.timeOrigin} (expected ${baseline.timeOrigin})`)
          }
          if (currentDocReqs !== baseline.docRequests) reasons.push(`docRequestsDelta=${currentDocReqs - baseline.docRequests}`)
          if (typeof baseline?.loaderId !== 'string' || baseline.loaderId.length === 0) {
            reasons.push(`baseline loaderId missing (${JSON.stringify(baseline?.loaderId ?? null)})`)
          } else if (typeof currentLoaderId !== 'string' || currentLoaderId.length === 0) {
            reasons.push(`current loaderId missing (${JSON.stringify(currentLoaderId)})`)
          } else if (currentLoaderId !== baseline.loaderId) {
            reasons.push(`loaderId=${currentLoaderId} (expected ${baseline.loaderId})`)
          }
          if (reasons.length > 0) {
            assert.fail(`${label}: unexpected document navigation or invalid loaderId (${reasons.join('; ')}); host=${s?.host ?? null} path=${s?.pathname ?? null} route=${s?.routeName ?? null} isHydrating=${s?.isHydrating ?? null} loaderId=${currentLoaderId}`)
          }
        }

        let navOpSeq = 0
        const routerPushTracked = async (target, baseline, stepLabel) => {
          const opId = `staging_nav_${++navOpSeq}`
          const started = await evalInPage(`(() => {
            const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
            const router = app?.$router ?? document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$router;
            if (!router) return { ok: false, reason: 'router unavailable' };
            window.__navOps = window.__navOps || {};
            const from = location.pathname;
            const op = { id: ${JSON.stringify(opId)}, step: ${JSON.stringify(stepLabel)}, from, to: ${JSON.stringify(target)}, status: 'pending', failureType: null, error: null, promise: null };
            window.__navOps[op.id] = op;
            op.promise = Promise.resolve(router.push(${JSON.stringify(target)})).then(
              (failure) => {
                op.status = failure ? 'cancelled' : 'resolved';
                op.failureType = failure?.type ?? null;
              },
              (err) => {
                op.status = 'rejected';
                op.error = err?.message || String(err);
              }
            );
            return { ok: true, id: op.id, from, to: op.to };
          })()`)
          assert.equal(started.ok, true, `${stepLabel}: router.push(${target}) failed to start (${started.reason})`)
          const res = await waitOrThrow(async () => {
            await checkSameDocViolation(baseline, `${stepLabel} (during router.push)`)
            const st = await evalInPage(`(() => {
              const op = window.__navOps?.[${JSON.stringify(opId)}];
              return op ? { status: op.status, failureType: op.failureType, error: op.error, from: op.from, to: op.to } : null;
            })()`)
            if (!st || st.status === 'pending') return null
            return st
          }, `${stepLabel}: router.push(${target}) settle`)
          await evalInPage(`delete window.__navOps?.[${JSON.stringify(opId)}]`).catch(() => {})
          assert.equal(res.status, 'resolved', `${stepLabel}: router.push(${res.from} -> ${res.to}) expected resolved, got ${JSON.stringify(res)}`)
          return res
        }

        await send('Page.navigate', { url: 'http://staging.medwish.com/' })
        const initialStaging = await waitOrThrow(async () => {
          const s = await readLiveState()
          return s.host === 'staging.medwish.com' && s.pathname === '/' && s.interactiveReady && s.siteEnv === 'staging' && s.ctx?.siteCode === 'main' && s.footerVisible ? s : null
        }, 'SSR staging home interactive')
        await evalInPage(`new Promise((r) => requestAnimationFrame(() => r(true)))`)
        assert.equal(initialStaging.siteEnv, 'staging')
        assert.equal(initialStaging.ctx.isStagingHost, true)
        assert.equal(initialStaging.legacySite.siteCode, 'main')
        assert.equal(initialStaging.footerContactTotalCount, 1)
        assert.equal(initialStaging.footerContactInFooterCount, 1)
        assert.equal(initialStaging.footerContactHref, '/contact-us')

        const stagingTimeOrigin = initialStaging.timeOrigin
        const stagingDocReqs = proxy.getDocumentRequests()
        await evalInPage(`window.__spaMarker = 'alive'`)
        const stagingBaseline = { markerKey: '__spaMarker', timeOrigin: stagingTimeOrigin, docRequests: stagingDocReqs, loaderId: await waitValidLoaderId('staging home /') }

        await routerPushTracked('/mx/', stagingBaseline, 'staging step 1: / -> /mx/')
        const stagingMx = await waitOrThrow(async () => {
          const s = await readLiveState('__spaMarker')
          await checkSameDocViolation(stagingBaseline, 'staging SPA to /mx/', s)
          return s.pathname === '/mx/' && s.routeName === 'mx-index' && s.ctx?.siteCode === 'mx' && s.footerVisible ? s : null
        }, 'SPA to /mx/')
        assert.equal(stagingMx.siteEnv, 'staging')
        assert.equal(stagingMx.legacySite.siteCode, 'mx')
        assert.equal(stagingMx.legacySite.basePath, '/mx')
        assert.equal(stagingMx.footerContactTotalCount, 1)
        assert.equal(stagingMx.footerContactInFooterCount, 1)
        assert.equal(stagingMx.footerContactHref, '/mx/contact-us')

        await routerPushTracked('/', stagingBaseline, 'staging step 2: /mx/ -> /')
        const stagingMain = await waitOrThrow(async () => {
          const s = await readLiveState('__spaMarker')
          await checkSameDocViolation(stagingBaseline, 'staging SPA back to /', s)
          return s.pathname === '/' && s.routeName === 'index' && s.ctx?.siteCode === 'main' && s.ctx?.requestBasePath === '' && s.footerVisible ? s : null
        }, 'SPA back to /')
        assert.equal(stagingMain.siteEnv, 'staging')
        assert.equal(stagingMain.legacySite.siteCode, 'main')
        assert.equal(stagingMain.footerContactTotalCount, 1)
        assert.equal(stagingMain.footerContactInFooterCount, 1)
        assert.equal(stagingMain.footerContactHref, '/contact-us')

        await routerPushTracked('/site-only', stagingBaseline, 'staging step 3: / -> /site-only')
        await waitOrThrow(async () => {
          const s = await readLiveState('__spaMarker')
          await checkSameDocViolation(stagingBaseline, 'staging SPA /site-only', s)
          return s.pathname === '/site-only' && await evalInPage(`document.querySelector('[data-testid="site-only-env"]')?.textContent === 'staging'`)
        }, 'SPA /site-only siteEnv=staging')
        const stagingOnlyState = await evalInPage(`JSON.parse(document.querySelector('[data-testid="site-only-state"]').textContent)`)
        assert.equal(stagingOnlyState.siteEnv, 'staging')
        await checkSameDocViolation(stagingBaseline, 'staging SPA /site-only final')
        assert.deepEqual(await evalInPage('window.__vueWarnings || []'), [])
        assert.deepEqual(consoleErrors.filter((line) => /hydration|mismatch|vue-router|warn/i.test(line)), [])
      })
    })
  })
})

test('M2.5.2.1 运行时 dev MX Host 白名单校验：启动 Nitro 时按最终 siteEnv 对完整白名单 fail-fast', { timeout: 90000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before `pnpm test:site`.')

  await t.test('NUXT_PUBLIC_SITE_ENV=dev + NUXT_MX_HOSTS=mx.medwish.com：拒绝启动', async () => {
    const { code } = await expectNitroStartupFailure(
      { NUXT_PUBLIC_SITE_ENV: 'dev', NUXT_MX_HOSTS: 'mx.medwish.com' },
      /NUXT_MX_HOSTS in dev environment only allows localhost/
    )
    assert.notEqual(code, 0)
  })

  await t.test('NUXT_PUBLIC_SITE_ENV=dev + NUXT_PUBLIC_MX_ALLOWED_HOSTS=mx.medwish.com：拒绝启动', async () => {
    const { code } = await expectNitroStartupFailure(
      { NUXT_PUBLIC_SITE_ENV: 'dev', NUXT_PUBLIC_MX_ALLOWED_HOSTS: 'mx.medwish.com' },
      /NUXT_MX_HOSTS in dev environment only allows localhost/
    )
    assert.notEqual(code, 0)
  })

  await t.test('NUXT_PUBLIC_SITE_ENV=dev + NUXT_MX_ALLOWED_HOSTS=mx.medwish.com：拒绝启动（覆盖第三个别名）', async () => {
    const { code } = await expectNitroStartupFailure(
      { NUXT_PUBLIC_SITE_ENV: 'dev', NUXT_MX_ALLOWED_HOSTS: 'mx.medwish.com' },
      /NUXT_MX_HOSTS in dev environment only allows localhost/
    )
    assert.notEqual(code, 0)
  })

  await t.test('NUXT_PUBLIC_SITE_ENV=dev + NUXT_MX_HOSTS=mx.medwish.test：正常启动且 SSR 下发 dev', async (st) => {
    const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'dev', NUXT_MX_HOSTS: 'mx.medwish.test' })
    st.after(async () => server.stop())
    const res = await httpRequest(server.port, '/site-only', { host: 'mx.medwish.test' })
    assert.equal(res.status, 200)
    assert.equal(extractSiteState(res.body).siteCode, 'mx')
    assert.equal(extractSerializedSiteEnv(res.body), 'dev')
  })

  await t.test('NUXT_PUBLIC_SITE_ENV=prod + NUXT_MX_HOSTS=mx.medwish.com：正常启动', async (st) => {
    const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.com' })
    st.after(async () => server.stop())
    const res = await httpRequest(server.port, '/site-only', { host: 'mx.medwish.com' })
    assert.equal(res.status, 200)
    assert.equal(extractSiteState(res.body).siteCode, 'mx')
    assert.equal(extractSerializedSiteEnv(res.body), 'prod')
  })

  await t.test('NUXT_PUBLIC_SITE_ENV=staging + 合法 MX Host：正常启动', async (st) => {
    const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'mx.medwish.test' })
    st.after(async () => server.stop())
    const res = await httpRequest(server.port, '/site-only', { host: 'mx.medwish.test' })
    assert.equal(res.status, 200)
    assert.equal(extractSiteState(res.body).siteCode, 'mx')
    assert.equal(extractSerializedSiteEnv(res.body), 'staging')
  })

  await t.test('兼容别名不得绕过首选变量校验：NUXT_SITE_ENV=prod 不能绕过 NUXT_PUBLIC_SITE_ENV=dev，反之亦然', async () => {
    await expectNitroStartupFailure(
      { NUXT_PUBLIC_SITE_ENV: 'dev', NUXT_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.com' },
      /NUXT_MX_HOSTS in dev environment only allows localhost/
    )
    // NUXT_SITE_ENV=dev 时，即使 runtimeConfig 构建默认 prod，也按最终 dev 校验并拒绝正式 MX Host
    await expectNitroStartupFailure(
      { NUXT_SITE_ENV: 'dev', NUXT_MX_HOSTS: 'mx.medwish.com' },
      /NUXT_MX_HOSTS in dev environment only allows localhost/
    )
  })

  await t.test('M3.4.1 staging 环境 NUXT_MX_HOSTS 与主站 Host 冲突：拒绝启动（fail-fast）', async () => {
    for (const conflictHost of ['staging.medwish.com', 'www.medwish.com', 'WWW.Medwish.COM:443']) {
      const normalizedConflict = conflictHost.toLowerCase().replace(/:\d+$/, '')
      const { code, logs } = await expectNitroStartupFailure(
        { NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: conflictHost },
        /NUXT_MX_HOSTS conflicts with main site allowed hosts in staging environment/
      )
      assert.notEqual(code, 0, `staging conflict ${conflictHost} must exit non-zero`)
      assert.ok(logs.includes(normalizedConflict), `startup error log must include conflicting host ${normalizedConflict}`)
    }
  })

  await t.test('M3.4.1 prod 环境 NUXT_MX_HOSTS 与主站 Host 冲突：拒绝启动（fail-fast）', async () => {
    for (const conflictHost of ['www.medwish.com', 'medwish.com']) {
      const { code } = await expectNitroStartupFailure(
        { NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: conflictHost },
        /NUXT_MX_HOSTS conflicts with main site allowed hosts in prod environment/
      )
      assert.notEqual(code, 0, `prod conflict ${conflictHost} must exit non-zero`)
    }
  })

  await t.test('M3.4.2 任意环境配置通配符 MX Host：构建/启动阶段明确拒绝（fail-fast，不再静默失效）', async () => {
    for (const environment of ['staging', 'prod']) {
      for (const wildcardHost of ['*', '*.medwish.com', '*medwish.com', '*.mx.medwish.com']) {
        const { code } = await expectNitroStartupFailure(
          { NUXT_PUBLIC_SITE_ENV: environment, NUXT_MX_HOSTS: wildcardHost },
          /wildcards are not supported/
        )
        assert.notEqual(code, 0, `${environment} wildcard ${wildcardHost} must exit non-zero`)
      }
    }
  })

  await t.test('M3.4.1 NUXT_MX_HOSTS 配置非法格式时拒绝启动（fail-fast）', async () => {
    for (const environment of ['staging', 'prod']) {
      await expectNitroStartupFailure(
        { NUXT_PUBLIC_SITE_ENV: environment, NUXT_MX_HOSTS: 'https://mx.medwish.com' },
        /Invalid NUXT_MX_HOSTS/
      )
    }
  })

  await t.test('M3.4.1 正常主站 Host、合法 MX 子路径、合法 MX 独立域名与未知 Host /mx 请求行为', async (st) => {
    const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: 'mx.medwish.com' })
    st.after(async () => server.stop())

    // 正常主站 Host
    const mainRes = await httpRequest(server.port, '/site-only', { host: 'www.medwish.com' })
    assert.equal(mainRes.status, 200)
    assert.equal(mainRes.headers['x-robots-tag'], undefined)
    assert.equal(extractSiteState(mainRes.body).siteCode, 'main')

    // 合法 MX 子路径
    const mxPathRes = await httpRequest(server.port, '/mx/', { host: 'www.medwish.com' })
    assert.equal(mxPathRes.status, 200)
    assert.equal(mxPathRes.headers['x-robots-tag'], undefined)
    const mxPathState = extractSiteState(mxPathRes.body)
    assert.equal(mxPathState.siteCode, 'mx')
    assert.equal(mxPathState.requestBasePath, '/mx')
    assert.equal(mxPathState.logicalPath, '/')

    // 合法 MX 独立域名（请求带大写/端口/尾点时，经 normalizeHost 后仍精确命中）
    for (const mxRequestHost of ['mx.medwish.com', 'MX.MEDWISH.COM:443', 'mx.medwish.com.']) {
      const mxDomainRes = await httpRequest(server.port, '/', { host: mxRequestHost })
      assert.equal(mxDomainRes.status, 200)
      assert.equal(mxDomainRes.headers['x-robots-tag'], undefined)
      const mxDomainState = extractSiteState(mxDomainRes.body)
      assert.equal(mxDomainState.siteCode, 'mx')
      assert.equal(mxDomainState.matchedBy, 'mx-host')
      assert.equal(mxDomainState.requestBasePath, '')
    }

    // 未知 Host 请求 /mx：不串站、不输出 Canonical、强制 noindex
    const unknownMxRes = await httpRequest(server.port, '/mx/', { host: 'evil.example.com' })
    assert.equal(unknownMxRes.status, 200)
    assert.equal(unknownMxRes.headers['x-robots-tag'], 'noindex, nofollow')
    assert.doesNotMatch(unknownMxRes.body, /<link rel="canonical"/)
    const unknownMxState = extractSiteState(unknownMxRes.body)
    assert.equal(unknownMxState.siteCode, 'mx')
    assert.equal(unknownMxState.isTrustedHost, false)
  })
})
