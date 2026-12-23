import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { extractSiteState, extractTestId, httpRequest, startNitroServer } from './helpers/http.mjs'

const MAIN_HOST = { host: 'www.medwish.com' }
const MX_HOST = { host: 'mx.medwish.test' }

const waitFor = async (fn, timeoutMs = 5000) => {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    last = await fn()
    if (last) return last
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return last
}

const assertNoMainSsrChunk = (html) => {
  // /ssr-test 是独立测试页；主站首页（/、/index、/mx、/mx/index）必须命中同一页面组件，
  // 且绝不能出现“Medwish 墨西哥站”等独立硬编码页面文案（已删除 pages/mx/index.vue）
  assert.match(html, /Medwish 主站（Nuxt SSR 基础框架）/)
  assert.doesNotMatch(html, /Medwish 墨西哥站（Nuxt SSR 基础框架）/)
}

test('真实生产构建产物 Nitro 生命周期：启动后注入 NUXT_MX_HOSTS 生效，无需重新 build', { timeout: 60000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before `pnpm test:site`.')

  const server = await startNitroServer({
    NUXT_SITE_ENV: 'prod',
    // 构建完成后，仅在启动 Nitro 时注入本地测试 MX Host（.test 不进入生产静态白名单）
    NUXT_MX_HOSTS: 'mx.medwish.test'
  })
  t.after(async () => server.stop())

  await t.test('NUXT_MX_HOSTS 仅在启动时注入：未注入的进程不识别 mx.medwish.test', async (st) => {
    const plainServer = await startNitroServer({ NUXT_SITE_ENV: 'prod' })
    st.after(async () => plainServer.stop())
    const res = await httpRequest(plainServer.port, '/', MX_HOST)
    assert.equal(res.status, 200)
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
    const ctx = extractSiteState(res.body)
    assert.equal(ctx.siteCode, 'main')
    assert.equal(ctx.matchedBy, 'fallback')
    assert.equal(ctx.isTrustedHost, false)
  })

  await t.test('主站 Host + "/" 返回主站首页（200，无 noindex）', async () => {
    const res = await httpRequest(server.port, '/', MAIN_HOST)
    assert.equal(res.status, 200)
    assert.equal(res.headers['x-robots-tag'], undefined)
    assertNoMainSsrChunk(res.body)
    const site = extractSiteState(res.body)
    assert.equal(site.siteCode, 'main')
    assert.equal(site.siteId, 0)
    assert.equal(site.basePath, '')
  })

  await t.test('主站 Host + "/mx/" 命中同一首页源码（MX 上下文）', async () => {
    const res = await httpRequest(server.port, '/mx/', MAIN_HOST)
    assert.equal(res.status, 200)
    assertNoMainSsrChunk(res.body)
    const site = extractSiteState(res.body)
    assert.equal(site.siteCode, 'mx')
    assert.equal(site.siteId, 1)
    assert.equal(site.basePath, '/mx')
    assert.equal(site.language, 'es')
    assert.equal(site.currency, 'MXN')
    assert.match(res.body, /href="\/mx\/"/)
  })

  await t.test('MX 独立域名 Host + "/" 直接命中 MX 首页（200，不跳转，requestBasePath=""）', async () => {
    const res = await httpRequest(server.port, '/', MX_HOST)
    assert.equal(res.status, 200)
    assert.equal(res.headers.location, undefined)
    assert.equal(res.headers['x-robots-tag'], undefined)
    assertNoMainSsrChunk(res.body)
    const site = extractSiteState(res.body)
    assert.equal(site.siteCode, 'mx')
    assert.equal(site.siteId, 1)
    assert.equal(site.basePath, '')
    assert.equal(site.language, 'es')
    assert.match(res.body, /href="\/ssr-test"/)
    assert.doesNotMatch(res.body, /href="\/mx\/ssr-test"/)
  })

  await t.test('主站 "/mx"（带 query）308 重定向到 "/mx/" 且保留 query', async () => {
    const res = await httpRequest(server.port, '/mx?utm_source=test', MAIN_HOST)
    assert.equal(res.status, 308)
    assert.equal(res.headers.location, '/mx/?utm_source=test')
    assert.equal(res.headers['x-robots-tag'], undefined)
  })

  await t.test('主站 "/mx/index" 命中 MX 首页 alias（200）', async () => {
    const res = await httpRequest(server.port, '/mx/index', MAIN_HOST)
    assert.equal(res.status, 200)
    assert.equal(extractSiteState(res.body).siteCode, 'mx')
  })

  await t.test('主站 "/index" 命中主站首页 alias（200）', async () => {
    const res = await httpRequest(server.port, '/index', MAIN_HOST)
    assert.equal(res.status, 200)
    assert.equal(extractSiteState(res.body).siteCode, 'main')
  })

  await t.test('未知 Host 与 staging Host 输出 noindex，伪造 X-Forwarded-Host 不生效', async () => {
    const unknown = await httpRequest(server.port, '/', { host: 'unknown.example.com' })
    assert.equal(unknown.status, 200)
    assert.equal(unknown.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractSiteState(unknown.body).siteCode, 'main')

    const unknownMx = await httpRequest(server.port, '/mx/', { host: 'unknown.example.com' })
    assert.equal(unknownMx.status, 200)
    assert.equal(unknownMx.headers['x-robots-tag'], 'noindex, nofollow')
    assert.equal(extractSiteState(unknownMx.body).siteCode, 'mx')

    const staging = await httpRequest(server.port, '/', { host: 'staging.medwish.com' })
    assert.equal(staging.headers['x-robots-tag'], 'noindex, nofollow')

    const spoofed = await httpRequest(server.port, '/', {
      host: 'www.medwish.com',
      'x-forwarded-host': 'mx.medwish.test'
    })
    assert.equal(spoofed.status, 200)
    assert.equal(extractSiteState(spoofed.body).siteCode, 'main')

    const spoofedRedirect = await httpRequest(server.port, '/mx', {
      host: 'www.medwish.com',
      'x-forwarded-host': 'mx.medwish.test'
    })
    assert.equal(spoofedRedirect.status, 308)
  })

  await t.test('API 与静态/裸根路径不输出 noindex，/mxshop 不误判为 MX', async () => {
    const api = await httpRequest(server.port, '/api/health', { host: 'unknown.example.com' })
    assert.equal(api.status, 200)
    assert.equal(api.headers['x-robots-tag'], undefined)
    assert.equal(JSON.parse(api.body).status, 'ok')

    for (const path of ['/api', '/dev-api', '/_nuxt', '/favicon.ico', '/robots.txt']) {
      const res = await httpRequest(server.port, path, { host: 'unknown.example.com' })
      assert.equal(res.headers['x-robots-tag'], undefined, `${path} must not have X-Robots-Tag`)
      assert.notEqual(res.status, 308)
    }

    const mxshop = await httpRequest(server.port, '/mxshop', MAIN_HOST)
    assert.equal(mxshop.status, 404)
    assert.equal(mxshop.headers['x-robots-tag'], undefined)
    const errorCtx = JSON.parse(extractTestId(mxshop.body, 'error-site-context'))
    assert.equal(errorCtx.siteCode, 'main')
    assert.equal(errorCtx.matchedBy, 'main-host')
    assert.equal(errorCtx.logicalPath, '/mxshop')
  })

  await t.test('404 页面：主站与 MX 独立域名均保留各自站点上下文', async () => {
    const main404 = await httpRequest(server.port, '/non-exist-page-test', MAIN_HOST)
    assert.equal(main404.status, 404)
    const mainCtx = JSON.parse(extractTestId(main404.body, 'error-site-context'))
    assert.equal(mainCtx.siteCode, 'main')
    assert.equal(mainCtx.logicalPath, '/non-exist-page-test')
    assert.equal(mainCtx.canonicalUrl, 'https://www.medwish.com/non-exist-page-test')

    const mx404 = await httpRequest(server.port, '/non-exist-page-test', MX_HOST)
    assert.equal(mx404.status, 404)
    const mxCtx = JSON.parse(extractTestId(mx404.body, 'error-site-context'))
    assert.equal(mxCtx.siteCode, 'mx')
    assert.equal(mxCtx.logicalPath, '/non-exist-page-test')
    assert.equal(mxCtx.canonicalUrl, 'https://www.medwish.com/mx/non-exist-page-test')
  })

  await t.test('SSR 测试页 /ssr-test（未克隆）在 MX 独立域名下仍按请求识别 MX', async () => {
    const res = await httpRequest(server.port, '/ssr-test', MX_HOST)
    assert.equal(res.status, 200)
    const ctx = JSON.parse(extractTestId(res.body, 'site-context'))
    assert.equal(ctx.siteCode, 'mx')
    assert.equal(ctx.matchedBy, 'mx-host')
  })

  await t.test('40 路主站 / MX 子路径 / MX 独立域名 / 未知 Host 混合并发请求零串站', async () => {
    const cases = Array.from({ length: 40 }, (_, i) => {
      if (i % 4 === 0) return { path: `/?i=${i}`, headers: MAIN_HOST, siteCode: 'main', basePath: '' }
      if (i % 4 === 1) return { path: `/mx/?i=${i}`, headers: MAIN_HOST, siteCode: 'mx', basePath: '/mx' }
      if (i % 4 === 2) return { path: `/?i=${i}`, headers: MX_HOST, siteCode: 'mx', basePath: '' }
      return { path: `/?i=${i}`, headers: { host: 'unknown.example.com' }, siteCode: 'main', basePath: '' }
    })
    const results = await Promise.all(cases.map(async (item) => {
      const res = await httpRequest(server.port, item.path, item.headers)
      return { item, res, site: extractSiteState(res.body) }
    }))
    for (const { item, res, site } of results) {
      assert.equal(res.status, 200)
      assert.equal(site.siteCode, item.siteCode)
      assert.equal(site.basePath, item.basePath)
      assertNoMainSsrChunk(res.body)
      if (item.headers.host === 'unknown.example.com') {
        assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
      } else {
        assert.equal(res.headers['x-robots-tag'], undefined)
      }
    }
  })

  await t.test('CSR：headless Chrome 在 / 与 /mx/ 间客户端跳转，无整页刷新、无水合告警、链接前缀正确', async (st) => {
    const chromePath = [
      process.env.CHROME_PATH,
      `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`
    ].find((p) => p && existsSync(p))

    if (!chromePath) {
      st.skip('No local Chrome/Edge binary found; CSR browser check skipped')
      return
    }

    const { spawn } = await import('node:child_process')
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const http = (await import('node:http')).default
    const WebSocket = (await import('ws')).default

    // Chromium 禁止通过 CDP 覆盖 Host 头；使用 --host-resolver-rules 将测试域名解析到 127.0.0.1:80，
    // 再由本地 80 端口 HTTP 代理原样转发 Host 头到随机端口的 Nitro，浏览器地址栏保留真实测试域名。
    const proxy = http.createServer((req, res) => {
      const upstream = http.request({
        host: '127.0.0.1',
        port: server.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: req.headers.host || 'www.medwish.com' }
      }, (upRes) => {
        res.writeHead(upRes.statusCode || 502, upRes.headers)
        upRes.pipe(res)
      })
      upstream.on('error', () => {
        res.writeHead(502)
        res.end()
      })
      req.pipe(upstream)
    })
    await new Promise((resolve, reject) => {
      proxy.once('error', reject)
      proxy.listen(80, '127.0.0.1', resolve)
    })

    const cdpPort = 19222 + Math.floor(Math.random() * 500)
    const userDataDir = mkdtempSync(join(tmpdir(), 'medwish-chrome-'))
    const chrome = spawn(chromePath, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      // 仅将测试域名映射到本地。额外映射 translate.google.com 到不可达地址，阻止页面 app:mounted
      // 注入的 Google Translate 脚本在真实网络可达时整页重写 DOM（偶发竞态：html lang 被改写、
      // 触发隐藏整页刷新），污染本测试对 / 与 /mx/ SPA 导航的站点上下文与 Hydration 断言。
      // 本测试验证 SSR 生命周期与站点隔离，不验证 Google Translate 本身。
      '--host-resolver-rules=MAP www.medwish.com 127.0.0.1, MAP mx.medwish.test 127.0.0.1, MAP translate.google.com 127.0.0.1',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ], { stdio: 'ignore' })

    let ws
    const consoleErrors = []
    try {
      const target = await waitFor(async () => {
        try {
          const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`)
          const list = await res.json()
          return list.find((item) => item.type === 'page')
        } catch {
          return null
        }
      })
      assert.ok(target?.webSocketDebuggerUrl, 'Chrome DevTools target must be available')

      ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false })
      await new Promise((resolve, reject) => {
        ws.once('open', resolve)
        ws.once('error', reject)
      })

      let seq = 0
      const pending = new Map()

      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString())
        if (msg.id && pending.has(msg.id)) {
          const { resolve: ok, reject: fail } = pending.get(msg.id)
          pending.delete(msg.id)
          msg.error ? fail(new Error(msg.error.message)) : ok(msg.result)
        } else if (msg.method === 'Runtime.exceptionThrown') {
          consoleErrors.push(msg.params.exceptionDetails?.text || 'exception')
        } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
          const text = msg.params.args?.map((a) => a.value ?? a.description ?? '').join(' ') || ''
          if (/mismatch|hydration|warn|Warn/i.test(text)) {
            consoleErrors.push(text)
            const details = awaitPromiseStack(msg.params.stackTrace)
            if (details) consoleErrors.push(details)
            const extra = msg.params.args?.slice(1).map((a) => a.description || a.value || JSON.stringify(a)).join(' | ')
            if (extra) consoleErrors.push(extra)
          }
        }
      })

      const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++seq
        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })
      const evalInPage = async (expression) => {
        const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.text)
        return res.result.value
      }

      const awaitPromiseStack = (trace) => trace?.callFrames?.map((f) => `${f.functionName}@${f.url}:${f.lineNumber}`).join(' <- ')
      const waitOrThrow = async (fn, label) => {
        const value = await waitFor(fn, 8000)
        if (!value) {
          const state = await evalInPage(`JSON.stringify({ href: location.href, title: document.title, text: document.body?.innerText?.slice(0, 300) })`).catch(() => 'n/a')
          throw new Error(`CSR wait timed out: ${label}; state=${state}; console=${JSON.stringify(consoleErrors)}`)
        }
        return value
      }

      await send('Runtime.enable')
      await send('Page.enable')
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          window.__vueWarnings = [];
          for (const level of ['warn', 'error']) {
            const orig = console[level].bind(console);
            console[level] = (...args) => {
              if (args.some((a) => /hydration|\\[Vue warn\\]/i.test(String(a)))) {
                window.__vueWarnings.push(level + ': ' + args.map((a) => String(a)).join(' '));
              }
              orig(...args);
            };
          }
        })();`
      })

      const readSiteState = () => evalInPage(`JSON.parse(document.querySelector('[data-testid="site-state"]')?.textContent || '{}')`)

      await send('Page.navigate', { url: 'http://www.medwish.com/' })
      await waitOrThrow(() => evalInPage(`document.querySelector('h1')?.textContent?.includes('主站')`), 'main home h1')
      await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'vue app mounted')
      const initialMain = await readSiteState()
      assert.deepEqual(
        { siteId: initialMain.siteId, siteCode: initialMain.siteCode, requestBasePath: initialMain.requestBasePath, homeLink: initialMain.homeLink },
        { siteId: 0, siteCode: 'main', requestBasePath: '', homeLink: '/' }
      )
      assert.equal(await evalInPage(`document.querySelector('.nav-links a[href="/ssr-test"]')?.getAttribute('href')`), '/ssr-test')

      // 1. 通过真实 router.push('/mx/') 按钮无刷新进入 MX 子路径
      await evalInPage(`window.__spaMarker = 'alive'`)
      await evalInPage(`document.querySelector('[data-testid="goto-mx-btn"]').click()`)
      const afterPushMx = await waitOrThrow(async () => {
        const state = await readSiteState()
        return state.siteCode === 'mx' && state.routeName === 'mx-index' ? state : null
      }, 'router.push /mx/ updates site context')
      assert.equal(await evalInPage('window.__spaMarker'), 'alive', 'router.push /mx/ must not reload document')
      assert.deepEqual(
        {
          siteId: afterPushMx.siteId,
          siteCode: afterPushMx.siteCode,
          requestBasePath: afterPushMx.requestBasePath,
          language: afterPushMx.language,
          currency: afterPushMx.currency,
          homeLink: afterPushMx.homeLink
        },
        { siteId: 1, siteCode: 'mx', requestBasePath: '/mx', language: 'es', currency: 'MXN', homeLink: '/mx/' }
      )
      assert.equal(await evalInPage(`document.querySelector('.nav-links a[href="/mx/"]')?.getAttribute('href')`), '/mx/')

      // 2. 在 /mx/ 下通过编程方式 router.push('/') 返回主站，验证上下文恢复
      await evalInPage(`window.$nuxt?.$router?.push('/') ?? document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/')`)
      const afterBackMain = await waitOrThrow(async () => {
        const state = await readSiteState()
        return state.siteCode === 'main' && state.routeName === 'index' ? state : null
      }, 'SPA back to / restores main context')
      assert.equal(await evalInPage('window.__spaMarker'), 'alive', 'SPA back to / must not reload document')
      assert.deepEqual(
        { siteId: afterBackMain.siteId, siteCode: afterBackMain.siteCode, requestBasePath: afterBackMain.requestBasePath, homeLink: afterBackMain.homeLink },
        { siteId: 0, siteCode: 'main', requestBasePath: '', homeLink: '/' }
      )
      assert.equal(await evalInPage(`document.querySelector('.nav-links a[href="/"]')?.getAttribute('href')`), '/')

      // 3. 主站 / -> NuxtLink 进入 /ssr-test -> 返回 /，全程 SPA 无水合告警
      await evalInPage(`document.querySelector('.nav-links a[href="/ssr-test"]').click()`)
      await waitOrThrow(() => evalInPage(`location.pathname === '/ssr-test' && document.querySelector('h1')?.textContent === 'SSR 测试页'`), 'ssr-test h1')
      assert.equal(await evalInPage('window.__spaMarker'), 'alive', 'Client-side navigation must preserve window state (no full reload)')
      await evalInPage(`document.querySelector('.nav-links a[href="/"]').click()`)
      await waitOrThrow(() => evalInPage(`location.pathname === '/' && document.querySelector('h1')?.textContent?.includes('主站')`), 'back to main home')
      assert.equal(await evalInPage('window.__spaMarker'), 'alive', 'Back to main home must stay SPA navigation')

      // 4. 再次通过 router.push 进入 /mx/，等待路由与 DOM 完全更新后返回 /
      await evalInPage(`document.querySelector('[data-testid="goto-mx-btn"]').click()`)
      await waitOrThrow(() => readSiteState().then((s) => s.siteCode === 'mx' && s.routeName === 'mx-index' && s.homeLink === '/mx/'), 'second enter /mx/')
      await evalInPage(`window.$nuxt?.$router?.push('/') ?? document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/')`)
      await waitOrThrow(() => readSiteState().then((s) => s.siteCode === 'main' && s.requestBasePath === '' && s.routeName === 'index' && s.homeLink === '/'), 'second back to /')
      assert.equal(await evalInPage('window.__spaMarker'), 'alive')

      // 5. 整页刷新验证 /mx/ SSR 首屏上下文与客户端一致，随后 SPA 返回主站 /
      await send('Page.navigate', { url: 'http://www.medwish.com/mx/' })
      await waitOrThrow(() => readSiteState().then((s) => s.siteCode === 'mx' && s.routeName === 'mx-index'), 'SSR /mx/ home')
      await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'vue app mounted on /mx/')
      const ssrMx = await readSiteState()
      assert.deepEqual(
        { siteId: ssrMx.siteId, siteCode: ssrMx.siteCode, requestBasePath: ssrMx.requestBasePath, homeLink: ssrMx.homeLink },
        { siteId: 1, siteCode: 'mx', requestBasePath: '/mx', homeLink: '/mx/' }
      )
      await evalInPage(`window.$nuxt?.$router?.push('/') ?? document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/')`)
      await waitOrThrow(() => readSiteState().then((s) => s.siteCode === 'main' && s.requestBasePath === ''), 'SPA /mx/ -> /')

      // 6. MX 独立域名 mx.medwish.test/ 正常入口进入，保持 MX 且站内链接不带 /mx，SPA 跳转后仍保持 MX
      await send('Page.navigate', { url: 'http://mx.medwish.test/' })
      await waitOrThrow(() => readSiteState().then((s) => s.siteCode === 'mx' && s.requestBasePath === '' && s.homeLink === '/'), 'MX host home')
      await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'vue app mounted on MX host')
      const mxHostState = await readSiteState()
      assert.deepEqual(
        { siteId: mxHostState.siteId, siteCode: mxHostState.siteCode, requestBasePath: mxHostState.requestBasePath, homeLink: mxHostState.homeLink },
        { siteId: 1, siteCode: 'mx', requestBasePath: '', homeLink: '/' }
      )
      await evalInPage(`window.__mxMarker = 'alive'`)
      await evalInPage(`document.querySelector('.nav-links a[href="/ssr-test"]').click()`)
      await waitOrThrow(() => evalInPage(`location.pathname === '/ssr-test'`), 'MX host SPA to /ssr-test')
      assert.equal(await evalInPage('window.__mxMarker'), 'alive')
      await evalInPage(`window.$nuxt?.$router?.push('/') ?? document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/')`)
      await waitOrThrow(() => evalInPage(`location.pathname === '/'`), 'MX host SPA back to /')
      const mxHostAfterNav = await readSiteState()
      assert.deepEqual(
        { siteId: mxHostAfterNav.siteId, siteCode: mxHostAfterNav.siteCode, requestBasePath: mxHostAfterNav.requestBasePath, homeLink: mxHostAfterNav.homeLink },
        { siteId: 1, siteCode: 'mx', requestBasePath: '', homeLink: '/' },
        'MX independent host must stay MX after SPA navigation'
      )
      assert.equal(await evalInPage('window.__mxMarker'), 'alive')
      assert.deepEqual(await evalInPage('window.__vueWarnings || []'), [], 'No Vue hydration warnings across all SPA transitions')
      assert.deepEqual(consoleErrors.filter((line) => /hydration|mismatch|vue-router|warn/i.test(line)), [])
    } finally {
      try { ws?.close() } catch {}
      if (chrome.exitCode === null) {
        chrome.kill('SIGKILL')
        await Promise.race([
          once(chrome, 'exit'),
          new Promise((resolve) => setTimeout(resolve, 2000))
        ])
      }
      proxy.closeAllConnections?.()
      await new Promise((resolve) => proxy.close(resolve))
      rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    }
  })
})
