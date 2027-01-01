import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { extractSiteState, extractTestId as extractTestIdFromHtml, httpRequest, startNitroServer } from './helpers/http.mjs'
import {
  assertHeadContract,
  assertHeadTimeline,
  assertNoStackOrServerPathLeak,
  normalizeBrowserSnapshot,
  parseHeadFromHtml
} from './helpers/head-contract.mjs'
import { buildExpectedHead } from './helpers/head-fixtures.mjs'
import {
  assertSameDocumentSpa,
  captureSpaBaseline,
  findChrome,
  getBrowserVersion,
  getSettledHeadSnapshot,
  launchBrowserSession,
  withHostProxy
} from './helpers/cdp-browser.mjs'

const chromePath = findChrome()

/** 在构建产物中定位包含指定页面特征文本的非 entry chunk 文件名（不含路由名的哈希 chunk） */
const findPageChunkFile = (componentName) => {
  const dir = join(process.cwd(), '.output', 'public', '_nuxt')
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.js')) continue
    const code = readFileSync(join(dir, file), 'utf8')
    if (code.includes(`__name:"${componentName}"`)) return file
  }
  return null
}

const startProdServer = () => startNitroServer({
  NUXT_PUBLIC_SITE_ENV: 'prod',
  NUXT_MX_HOSTS: 'mx.medwish.test',
  NUXT_SEO_TEST_ROUTES_ENABLED: 'true',
  NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1'
})

const getNuxtAppExpr = `(() => {
  const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
  if (!app) throw new Error('Nuxt app instance is not accessible');
  return app;
})()`

const spaPush = async (browser, proxy, baseline, target, label) => {
  const pushResult = await browser.evalInPage(`(async () => {
    const app = ${getNuxtAppExpr};
    try {
      const failure = await app.$router.push(${JSON.stringify(target)});
      await new Promise((r) => setTimeout(r, 30));
      return { ok: true, isFailure: Boolean(failure), failureType: failure?.type ?? null };
    } catch (err) {
      return { ok: false, message: String(err?.message ?? err) };
    }
  })()`)
  await browser.waitOrThrow(() => browser.evalInPage(`window.__NUXT__ ? Boolean(document.querySelector('#__nuxt')?.__vue_app__) : true`), `${label} app alive`)
  await browser.waitTwoFrames()
  await assertSameDocumentSpa(browser, proxy, baseline, label)
  return pushResult
}

const clickSelector = async (browser, selector, label) => {
  const clicked = await browser.evalInPage(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`)
  assert.ok(clicked, `[${label}] clickable element must exist: ${selector}`)
  await browser.waitTwoFrames()
}

const assertBrowserHead = async (browser, expected, label) => {
  const raw = await getSettledHeadSnapshot(browser)
  const snap = normalizeBrowserSnapshot(raw)
  assertHeadContract(snap, expected, label)
  return snap
}

test('M3.3 浏览器环境前置条件：必须存在本机 Chrome/Edge（禁止静默 skip）', () => {
  assert.ok(chromePath, 'M3.3 requires local Chrome or Edge for real-browser SPA verification')
})

test('M3.3 SPA SEO 专项：页面切换、12 类标签唯一性、站点隔离、取消/竞态/404/500、历史与 Hydration', async (t) => {
  const browserVersion = await getBrowserVersion(chromePath)
  t.diagnostic(`Browser: ${browserVersion}`)
  const server = await startProdServer()
  t.after(() => server.stop())

  await withHostProxy(server.port, async (proxy) => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())

    const assertNoVueWarnings = async (label) => {
      const warnings = await browser.evalInPage(`window.__vueWarnings`)
      assert.deepEqual(warnings, [], `[${label}] no Vue hydration / router warnings expected: ${JSON.stringify(warnings)}`)
    }

    // =========================================================================
    // A. SPA 页面切换（主站 Host 6 路径 + MX 独立域名 Host 4 路径）
    // =========================================================================
    await t.test('A. SPA 页面切换：主站 Host 与 MX 独立域名 Host 全链路 Head 与 12 类唯一性', async () => {
      await browser.navigate('http://www.medwish.com/')
      let baseline = await captureSpaBaseline(browser, proxy)
      await assertBrowserHead(browser, buildExpectedHead({ host: 'www.medwish.com', path: '/', siteCode: 'main', routeKind: 'home' }), 'A-main-start')

      const mainSteps = [
        { target: '/ssr-test', routeKind: 'ssr-test', siteCode: 'main', status: 200 },
        { target: '/site-only', routeKind: 'site-only', siteCode: 'main', status: 200 },
        { target: '/mx/', routeKind: 'home', siteCode: 'mx', status: 200 },
        { target: '/', routeKind: 'home', siteCode: 'main', status: 200 },
        { target: '/mx/ssr-test', routeKind: '404', siteCode: 'mx', status: 404 },
        { target: '/mx/site-only', routeKind: '404', siteCode: 'mx', status: 404 },
        { target: '/site-only', routeKind: 'site-only', siteCode: 'main', status: 200 },
        { target: '/', routeKind: 'home', siteCode: 'main', status: 200 }
      ]
      for (const step of mainSteps) {
        await spaPush(browser, proxy, baseline, step.target, `A-main ${step.target}`)
        await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === ${JSON.stringify(step.target)}`), `A-main url ${step.target}`)
        const expected = buildExpectedHead({ host: 'www.medwish.com', path: step.target, siteCode: step.siteCode, routeKind: step.routeKind, statusCode: step.status })
        await assertBrowserHead(browser, expected, `A-main ${step.target}`)
        await assertNoVueWarnings(`A-main ${step.target}`)
      }

      // MX 独立域名 Host（同源 SPA 切换）
      await browser.navigate('http://mx.medwish.test/')
      baseline = await captureSpaBaseline(browser, proxy)
      await assertBrowserHead(browser, buildExpectedHead({ host: 'mx.medwish.test', path: '/', siteCode: 'mx', routeKind: 'home' }), 'A-mx-start')

      const mxSteps = [
        { target: '/ssr-test', routeKind: 'ssr-test', logicalPath: '/ssr-test' },
        { target: '/site-only', routeKind: 'site-only', logicalPath: '/site-only' },
        { target: '/ssr-test', routeKind: 'ssr-test', logicalPath: '/ssr-test' },
        { target: '/', routeKind: 'home', logicalPath: '/' }
      ]
      for (const step of mxSteps) {
        await spaPush(browser, proxy, baseline, step.target, `A-mx ${step.target}`)
        await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === ${JSON.stringify(step.target)}`), `A-mx url ${step.target}`)
        const liveState = await browser.evalInPage(`(() => {
          const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
          const ctx = app?.payload?.state?.['$srequest-site-context'] ?? null;
          const legacySite = app?.payload?.state?.['$ssite'] ?? null;
          const siteOnlyEl = document.querySelector('[data-testid="site-only-state"]');
          return {
            ctx: ctx ? JSON.parse(JSON.stringify(ctx)) : null,
            legacySite: legacySite ? JSON.parse(JSON.stringify(legacySite)) : null,
            siteOnlyState: siteOnlyEl ? JSON.parse(siteOnlyEl.textContent) : null
          };
        })()`)
        assert.ok(liveState.ctx, `A-mx ${step.target} must have live $srequest-site-context`)
        assert.ok(liveState.legacySite, `A-mx ${step.target} must have live $ssite`)
        assert.equal(liveState.ctx.siteCode, 'mx', 'MX standalone host must keep siteCode=mx across SPA navigation')
        assert.equal(liveState.ctx.matchedBy, 'mx-host', 'MX standalone host must keep matchedBy=mx-host')
        assert.equal(liveState.ctx.requestBasePath, '', 'MX standalone host requestBasePath must stay empty')
        assert.equal(liveState.ctx.logicalPath, step.logicalPath, `MX standalone host logicalPath for ${step.target}`)
        assert.equal(liveState.legacySite.siteCode, 'mx', 'MX standalone host $ssite.siteCode must stay mx')
        assert.equal(liveState.legacySite.basePath, '', 'MX standalone host $ssite.basePath must stay empty')
        if (step.routeKind === 'site-only') {
          assert.ok(liveState.siteOnlyState, 'A-mx /site-only must render site-only-state DOM')
          assert.equal(liveState.siteOnlyState.siteCode, 'mx')
          assert.equal(liveState.siteOnlyState.requestBasePath, '')
        }
        const expected = buildExpectedHead({ host: 'mx.medwish.test', path: step.target, siteCode: 'mx', routeKind: step.routeKind })
        await assertBrowserHead(browser, expected, `A-mx ${step.target}`)
        await assertNoVueWarnings(`A-mx ${step.target}`)
      }
    })

    // =========================================================================
    // B. Canonical 与站点隔离（双向切换 + Query 白名单 + 跨源真实导航）
    // =========================================================================
    await t.test('B. Canonical 与站点隔离：主站 ↔ MX 双向切换、Query 剥离与跨源整页导航', async () => {
      await browser.navigate('http://www.medwish.com/')
      const baseline = await captureSpaBaseline(browser, proxy)

      const chain = [
        { target: '/mx/', siteCode: 'mx', routeKind: 'home', canonical: 'https://www.medwish.com/mx/' },
        { target: '/', siteCode: 'main', routeKind: 'home', canonical: 'https://www.medwish.com/' },
        { target: '/ssr-test', siteCode: 'main', routeKind: 'ssr-test', canonical: null },
        { target: '/mx/', siteCode: 'mx', routeKind: 'home', canonical: 'https://www.medwish.com/mx/' },
        { target: '/site-only', siteCode: 'main', routeKind: 'site-only', canonical: null },
        { target: '/mx/?utm_source=spa&gclid=abc', siteCode: 'mx', routeKind: 'home', canonical: 'https://www.medwish.com/mx/' },
        { target: '/', siteCode: 'main', routeKind: 'home', canonical: 'https://www.medwish.com/' }
      ]
      for (const item of chain) {
        await spaPush(browser, proxy, baseline, item.target, `B ${item.target}`)
        const expected = buildExpectedHead({ host: 'www.medwish.com', path: item.target, siteCode: item.siteCode, routeKind: item.routeKind })
        assert.equal(expected.canonical, item.canonical)
        await assertBrowserHead(browser, expected, `B ${item.target}`)
      }

      // 跨源真实导航：主站 /site-only → mx.medwish.test/site-only（允许新 loaderId 与 timeOrigin）
      const beforeCrossDoc = browser.getDocState()
      const loadPromise = browser.waitForNextLoad()
      await browser.evalInPage(`(() => {
        const a = document.createElement('a');
        a.href = 'http://mx.medwish.test/site-only';
        a.id = 'm33-cross-link';
        document.body.appendChild(a);
        a.click();
      })()`)
      await loadPromise
      await browser.waitOrThrow(() => browser.evalInPage(`location.host === 'mx.medwish.test' && location.pathname === '/site-only' && Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'B cross-origin load')
      await browser.waitTwoFrames()
      const afterCrossDoc = browser.getDocState()
      const crossTimeOrigin = await browser.readTimeOrigin()
      assert.notEqual(afterCrossDoc.loaderId, beforeCrossDoc.loaderId, 'cross-origin navigation should create a new loaderId')
      assert.ok(crossTimeOrigin > baseline.timeOrigin, 'cross-origin navigation should create a new timeOrigin')
      await assertBrowserHead(browser, buildExpectedHead({ host: 'mx.medwish.test', path: '/site-only', siteCode: 'mx', routeKind: 'site-only' }), 'B cross-origin mx site-only')
    })

    // =========================================================================
    // C1-C4 & C6：导航取消、快速连点、SPA 404 与 Chunk 加载失败
    // =========================================================================
    await t.test('C1/C2. 导航前同步取消与异步守卫延迟取消后 Head 完全不变', async () => {
      await browser.navigate('http://www.medwish.com/site-only')
      const baseline = await captureSpaBaseline(browser, proxy)
      const before = await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', routeKind: 'site-only' }), 'C1-before')

      const syncCancel = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const remove = app.$router.beforeEach((to) => to.path === '/mx/' ? false : undefined);
        try {
          const failure = await app.$router.push('/mx/');
          await new Promise((r) => setTimeout(r, 50));
          return { path: location.pathname, isCancelled: Boolean(failure) };
        } finally {
          remove();
        }
      })()`)
      assert.equal(syncCancel.path, '/site-only')
      assert.equal(syncCancel.isCancelled, true)
      await assertSameDocumentSpa(browser, proxy, baseline, 'C1-sync-cancel')
      const afterSync = await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', routeKind: 'site-only' }), 'C1-after')
      assert.deepEqual(afterSync, before, 'C1 head must remain identical after cancelled navigation')

      const asyncCancel = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const remove = app.$router.beforeEach(async (to) => {
          if (to.path === '/mx/') {
            await new Promise((r) => setTimeout(r, 200));
            return false;
          }
        });
        try {
          const pending = app.$router.push('/mx/');
          await new Promise((r) => setTimeout(r, 100));
          const midTitle = document.title;
          await pending;
          await new Promise((r) => setTimeout(r, 150));
          return { path: location.pathname, midTitle, finalTitle: document.title };
        } finally {
          remove();
        }
      })()`)
      assert.equal(asyncCancel.path, '/site-only')
      assert.equal(asyncCancel.midTitle, before.title)
      assert.equal(asyncCancel.finalTitle, before.title)
      await assertSameDocumentSpa(browser, proxy, baseline, 'C2-async-cancel')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', routeKind: 'site-only' }), 'C2-after')
    })

    await t.test('C3. 快速连续点击不同页面：被取代导航不污染最终 Head', async () => {
      await browser.navigate('http://www.medwish.com/')
      const baseline = await captureSpaBaseline(browser, proxy)

      const rapidResult = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const results = await Promise.allSettled([
          app.$router.push('/ssr-test'),
          app.$router.push('/mx/'),
          app.$router.push('/site-only')
        ]);
        await new Promise((r) => setTimeout(r, 80));
        return { path: location.pathname, results: results.map((r) => r.status) };
      })()`)
      assert.equal(rapidResult.path, '/site-only')
      await assertSameDocumentSpa(browser, proxy, baseline, 'C3-rapid-sync')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', routeKind: 'site-only' }), 'C3-rapid-final')

      // 第二轮：在导航前拦截 ssr-test chunk 首次加载并延迟 300ms，50ms 内改跳 site-only
      const ssrChunkFile = findPageChunkFile('ssr-test')
      assert.ok(ssrChunkFile, 'C3 must locate ssr-test page chunk in .output')
      await browser.send('Network.enable')
      await browser.send('Network.setCacheDisabled', { cacheDisabled: true })
      let pausedCount = 0
      await browser.send('Fetch.enable', { patterns: [{ urlPattern: `*/_nuxt/${ssrChunkFile}`, requestStage: 'Request' }] })
      const offPaused = browser.onEvent('Fetch.requestPaused', (params) => {
        pausedCount += 1
        setTimeout(() => {
          browser.send('Fetch.continueRequest', { requestId: params.requestId }).catch(() => {})
        }, 300)
      })
      try {
        await browser.navigate('http://www.medwish.com/')
        const baseline2 = await captureSpaBaseline(browser, proxy)
        const delayed = await browser.evalInPage(`(async () => {
          const app = ${getNuxtAppExpr};
          const first = app.$router.push('/ssr-test').catch((e) => String(e));
          await new Promise((r) => setTimeout(r, 50));
          const second = await app.$router.push('/site-only');
          await first;
          await new Promise((r) => setTimeout(r, 400));
          return { path: location.pathname, secondFailure: Boolean(second) };
        })()`)
        assert.ok(pausedCount >= 1, 'C3 delayed chunk request must be intercepted by CDP Fetch')
        assert.equal(delayed.path, '/site-only')
        await assertSameDocumentSpa(browser, proxy, baseline2, 'C3-delayed-chunk')
        await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', routeKind: 'site-only' }), 'C3-delayed-final')
      } finally {
        offPaused()
        await browser.send('Fetch.disable')
        await browser.send('Network.setCacheDisabled', { cacheDisabled: false })
      }
    })

    await t.test('C6. 异步 chunk 加载失败中断导航：rejection 瞬间 URL 与 12 类 Head 保持原页面状态，无半更新', async (st) => {
      const siteOnlyChunkFile = findPageChunkFile('site-only')
      assert.ok(siteOnlyChunkFile, 'C6 must locate site-only page chunk in .output')
      const t0 = Date.now()
      const relMs = () => Date.now() - t0
      const sanitizeUrlPath = (rawUrl) => {
        try {
          const u = new URL(String(rawUrl || ''))
          return `${u.pathname}${u.search}`
        } catch {
          return String(rawUrl || '')
        }
      }

      const getNullableNuxtAppExpr = "(window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt ?? null)"

      const createC6ChunkFaultController = ({ targetChunkFile, send }) => {
        let armed = false
        let faultConsumed = false
        let expectedMainFrameId = null
        let matchedCount = 0
        let preArmContinuedCount = 0
        let failedCount = 0
        let failedConfirmedCount = 0
        let continuedCount = 0
        let continuedConfirmedCount = 0
        const handledRequestIds = new Set()
        const inFlightCommands = new Set()
        const commandErrors = []
        const events = []

        const isTargetChunkUrl = (rawUrl) => {
          const pathOnly = sanitizeUrlPath(rawUrl).split('?')[0]
          return pathOnly.endsWith(`/_nuxt/${targetChunkFile}`)
        }

        const isPrefetchRequest = (params) => {
          const headers = params?.request?.headers || {}
          const purpose = String(headers.Purpose || headers.purpose || headers['Sec-Purpose'] || headers['sec-purpose'] || '').toLowerCase()
          return purpose.includes('prefetch')
        }

        // 严格目标筛选：必须具备已知非空主框架 ID、请求 frameId 严格相等、resourceType 严格为 Script、命中目标文件且非预取
        const isEligibleTargetRequest = (params) => {
          if (typeof expectedMainFrameId !== 'string' || expectedMainFrameId.length === 0) return false
          if (typeof params?.frameId !== 'string' || params.frameId !== expectedMainFrameId) return false
          if (params?.resourceType !== 'Script') return false
          if (!isTargetChunkUrl(params?.request?.url)) return false
          if (isPrefetchRequest(params)) return false
          return true
        }

        const onRequestPaused = (params) => {
          const reqId = params?.requestId
          if (!reqId || handledRequestIds.has(reqId)) return
          handledRequestIds.add(reqId)

          const urlPath = sanitizeUrlPath(params?.request?.url)
          const matchesUrl = isTargetChunkUrl(params?.request?.url)
          const eligible = isEligibleTargetRequest(params)
          let command
          let payload
          let phase

          // 关键：在发出任何异步 CDP 命令前同步消费故障标记，杜绝并发/竞态双注入
          if (armed && !faultConsumed && eligible) {
            faultConsumed = true
            matchedCount += 1
            failedCount += 1
            phase = 'inject-fault'
            command = 'Fetch.failRequest'
            payload = { requestId: reqId, errorReason: 'Failed' }
          } else {
            if (matchesUrl) {
              matchedCount += 1
              if (!armed) preArmContinuedCount += 1
            }
            continuedCount += 1
            phase = !armed
              ? 'pre-arm-continue'
              : (faultConsumed ? 'post-fault-continue' : 'non-target-continue')
            command = 'Fetch.continueRequest'
            payload = { requestId: reqId }
          }

          const ev = {
            tMs: relMs(),
            requestId: reqId,
            phase,
            command,
            resourceType: params?.resourceType ?? 'unknown',
            frameId: params?.frameId ?? 'unknown',
            urlPath,
            confirmed: false,
            error: null
          }
          events.push(ev)

          const entry = { command, requestId: reqId, phase, urlPath, promise: null }
          inFlightCommands.add(entry)
          entry.promise = Promise.resolve()
            .then(() => send(command, payload))
            .then(() => {
              ev.confirmed = true
              if (command === 'Fetch.failRequest') failedConfirmedCount += 1
              else continuedConfirmedCount += 1
            })
            .catch((err) => {
              const msg = err?.message || String(err)
              ev.error = msg
              commandErrors.push({ command, requestId: reqId, phase, urlPath, error: msg })
            })
            .finally(() => {
              inFlightCommands.delete(entry)
            })
        }

        const settlePendingCommands = async (timeoutMs = 3000) => {
          const deadline = Date.now() + timeoutMs
          while (inFlightCommands.size > 0) {
            const remaining = deadline - Date.now()
            if (remaining <= 0) break
            const batch = Array.from(inFlightCommands, (entry) => entry.promise)
            let timerId = null
            try {
              await Promise.race([
                Promise.allSettled(batch),
                new Promise((r) => {
                  timerId = setTimeout(r, remaining)
                })
              ])
            } finally {
              if (timerId !== null) clearTimeout(timerId)
            }
          }
          const pending = Array.from(inFlightCommands, ({ command, requestId, phase, urlPath }) => ({
            command,
            requestId,
            phase,
            urlPath
          }))
          return { timedOut: pending.length > 0, pending }
        }

        const getStats = () => ({
          armed,
          faultConsumed,
          expectedMainFrameId,
          matchedCount,
          preArmContinuedCount,
          failedCount,
          failedConfirmedCount,
          continuedCount,
          continuedConfirmedCount,
          pendingCount: inFlightCommands.size,
          pendingCommands: Array.from(inFlightCommands, ({ command, requestId, phase, urlPath }) => ({
            command,
            requestId,
            phase,
            urlPath
          })),
          commandErrors: [...commandErrors],
          events: [...events]
        })

        const assertCommandsSettledAndValid = async (label, timeoutMs = 3000) => {
          const settled = await settlePendingCommands(timeoutMs)
          const s = getStats()
          if (settled.timedOut || s.pendingCount > 0) {
            assert.fail(`${label}: unconfirmed CDP Fetch commands timed out (${JSON.stringify(settled.pending)}); stats=${JSON.stringify(s)}`)
          }
          if (s.commandErrors.length > 0) {
            const first = s.commandErrors[0]
            assert.fail(`${label}: CDP ${first.command} failed (requestId=${first.requestId}, phase=${first.phase}): ${first.error}; stats=${JSON.stringify(s)}`)
          }
          assert.equal(s.continuedConfirmedCount, s.continuedCount, `${label}: expected all continueRequest commands confirmed (${s.continuedConfirmedCount}/${s.continuedCount}); stats=${JSON.stringify(s)}`)
          return s
        }

        const assertSingleInjectionSucceeded = async (label, timeoutMs = 3000) => {
          const s = await assertCommandsSettledAndValid(label, timeoutMs)
          assert.equal(s.failedCount, 1, `${label}: expected exactly 1 target chunk fault injection, got ${s.failedCount}; stats=${JSON.stringify(s)}`)
          assert.equal(s.failedConfirmedCount, 1, `${label}: expected 1 confirmed Fetch.failRequest, got ${s.failedConfirmedCount}; stats=${JSON.stringify(s)}`)
          return s
        }

        const assertNoCommandErrors = async (label, timeoutMs = 3000) => {
          const s = await assertCommandsSettledAndValid(label, timeoutMs)
          assert.equal(s.failedCount, 1, `${label}: expected total 1 fault injection, got ${s.failedCount}; stats=${JSON.stringify(s)}`)
          assert.equal(s.failedConfirmedCount, 1, `${label}: expected 1 confirmed fault injection, got ${s.failedConfirmedCount}; stats=${JSON.stringify(s)}`)
          return s
        }

        return {
          arm: (mainFrameId = null) => {
            expectedMainFrameId = typeof mainFrameId === 'string' && mainFrameId.length > 0 ? mainFrameId : null
            armed = true
          },
          disarm: () => {
            armed = false
          },
          onRequestPaused,
          settlePendingCommands,
          getStats,
          assertSingleInjectionSucceeded,
          assertNoCommandErrors
        }
      }

      const verifyC6AutoReloadResult = (reloadedState, baseline, diagSummary) => {
        assert.ok(reloadedState, `C6 auto-reload state missing; diag=${diagSummary}`)
        assert.equal(reloadedState.pathname, '/site-only', `C6 auto-reload must land on /site-only, got ${JSON.stringify(reloadedState.pathname)}; diag=${diagSummary}`)
        assert.ok(String(reloadedState.title || '').includes('仅 useSite'), `C6 auto-reload title mismatch: ${JSON.stringify(reloadedState.title)}; diag=${diagSummary}`)
        assert.equal(reloadedState.hasSiteOnlyMarker, true, `C6 auto-reload must render real [data-testid="site-only-state"] marker; diag=${diagSummary}`)
        assert.equal(reloadedState.interactiveReady, true, `C6 auto-reload new document must finish hydration (isHydrating=false); diag=${diagSummary}`)
        assert.notEqual(reloadedState.timeOrigin, baseline.timeOrigin, `C6 automatic chunk-reload must perform a full document reload (timeOrigin unchanged=${reloadedState.timeOrigin}); diag=${diagSummary}`)
        const baseLoaderId = baseline?.docState?.loaderId
        assert.ok(typeof baseLoaderId === 'string' && baseLoaderId.length > 0, `C6 baseline main-frame loaderId must be valid; diag=${diagSummary}`)
        assert.ok(
          typeof reloadedState.loaderId === 'string' && reloadedState.loaderId.length > 0 && reloadedState.loaderId !== baseLoaderId,
          `C6 auto-reload must switch main-frame loaderId (before=${JSON.stringify(baseLoaderId)}, after=${JSON.stringify(reloadedState.loaderId ?? null)}); diag=${diagSummary}`
        )
      }

      await browser.send('Network.enable')
      await browser.send('Network.setCacheDisabled', { cacheDisabled: true })
      const controller = createC6ChunkFaultController({ targetChunkFile: siteOnlyChunkFile, send: browser.send })
      const mainDocTimeline = []
      const frameNavTimeline = []

      await browser.send('Fetch.enable', { patterns: [{ urlPattern: `*/_nuxt/${siteOnlyChunkFile}`, requestStage: 'Request' }] })
      const offPaused = browser.onEvent('Fetch.requestPaused', controller.onRequestPaused)
      const offReqSent = browser.onEvent('Network.requestWillBeSent', (params) => {
        if (params?.type === 'Document') {
          mainDocTimeline.push({ tMs: relMs(), ev: 'req', urlPath: sanitizeUrlPath(params.request?.url), frameId: params.frameId ?? 'unknown' })
        }
      })
      const offResRecv = browser.onEvent('Network.responseReceived', (params) => {
        if (params?.type === 'Document') {
          mainDocTimeline.push({ tMs: relMs(), ev: 'res', status: params.response?.status ?? null, urlPath: sanitizeUrlPath(params.response?.url), frameId: params.frameId ?? 'unknown' })
        }
      })
      const offFrameNav = browser.onEvent('Page.frameNavigated', (params) => {
        if (!params?.frame?.parentId) {
          frameNavTimeline.push({ tMs: relMs(), urlPath: sanitizeUrlPath(params.frame?.url), loaderId: params.frame?.loaderId ?? null })
        }
      })

      let primaryError = null
      let baseline = null
      let navResult = null
      try {
        await browser.navigate('http://www.medwish.com/')
        await browser.waitOrThrow(() => browser.evalInPage(`(() => {
          const app = ${getNullableNuxtAppExpr};
          return document.readyState === 'complete' && Boolean(app && app.isHydrating === false && app.$router?.currentRoute?.value?.name === 'index');
        })()`), 'C6 home hydrated and interactive')
        baseline = await captureSpaBaseline(browser, proxy)
        assert.ok(typeof baseline.docState?.loaderId === 'string' && baseline.docState.loaderId.length > 0, 'C6 home baseline loaderId must be valid')
        const before = await assertBrowserHead(browser, buildExpectedHead({ path: '/', routeKind: 'home' }), 'C6-before')

        // 紧邻唯一一次 router.push('/site-only') 开启单次故障注入
        controller.arm(baseline.docState.mainFrameId)
        navResult = await browser.evalInPage(`(async () => {
          const app = ${getNuxtAppExpr};
          const readNuxtReloadMeta = () => {
            try {
              const raw = sessionStorage.getItem('nuxt:reload');
              if (!raw) return null;
              const parsed = JSON.parse(raw);
              return { path: typeof parsed?.path === 'string' ? parsed.path : null, expired: typeof parsed?.expires === 'number' ? parsed.expires < Date.now() : null };
            } catch {
              return { parseError: true };
            }
          };
          try {
            await app.$router.push('/site-only');
            return { rejected: false, nuxtReload: readNuxtReloadMeta() };
          } catch (err) {
            return {
              rejected: true,
              message: String(err?.message ?? err),
              hrefNow: location.href,
              timeOrigin: performance.timeOrigin,
              head: window.__snapshotHead('after-chunk-reject'),
              nuxtReload: readNuxtReloadMeta()
            };
          }
        })()`)

        await controller.assertSingleInjectionSucceeded('C6-reject')
        assert.equal(navResult.rejected, true, `C6 router.push must reject on failed chunk: ${JSON.stringify(navResult)}`)
        assert.equal(navResult.hrefNow, 'http://www.medwish.com/', 'C6 URL must stay on original page at chunk rejection')
        assert.equal(navResult.timeOrigin, baseline.timeOrigin, 'C6 timeOrigin must stay unchanged at chunk rejection')
        assert.deepEqual(normalizeBrowserSnapshot(navResult.head), before, 'C6 failed chunk rejection must not leave half-updated head')

        const readReloadedState = async () => {
          const curDoc = browser.getDocState()
          const pageSnap = await browser.evalInPage(`(() => {
            const app = ${getNullableNuxtAppExpr};
            let nuxtReload = null;
            try {
              const raw = sessionStorage.getItem('nuxt:reload');
              if (raw) {
                const parsed = JSON.parse(raw);
                nuxtReload = { path: typeof parsed?.path === 'string' ? parsed.path : null, expired: typeof parsed?.expires === 'number' ? parsed.expires < Date.now() : null };
              }
            } catch {}
            return {
              pathname: location.pathname,
              title: document.title,
              hasSiteOnlyMarker: Boolean(document.querySelector('[data-testid="site-only-state"]')),
              interactiveReady: Boolean(document.readyState === 'complete' && app && app.isHydrating === false && app.$router?.currentRoute?.value),
              isHydrating: app ? Boolean(app.isHydrating) : null,
              timeOrigin: performance.timeOrigin,
              nuxtReload
            };
          })()`)
          if (!pageSnap) return null
          return {
            ...pageSnap,
            loaderId: curDoc?.loaderId ?? null,
            mainFrameNavigations: curDoc?.mainFrameNavigations ?? null
          }
        }

        const isReloadedStateReady = (s, base) => Boolean(
          s
          && s.pathname === '/site-only'
          && String(s.title || '').includes('仅 useSite')
          && s.hasSiteOnlyMarker
          && s.interactiveReady
          && s.timeOrigin !== base.timeOrigin
          && typeof s.loaderId === 'string'
          && s.loaderId.length > 0
          && s.loaderId !== base.docState.loaderId
        )

        const buildDiagSummary = (finalSnap = null) => JSON.stringify({
          chunkFile: siteOnlyChunkFile,
          homeBaseline: baseline ? { timeOrigin: baseline.timeOrigin, loaderId: baseline.docState?.loaderId ?? null, docReqs: baseline.documentRequests } : null,
          faultStats: controller.getStats(),
          rejection: navResult ? { rejected: navResult.rejected, message: navResult.message ?? null, hrefNow: navResult.hrefNow ?? null, timeOrigin: navResult.timeOrigin ?? null, nuxtReload: navResult.nuxtReload ?? null } : null,
          mainDocTimeline,
          frameNavTimeline,
          finalDocState: browser.getDocState(),
          finalDocRequestsDelta: baseline ? proxy.getDocumentRequests() - baseline.documentRequests : null,
          finalPage: finalSnap
        })

        let reloadedState = null
        try {
          reloadedState = await browser.waitOrThrow(async () => {
            const s = await readReloadedState()
            return isReloadedStateReady(s, baseline) ? s : null
          }, 'C6 Nuxt auto chunk-reload settled')
        } catch (waitErr) {
          const finalSnap = await readReloadedState().catch((e) => ({ evalError: e.message }))
          await controller.settlePendingCommands(2000).catch(() => {})
          throw new Error(`${waitErr.message}; C6-diag=${buildDiagSummary(finalSnap)}`)
        }

        await controller.assertNoCommandErrors('C6-after-auto-reload')
        const diagSummary = buildDiagSummary(reloadedState)
        verifyC6AutoReloadResult(reloadedState, baseline, diagSummary)
        await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', routeKind: 'site-only' }), 'C6-after-auto-reload')

        const stats = controller.getStats()
        st.diagnostic(`C6 summary: chunk=${siteOnlyChunkFile} matched=${stats.matchedCount} failed=${stats.failedCount}/${stats.failedConfirmedCount} continued=${stats.continuedCount}/${stats.continuedConfirmedCount} pending=${stats.pendingCount} mainDocs=${mainDocTimeline.length} frameNavs=${frameNavTimeline.length} loaderSwitched=${baseline.docState.loaderId !== reloadedState.loaderId}`)
      } catch (err) {
        primaryError = err
        throw err
      } finally {
        controller.disarm()
        offPaused()
        offReqSent()
        offResRecv()
        offFrameNav()
        const cleanupErrors = []
        try { await controller.settlePendingCommands(2000) } catch (e) { cleanupErrors.push(`settle: ${e.message}`) }
        try { await browser.send('Fetch.disable') } catch (e) { cleanupErrors.push(`Fetch.disable: ${e.message}`) }
        try { await browser.send('Network.setCacheDisabled', { cacheDisabled: false }) } catch (e) { cleanupErrors.push(`setCacheDisabled: ${e.message}`) }
        if (primaryError) {
          try { await browser.navigate('http://www.medwish.com/') } catch (e) { cleanupErrors.push(`recoverHome: ${e.message}`) }
          if (cleanupErrors.length > 0 && primaryError instanceof Error) {
            primaryError.message = `${primaryError.message} [cleanupErrors: ${cleanupErrors.join('; ')}]`
          }
        } else if (cleanupErrors.length > 0) {
          throw new Error(`C6 cleanup failed: ${cleanupErrors.join('; ')}`)
        }
      }

      // 解除拦截后重新加载首页，Head 恢复正常
      await browser.navigate('http://www.medwish.com/')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/', routeKind: 'home' }), 'C6-recovered-home')
    })

    await t.test('C4. SPA 目标路由不存在（主站与 /mx/ 上下文）→ error.vue → 返回首页恢复', async () => {
      await browser.navigate('http://www.medwish.com/')
      const baseline = await captureSpaBaseline(browser, proxy)
      await spaPush(browser, proxy, baseline, '/non-exist-page-test', 'C4-main-404')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/non-exist-page-test' && Boolean(document.querySelector('[data-testid="error-site-context"]'))`), 'C4 main error.vue')
      const main404 = await assertBrowserHead(browser, buildExpectedHead({ path: '/non-exist-page-test', siteCode: 'main', routeKind: '404', statusCode: 404 }), 'C4-main-404')
      assert.equal(main404.title, '404 - Page Not Found | Medwish')

      await clickSelector(browser, 'a[href="/"]', 'C4-back-home-main')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/' && !document.querySelector('[data-testid="error-site-context"]')`), 'C4 back to main home')
      await assertSameDocumentSpa(browser, proxy, baseline, 'C4-main-recover')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/', siteCode: 'main', routeKind: 'home' }), 'C4-main-recovered')

      // /mx/ 上下文 SPA 404
      await browser.navigate('http://www.medwish.com/mx/')
      const mxBaseline = await captureSpaBaseline(browser, proxy)
      await spaPush(browser, proxy, mxBaseline, '/mx/non-exist-c4', 'C4-mx-404')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/non-exist-c4' && Boolean(document.querySelector('[data-testid="error-site-context"]'))`), 'C4 mx error.vue')
      const mx404 = await assertBrowserHead(browser, buildExpectedHead({ path: '/mx/non-exist-c4', siteCode: 'mx', routeKind: '404', statusCode: 404 }), 'C4-mx-404')
      assert.equal(mx404.title, '404 - Page Not Found | Medwish Mexico')
      await clickSelector(browser, 'a[href="/mx/"]', 'C4-back-home-mx')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/mx/' && !document.querySelector('[data-testid="error-site-context"]')`), 'C4 back to mx home')
      await assertSameDocumentSpa(browser, proxy, mxBaseline, 'C4-mx-recover')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/mx/', siteCode: 'mx', routeKind: 'home' }), 'C4-mx-recovered')
    })

    // =========================================================================
    // C5-a / C5-b-1 / C5-b-2 / C5-c：SPA 500 与 SSR 500 专项
    // =========================================================================
    await t.test('C5-a. SPA 导航访问 /ssr-error-test?boom=1：import.meta.server 守卫下不抛错，进入 200 测试页', async () => {
      await browser.navigate('http://www.medwish.com/')
      const baseline = await captureSpaBaseline(browser, proxy)
      await spaPush(browser, proxy, baseline, '/ssr-error-test?boom=1', 'C5-a')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/ssr-error-test' && document.body.innerText.includes('SSR 可控 500 测试页')`), 'C5-a test page rendered')

      const state = await browser.evalInPage(`(() => {
        const app = ${getNuxtAppExpr};
        return app.runWithContext(() => {
          const err = app.payload.error ?? null;
          return {
            hasError: Boolean(err),
            isErrorPage: Boolean(document.querySelector('[data-testid="error-site-context"]')),
            h1: document.querySelector('h1')?.textContent ?? ''
          };
        });
      })()`)
      assert.equal(state.hasError, false, 'C5-a must not populate useError on client navigation')
      assert.equal(state.isErrorPage, false, 'C5-a must not enter error.vue')
      assert.equal(state.h1, 'SSR 可控 500 测试页')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/ssr-error-test', siteCode: 'main', routeKind: 'ssr-error-test' }), 'C5-a-head')

      await spaPush(browser, proxy, baseline, '/', 'C5-a-recover')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/'`), 'C5-a back home')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/', siteCode: 'main', routeKind: 'home' }), 'C5-a-recovered-head')
    })

    await t.test('C5-b-1. 从 /site-only 经 Nuxt _middleware.global 触发一次性 fatal 500，再点击首页链接恢复', async () => {
      await browser.navigate('http://www.medwish.com/site-only')
      const baseline = await captureSpaBaseline(browser, proxy)
      await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', siteCode: 'main', routeKind: 'site-only' }), 'C5-b-1-start')

      // 检查生产 entry chunk 导出并定位 Nuxt createError
      const triggerResult = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const entryUrl = document.querySelector('script[type="module"][src*="/_nuxt/"]')?.src
          ?? performance.getEntriesByType('resource').find((r) => /\\/_nuxt\\/[^/]+\\.js$/.test(r.name) && r.initiatorType === 'script')?.name;
        const mod = await import(entryUrl);
        const exportedFns = Object.entries(mod).filter(([, v]) => typeof v === 'function');
        // Filter by source signature before probing so side-effectful Vue internals
        // (e.g. queuePostFlushCb) are never invoked with a probe object.
        const createErrorFn = exportedFns.map(([, fn]) => fn).find((fn) => {
          if (!/statusCode|statusText|statusMessage/.test(Function.prototype.toString.call(fn))) return false;
          try {
            const sample = fn({ statusCode: 418, statusMessage: 'probe' });
            return sample && sample.statusCode === 418 && sample.fatal === false && sample.__nuxt_error === true;
          } catch {
            return false;
          }
        });
        if (!createErrorFn) {
          return { ok: false, reason: 'entry chunk does not export Nuxt createError', exportKeys: Object.keys(mod) };
        }

        const TARGET = '/__spa-500-mw__';
        const beforeCount = app._middleware.global.length;
        let fired = false;
        const onceFatalMiddleware = (to) => {
          if (to.path === TARGET && !fired) {
            fired = true;
            throw createErrorFn({ statusCode: 500, statusMessage: 'Controlled SPA Middleware Error', fatal: true });
          }
        };
        app._middleware.global.push(onceFatalMiddleware);
        let navError = null;
        try {
          try {
            await app.$router.push(TARGET);
          } catch (err) {
            // Nuxt 中间件返回 error 实例会让 vue-router 走导航异常分支，这里按预期捕获并继续检查错误页
            navError = String(err?.message ?? err);
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const readState = app.runWithContext(() => {
            const err = app.payload.error ?? null;
            return {
              statusCode: err?.statusCode ?? null,
              fatal: err?.fatal ?? null,
              message: err?.message ?? null
            };
          });
          return {
            ok: true,
            fired,
            navError,
            errorState: readState,
            h1: document.querySelector('#__nuxt h1')?.textContent ?? '',
            hasErrorContext: Boolean(document.querySelector('[data-testid="error-site-context"]')),
            path: location.pathname,
            bodyText: document.body.innerText,
            exportKeys: Object.keys(mod)
          };
        } finally {
          const idx = app._middleware.global.indexOf(onceFatalMiddleware);
          if (idx !== -1) app._middleware.global.splice(idx, 1);
          if (app._middleware.global.length !== beforeCount) {
            throw new Error('C5-b-1 middleware cleanup failed');
          }
        }
      })()`)

      assert.equal(triggerResult.ok, true, `C5-b-1 trigger failed: ${JSON.stringify(triggerResult)}`)
      assert.equal(triggerResult.fired, true, 'C5-b-1 one-shot middleware must execute')
      assert.equal(triggerResult.errorState.statusCode, 500, `useError() statusCode must be 500: ${JSON.stringify(triggerResult)}`)
      assert.equal(triggerResult.errorState.fatal, true, 'useError() fatal must be true')
      assert.equal(triggerResult.hasErrorContext, true, 'NuxtRoot must actually render error.vue')
      assert.equal(triggerResult.h1, '500 - 服务器出现错误')
      assert.equal(triggerResult.path, '/__spa-500-mw__')
      assertNoStackOrServerPathLeak(triggerResult.bodyText, 'C5-b-1 visible error page')

      await browser.waitTwoFrames()
      await assertSameDocumentSpa(browser, proxy, baseline, 'C5-b-1')
      const errHead = await assertBrowserHead(browser, buildExpectedHead({ path: '/__spa-500-mw__', siteCode: 'main', routeKind: '500', statusCode: 500 }), 'C5-b-1-head')
      assert.equal(errHead.title, '500 - Server Error | Medwish')

      // 点击错误页现有“返回站点首页”链接，验证 clearError 与 SEO 恢复
      await clickSelector(browser, 'a[href="/"]', 'C5-b-1-back-home')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/' && !document.querySelector('[data-testid="error-site-context"]')`), 'C5-b-1 return home')
      const cleared = await browser.evalInPage(`(() => { const app = ${getNuxtAppExpr}; return app.runWithContext(() => app.payload.error ?? null); })()`)
      assert.equal(cleared, null, 'C5-b-1 useError() must be cleared after returning home')
      await assertSameDocumentSpa(browser, proxy, baseline, 'C5-b-1-recover')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/', siteCode: 'main', routeKind: 'home' }), 'C5-b-1-recovered-head')
    })

    await t.test('C5-b-2. 通过 Nuxt 全局错误处理链（app:error + payload.error）调用 showError 等价逻辑交叉验证，不跳转虚构路由', async () => {
      await browser.navigate('http://www.medwish.com/site-only')
      const baseline = await captureSpaBaseline(browser, proxy)

      const triggerResult = await browser.evalInPage(`(async () => {
        const app = ${getNuxtAppExpr};
        const entryUrl = document.querySelector('script[type="module"][src*="/_nuxt/"]')?.src;
        const mod = await import(entryUrl);
        const createErrorFn = Object.values(mod).find((fn) => {
          if (typeof fn !== 'function') return false;
          if (!/statusCode|statusText|statusMessage/.test(Function.prototype.toString.call(fn))) return false;
          try {
            const s = fn({ statusCode: 418, statusMessage: 'probe' });
            return s && s.statusCode === 418 && s.fatal === false && s.__nuxt_error === true;
          } catch { return false; }
        });
        if (!createErrorFn) return { ok: false, reason: 'createError export missing' };

        // 与 nuxt/dist/app/composables/error.js 中 showError() 完全一致的 Nuxt 内部调用序列：
        // const nuxtError = createError(error); await nuxtApp.hooks.callHook('app:error', nuxtError); errorRef.value ||= nuxtError
        const beforePath = location.pathname;
        await app.runWithContext(async () => {
          const nuxtError = createErrorFn({ statusCode: 500, statusMessage: 'Controlled SPA showError', fatal: true });
          await app.hooks.callHook('app:error', nuxtError);
          app.payload.error ||= nuxtError;
        });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const state = app.runWithContext(() => ({
          statusCode: app.payload.error?.statusCode ?? null,
          fatal: app.payload.error?.fatal ?? null
        }));
        return {
          ok: true,
          beforePath,
          afterPath: location.pathname,
          state,
          h1: document.querySelector('#__nuxt h1')?.textContent ?? '',
          hasErrorContext: Boolean(document.querySelector('[data-testid="error-site-context"]')),
          bodyText: document.body.innerText
        };
      })()`)

      assert.equal(triggerResult.ok, true, JSON.stringify(triggerResult))
      assert.equal(triggerResult.beforePath, '/site-only')
      assert.equal(triggerResult.afterPath, '/site-only', 'C5-b-2 must not navigate to a fictitious route after showError')
      assert.equal(triggerResult.state.statusCode, 500)
      assert.equal(triggerResult.state.fatal, true)
      assert.equal(triggerResult.hasErrorContext, true)
      assert.equal(triggerResult.h1, '500 - 服务器出现错误')
      assertNoStackOrServerPathLeak(triggerResult.bodyText, 'C5-b-2 visible error page')

      await assertSameDocumentSpa(browser, proxy, baseline, 'C5-b-2')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/site-only', siteCode: 'main', routeKind: '500', statusCode: 500 }), 'C5-b-2-head')

      await clickSelector(browser, 'a[href="/"]', 'C5-b-2-back-home')
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/' && !document.querySelector('[data-testid="error-site-context"]')`), 'C5-b-2 return home')
      const cleared = await browser.evalInPage(`(() => { const app = ${getNuxtAppExpr}; return app.runWithContext(() => app.payload.error ?? null); })()`)
      assert.equal(cleared, null)
      await assertSameDocumentSpa(browser, proxy, baseline, 'C5-b-2-recover')
      await assertBrowserHead(browser, buildExpectedHead({ path: '/', siteCode: 'main', routeKind: 'home' }), 'C5-b-2-recovered-head')
    })

    await t.test('C5-c. SSR 直接请求 500（HTTP 500 + 浏览器直接打开 + Hydration 后 Head 一致）', async () => {
      const raw = await httpRequest(server.port, '/ssr-error-test?boom=1', { host: 'www.medwish.com' })
      assert.equal(raw.status, 500)
      assertNoStackOrServerPathLeak(raw.body, 'C5-c SSR body')
      const ssrSnap = parseHeadFromHtml(raw.body)
      const expected = buildExpectedHead({ host: 'www.medwish.com', path: '/ssr-error-test', siteCode: 'main', routeKind: '500', statusCode: 500 })
      assertHeadContract(ssrSnap, expected, 'C5-c-ssr')

      await browser.navigate('http://www.medwish.com/ssr-error-test?boom=1')
      await browser.waitOrThrow(() => browser.evalInPage(`Boolean(document.querySelector('[data-testid="error-site-context"]'))`), 'C5-c browser error.vue')
      const hydrated = await assertBrowserHead(browser, expected, 'C5-c-hydrated')
      assert.deepEqual(hydrated, ssrSnap, 'C5-c SSR and hydrated 12-key head must match')
      const timeline = await browser.evalInPage(`window.__headTimeline`)
      assertHeadTimeline(timeline, expected, 'C5-c-timeline')
      await assertNoVueWarnings('C5-c-500-hydrated')
      const ssrErrorContext = extractTestIdFromHtml(raw.body, 'error-site-context')
      const hydratedErrorContext = await browser.evalInPage(`document.querySelector('[data-testid="error-site-context"]')?.textContent ?? ''`)
      assert.ok(ssrErrorContext, 'C5-c SSR HTML must contain error-site-context')
      assert.equal(hydratedErrorContext.trim(), ssrErrorContext.trim(), 'C5-c hydrated 500 error-site-context must equal SSR output')
    })

    // =========================================================================
    // D. 浏览器历史记录：Back / Forward / 连续多次前进后退
    // =========================================================================
    await t.test('D. 浏览器历史记录：连续 back / forward / 混合跳转恢复 12 类 Head', async () => {
      await browser.navigate('http://www.medwish.com/')
      const baseline = await captureSpaBaseline(browser, proxy)
      const steps = [
        { path: '/', siteCode: 'main', routeKind: 'home' },
        { path: '/mx/', siteCode: 'mx', routeKind: 'home' },
        { path: '/ssr-test', siteCode: 'main', routeKind: 'ssr-test' },
        { path: '/site-only', siteCode: 'main', routeKind: 'site-only' },
        { path: '/non-exist-page-test', siteCode: 'main', routeKind: '404' }
      ]
      const snapshots = new Map()
      for (const step of steps) {
        if (step.path !== '/') await spaPush(browser, proxy, baseline, step.path, `D-init ${step.path}`)
        await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === ${JSON.stringify(step.path)}`), `D-init url ${step.path}`)
        const expected = buildExpectedHead({ path: step.path, siteCode: step.siteCode, routeKind: step.routeKind })
        snapshots.set(step.path, await assertBrowserHead(browser, expected, `D-init ${step.path}`))
      }

      const goHistory = async (delta, expectedPath, label) => {
        const expectedSnap = snapshots.get(expectedPath)
        const diagExpr = `JSON.stringify({ path: location.pathname, routePath: ${getNuxtAppExpr}.$router.currentRoute.value.path, title: document.title })`
        await browser.evalInPage(`(() => { const app = ${getNuxtAppExpr}; app.$router.go(${delta}); })()`)
        await browser.waitOrThrow(() => browser.evalInPage(`(() => {
          const app = ${getNuxtAppExpr};
          const route = app.$router.currentRoute.value;
          return location.pathname === ${JSON.stringify(expectedPath)}
            && route.path === ${JSON.stringify(expectedPath)}
            && document.title === ${JSON.stringify(expectedSnap.title)};
        })()`), `${label} route & head settled on ${expectedPath} (current: ${await browser.evalInPage(diagExpr)})`)
        await browser.waitTwoFrames()
        await assertSameDocumentSpa(browser, proxy, baseline, label)
        const snap = normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser))
        assert.deepEqual(snap, expectedSnap, `[${label}] restored head must equal initial settled snapshot for ${expectedPath}`)
      }

      await goHistory(-1, '/site-only', 'D-back-1')
      await goHistory(-1, '/ssr-test', 'D-back-2')
      await goHistory(-1, '/mx/', 'D-back-3')
      await goHistory(-1, '/', 'D-back-4')
      await goHistory(1, '/mx/', 'D-forward-1')
      await goHistory(1, '/ssr-test', 'D-forward-2')
      await goHistory(1, '/site-only', 'D-forward-3')
      await goHistory(1, '/non-exist-page-test', 'D-forward-4')
      await goHistory(-2, '/ssr-test', 'D-mixed-back-2')
      await goHistory(1, '/site-only', 'D-mixed-forward-1')
      await goHistory(-1, '/ssr-test', 'D-mixed-back-1')
      await goHistory(2, '/non-exist-page-test', 'D-mixed-forward-2')

      // MX 独立域名历史记录
      await browser.navigate('http://mx.medwish.test/')
      const mxBaseline = await captureSpaBaseline(browser, proxy)
      const mxSnaps = new Map()
      for (const p of ['/', '/ssr-test', '/site-only']) {
        if (p !== '/') await spaPush(browser, proxy, mxBaseline, p, `D-mx ${p}`)
        mxSnaps.set(p, normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)))
      }
      await browser.evalInPage(`(() => { const app = ${getNuxtAppExpr}; app.$router.back(); })()`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/ssr-test'`), 'D-mx back')
      await browser.waitTwoFrames()
      await assertSameDocumentSpa(browser, proxy, mxBaseline, 'D-mx back')
      assert.deepEqual(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), mxSnaps.get('/ssr-test'))
      await browser.evalInPage(`(() => { const app = ${getNuxtAppExpr}; app.$router.back(); })()`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/'`), 'D-mx back 2')
      await browser.waitTwoFrames()
      await assertSameDocumentSpa(browser, proxy, mxBaseline, 'D-mx back 2')
      assert.deepEqual(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), mxSnaps.get('/'))
      await browser.evalInPage(`(() => { const app = ${getNuxtAppExpr}; app.$router.forward(); })()`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === '/ssr-test'`), 'D-mx forward')
      await browser.waitTwoFrames()
      await assertSameDocumentSpa(browser, proxy, mxBaseline, 'D-mx forward')
      assert.deepEqual(normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser)), mxSnaps.get('/ssr-test'))
    })

    // =========================================================================
    // E. SSR 首屏与客户端 Hydration 后 12 类 Head 一致性 + MutationObserver 时间线
    // =========================================================================
    await t.test('E. SSR 首屏与 Hydration 后 12 类 Head 一致：无错误 Canonical、无 Robots 短暂丢失、无 Meta 重复', async () => {
      const entries = [
        { url: 'http://www.medwish.com/', host: 'www.medwish.com', path: '/', siteCode: 'main', routeKind: 'home', status: 200 },
        { url: 'http://www.medwish.com/mx/', host: 'www.medwish.com', path: '/mx/', siteCode: 'mx', routeKind: 'home', status: 200 },
        { url: 'http://www.medwish.com/ssr-test', host: 'www.medwish.com', path: '/ssr-test', siteCode: 'main', routeKind: 'ssr-test', status: 200 },
        { url: 'http://www.medwish.com/site-only', host: 'www.medwish.com', path: '/site-only', siteCode: 'main', routeKind: 'site-only', status: 200 },
        { url: 'http://www.medwish.com/non-exist-page-test', host: 'www.medwish.com', path: '/non-exist-page-test', siteCode: 'main', routeKind: '404', status: 404 },
        { url: 'http://mx.medwish.test/', host: 'mx.medwish.test', path: '/', siteCode: 'mx', routeKind: 'home', status: 200 },
        { url: 'http://mx.medwish.test/ssr-test', host: 'mx.medwish.test', path: '/ssr-test', siteCode: 'mx', routeKind: 'ssr-test', status: 200 },
        { url: 'http://mx.medwish.test/site-only', host: 'mx.medwish.test', path: '/site-only', siteCode: 'mx', routeKind: 'site-only', status: 200 },
        { url: 'http://mx.medwish.test/non-exist-mx', host: 'mx.medwish.test', path: '/non-exist-mx', siteCode: 'mx', routeKind: '404', status: 404 }
      ]
      for (const entry of entries) {
        const ssr = await httpRequest(server.port, entry.path, { host: entry.host })
        assert.equal(ssr.status, entry.status, `E ${entry.url} SSR status`)
        const ssrSnap = parseHeadFromHtml(ssr.body)
        const expected = buildExpectedHead({ host: entry.host, path: entry.path, siteCode: entry.siteCode, routeKind: entry.routeKind, statusCode: entry.status })
        assertHeadContract(ssrSnap, expected, `E-ssr ${entry.path}`)

        await browser.navigate(entry.url)
        const timeline = await browser.evalInPage(`window.__headTimeline`)
        assertHeadTimeline(timeline, expected, `E-timeline ${entry.host}${entry.path}`)
        const hydrated = await assertBrowserHead(browser, expected, `E-hydrated ${entry.path}`)
        assert.deepEqual(hydrated, ssrSnap, `E ${entry.host}${entry.path} hydrated head must deep-equal SSR head`)

        // M3.4.1 起业务页面与 404/500 错误页出现任何 Vue Hydration mismatch 均直接失败；
        // /ssr-test 为 M2 调试页，其 appStore 随机 instanceId 属既有调试状态（不在本次 error.vue 修复范围），仅断言无 Head/SEO 警告。
        if (entry.path === '/ssr-test') {
          const warnings = await browser.evalInPage(`window.__vueWarnings`)
          const headRelated = warnings.filter((w) => /<head|<title|canonical|og:|twitter:|robots|useSiteSeo/i.test(w))
          assert.deepEqual(headRelated, [], `E ${entry.url} must not produce any Head/SEO hydration warnings`)
        } else {
          await assertNoVueWarnings(`E-hydrated ${entry.url}`)
        }
        if (entry.status === 404) {
          const ssrErrorContext = extractTestIdFromHtml(ssr.body, 'error-site-context')
          const hydratedErrorContext = await browser.evalInPage(`document.querySelector('[data-testid="error-site-context"]')?.textContent ?? ''`)
          assert.ok(ssrErrorContext, `E ${entry.url} SSR HTML must contain error-site-context`)
          assert.equal(hydratedErrorContext.trim(), ssrErrorContext.trim(), `E ${entry.url} hydrated error-site-context must equal SSR output`)
          const parsedContext = JSON.parse(ssrErrorContext)
          assert.equal(parsedContext.siteCode, entry.siteCode, `E ${entry.url} error-site-context siteCode`)
        }
      }
      t.diagnostic('E Head/SEO hydration warnings = 0; body hydration warnings = 0 (including 404 error pages)')
    })
  })
})

/**
 * M33-D1 回归测试（M3.3 发现缺陷，M3.3.1 已修复；保持原有正确预期不变）：
 * MX 独立域名（requestBasePath=''）下访问物理路径 /mx/ 时，
 * requestContext.logicalPath 应按 MX 物理路由前缀剥离为 '/'，
 * Title 输出 MX 首页完整长标题，Canonical/og:url 统一为 https://www.medwish.com/mx/（单前缀）。
 * 同时覆盖 MX 独立域名 SPA 往返切换（/ssr-test → /mx/ → / → /site-only → /mx/non-exist）的客户端上下文一致性。
 */
test('M33-D1 回归：MX 独立域名 /mx/ 的 Canonical、Title 与 SPA 往返上下文应符合 MX 首页契约', async (t) => {
  const server = await startProdServer()
  t.after(() => server.stop())
  const expected = buildExpectedHead({ host: 'mx.medwish.test', path: '/mx/', siteCode: 'mx', routeKind: 'home' })

  const ssr = await httpRequest(server.port, '/mx/', { host: 'mx.medwish.test' })
  assert.equal(ssr.status, 200)
  const ssrSnap = parseHeadFromHtml(ssr.body)
  const siteState = extractSiteState(ssr.body)
  assert.equal(siteState.requestBasePath, '')
  assert.equal(siteState.logicalPath, '/')
  assert.ok(!ssrSnap.canonical.includes('/mx/mx'))

  await withHostProxy(server.port, async (proxy) => {
    const browser = await launchBrowserSession(chromePath)
    t.after(() => browser.close())
    await browser.navigate('http://mx.medwish.test/ssr-test')
    const baseline = await captureSpaBaseline(browser, proxy)

    // 补充 SPA 往返链路：/ssr-test → /mx/ → / → /site-only → /mx/non-exist，全程 requestBasePath === ''
    const spaChain = [
      { target: '/mx/', path: '/mx/', routeKind: 'home', status: 200, logicalPath: '/' },
      { target: '/', path: '/', routeKind: 'home', status: 200, logicalPath: '/' },
      { target: '/site-only', path: '/site-only', routeKind: 'site-only', status: 200, logicalPath: '/site-only' },
      { target: '/mx/', path: '/mx/', routeKind: 'home', status: 200, logicalPath: '/' },
      { target: '/mx/non-exist', path: '/mx/non-exist', routeKind: '404', status: 404, logicalPath: '/non-exist' }
    ]
    for (const step of spaChain) {
      await spaPush(browser, proxy, baseline, step.target, `M33-D1-spa ${step.target}`)
      await browser.waitOrThrow(() => browser.evalInPage(`location.pathname === ${JSON.stringify(step.path)}`), `M33-D1 SPA url ${step.path}`)
      const rawSnap = await getSettledHeadSnapshot(browser)
      const snap = normalizeBrowserSnapshot(rawSnap)
      await assertBrowserHead(browser, buildExpectedHead({
        host: 'mx.medwish.test',
        path: step.path,
        siteCode: 'mx',
        routeKind: step.routeKind,
        statusCode: step.status
      }), `M33-D1-spa-mx-standalone-${step.path}`)
      assert.ok(!snap.canonical?.includes('/mx/mx'), `SPA ${step.path} canonical must not contain /mx/mx`)
      assert.ok(!snap.og.url?.includes('/mx/mx'), `SPA ${step.path} og:url must not contain /mx/mx`)
      const liveStep = await browser.evalInPage(`(() => {
        const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
        const ctx = app?.payload?.state?.['$srequest-site-context'] ?? null;
        const legacySite = app?.payload?.state?.['$ssite'] ?? null;
        const siteOnlyEl = document.querySelector('[data-testid="site-only-state"]');
        return {
          ctx: ctx ? JSON.parse(JSON.stringify(ctx)) : null,
          legacySite: legacySite ? JSON.parse(JSON.stringify(legacySite)) : null,
          siteOnlyState: siteOnlyEl ? JSON.parse(siteOnlyEl.textContent) : null
        };
      })()`)
      assert.ok(liveStep.ctx, `SPA ${step.path} must have live $srequest-site-context`)
      assert.ok(liveStep.legacySite, `SPA ${step.path} must have live $ssite`)
      assert.equal(liveStep.ctx.siteCode, 'mx', `SPA ${step.path} live ctx.siteCode`)
      assert.equal(liveStep.ctx.matchedBy, 'mx-host', `SPA ${step.path} live ctx.matchedBy`)
      assert.equal(liveStep.ctx.requestBasePath, '', `SPA ${step.path} live ctx.requestBasePath must stay ''`)
      assert.equal(liveStep.ctx.logicalPath, step.logicalPath, `SPA ${step.path} live ctx.logicalPath`)
      assert.equal(liveStep.legacySite.siteCode, 'mx', `SPA ${step.path} live $ssite.siteCode`)
      assert.equal(liveStep.legacySite.basePath, '', `SPA ${step.path} live $ssite.basePath`)
      if (step.routeKind === 'site-only') {
        assert.ok(liveStep.siteOnlyState, `SPA ${step.path} must render site-only-state DOM`)
        assert.equal(liveStep.siteOnlyState.siteCode, 'mx')
        assert.equal(liveStep.siteOnlyState.requestBasePath, '')
      }
    }
    // 从 Nuxt payload.state 读取当前客户端上下文（SPA 导航时 useState 同步更新该对象）
    const clientCtx = await browser.evalInPage(`(() => {
      const app = window.useNuxtApp?.() ?? document.querySelector('#__nuxt')?.__vue_app__?.$nuxt;
      const ctx = app?.payload?.state?.['$srequest-site-context'];
      return ctx ? JSON.parse(JSON.stringify(ctx)) : null;
    })()`)
    assert.ok(clientCtx, 'M33-D1 must read live client request-site-context from Nuxt payload.state')
    assert.equal(clientCtx.siteCode, 'mx')
    assert.equal(clientCtx.requestBasePath, '')
    assert.equal(clientCtx.logicalPath, '/non-exist')
  })
})
