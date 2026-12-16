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

      await withHostProxy(server.port, async () => {
        const browser = await launchBrowserSession(chromePath)
        sub.after(async () => browser.close())
        const { send, evalInPage, waitOrThrow, consoleErrors } = browser

        await send('Page.navigate', { url: 'http://www.medwish.com/site-only' })
        const readOnlyState = () => evalInPage(`JSON.parse(document.querySelector('[data-testid="site-only-state"]')?.textContent || '{}')`)
        await waitOrThrow(async () => (await readOnlyState()).matchedBy === 'main-host', 'SSR /site-only main-host')
        await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'vue app mounted')

        const initial = await readOnlyState()
        assert.equal(initial.siteCode, 'main')
        assert.equal(initial.requestBasePath, '')
        assert.deepEqual(initial.mxAllowedHosts, ['mx.medwish.test'])
        assert.equal(initial.legacySite.siteCode, 'main')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-home"]').getAttribute('href')`), '/')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').getAttribute('href')`), '/ssr-test')

        // 注册全局守卫取消所有进入 /mx/ 的导航，验证 afterEach 收到 failure 时不更新上下文
        await evalInPage(`window.__spaMarker = 'alive'`)
        await evalInPage(`(() => {
          const router = document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router;
          window.__removeCancelGuard = router.beforeEach((to) => to.path === '/mx/' ? false : undefined);
        })()`)
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/mx/').then((f) => { window.__cancelFailureType = f?.type ?? null })`)
        await waitOrThrow(() => evalInPage(`window.__cancelFailureType !== undefined && window.__cancelFailureType !== null`), 'navigation cancelled')
        await new Promise((r) => setTimeout(r, 150))
        const afterCancel = await readOnlyState()
        assert.equal(await evalInPage('location.pathname'), '/site-only', 'URL must stay /site-only after cancelled navigation')
        assert.equal(afterCancel.siteCode, 'main')
        assert.equal(afterCancel.requestBasePath, '')
        assert.equal(afterCancel.legacySite.siteCode, 'main')

        // 移除取消守卫，验证正常 SPA 进入 /mx/（命中首页 SiteInfoCard）并返回 /site-only
        await evalInPage(`window.__removeCancelGuard()`)
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/mx/')`)
        const readHomeState = () => evalInPage(`JSON.parse(document.querySelector('[data-testid="site-state"]')?.textContent || '{}')`)
        const inMx = await waitOrThrow(async () => {
          const s = await readHomeState()
          return s.siteCode === 'mx' && s.requestBasePath === '/mx' && s.homeLink === '/mx/' ? s : null
        }, 'SPA enter /mx/')
        assert.equal(inMx.language, 'es')
        assert.equal(inMx.currency, 'MXN')
        assert.equal(await evalInPage('window.__spaMarker'), 'alive')

        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/site-only')`)
        const backSiteOnly = await waitOrThrow(async () => {
          const s = await readOnlyState()
          return s.siteCode === 'main' && s.requestBasePath === '' ? s : null
        }, 'SPA back to /site-only')
        assert.equal(backSiteOnly.legacySite.siteCode, 'main')
        assert.equal(backSiteOnly.legacySite.basePath, '')
        assert.equal(await evalInPage('window.__spaMarker'), 'alive')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-home"]').getAttribute('href')`), '/')

        // 再从 /site-only 进入 /mx/ 后 push('/')，验证双向切换回到主站首页
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/mx/')`)
        await waitOrThrow(async () => (await readHomeState()).siteCode === 'mx', 'second SPA enter /mx/')
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/')`)
        await waitOrThrow(async () => {
          const s = await readHomeState()
          return s.siteCode === 'main' && s.requestBasePath === '' && s.homeLink === '/' ? s : null
        }, 'second SPA back to /')
        assert.equal(await evalInPage('window.__spaMarker'), 'alive')

        // 从 MX 独立域名进入同一页面：不调用 useSitePath() 也保持 MX 与空 requestBasePath
        await send('Page.navigate', { url: 'http://mx.medwish.test/site-only' })
        await waitOrThrow(async () => {
          const s = await readOnlyState()
          return s.matchedBy === 'mx-host' && s.requestBasePath === ''
        }, 'SSR /site-only on MX host')
        await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'vue app mounted on MX host /site-only')
        await evalInPage(`window.__mxMarker = 'alive'`)
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/ssr-test')`)
        await waitOrThrow(() => evalInPage(`location.pathname === '/ssr-test'`), 'MX host SPA to /ssr-test')
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/site-only')`)
        const mxBack = await waitOrThrow(async () => {
          const s = await readOnlyState()
          return s.siteCode === 'mx' && s.matchedBy === 'mx-host' && s.requestBasePath === '' ? s : null
        }, 'MX host SPA back to /site-only')
        assert.equal(mxBack.legacySite.siteCode, 'mx')
        assert.equal(await evalInPage('window.__mxMarker'), 'alive')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-home"]').getAttribute('href')`), '/')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-only-ssr"]').getAttribute('href')`), '/ssr-test')
        assert.deepEqual(await evalInPage('window.__vueWarnings || []'), [])
        assert.deepEqual(consoleErrors.filter((line) => /hydration|mismatch|vue-router|warn/i.test(line)), [])
      })
    })

    await st.test('staging：启动环境为 staging 时客户端 SSR 首屏与 SPA 切换均读取 staging', async (sub) => {
      const server = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'staging', NUXT_MX_HOSTS: 'mx.medwish.test' })
      sub.after(async () => server.stop())

      await withHostProxy(server.port, async () => {
        const browser = await launchBrowserSession(chromePath)
        sub.after(async () => browser.close())
        const { send, evalInPage, waitOrThrow, consoleErrors } = browser

        await send('Page.navigate', { url: 'http://staging.medwish.com/' })
        const readState = () => evalInPage(`JSON.parse(document.querySelector('[data-testid="site-state"]')?.textContent || '{}')`)
        await waitOrThrow(() => evalInPage(`document.querySelector('[data-testid="site-env"]')?.textContent === 'staging'`), 'SSR siteEnv=staging')
        await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__)`), 'vue app mounted')
        // 页面通过 useSite().siteEnv（useState('site-env')）读取运行时环境，与 SSR 序列化值一致
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-env"]')?.textContent`), 'staging')

        await evalInPage(`window.__spaMarker = 'alive'`)
        await evalInPage(`document.querySelector('[data-testid="goto-mx-btn"]').click()`)
        await waitOrThrow(async () => (await readState()).siteCode === 'mx', 'SPA to /mx/')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-env"]')?.textContent`), 'staging')
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/')`)
        await waitOrThrow(async () => {
          const s = await readState()
          return s.siteCode === 'main' && s.requestBasePath === ''
        }, 'SPA back to /')
        assert.equal(await evalInPage(`document.querySelector('[data-testid="site-env"]')?.textContent`), 'staging')
        await evalInPage(`document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/site-only')`)
        await waitOrThrow(() => evalInPage(`document.querySelector('[data-testid="site-only-env"]')?.textContent === 'staging'`), 'SPA /site-only siteEnv=staging')
        const stagingOnlyState = await evalInPage(`JSON.parse(document.querySelector('[data-testid="site-only-state"]').textContent)`)
        assert.equal(stagingOnlyState.siteEnv, 'staging')
        assert.equal(await evalInPage('window.__spaMarker'), 'alive')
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
})
