import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { httpRequest, startNitroServer } from './helpers/http.mjs'

const PC_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
const H5_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const MAIN_TITLE = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
const MX_TITLE = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'

/**
 * 本地隔离 Mock 后端（仅用于测试夹具，绝不访问真实业务后端）
 */
const startHomeMockApi = async () => {
  let mode = 'normal'
  const requests = []

  const server = http.createServer((req, res) => {
    const startTs = Date.now()
    const u = new URL(req.url || '/', 'http://127.0.0.1')
    const pathname = u.pathname
    const query = Object.fromEntries(u.searchParams.entries())
    requests.push({ ts: startTs, method: req.method, pathname, query })

    const sendJson = (status, body) => {
      if (res.writableEnded) return
      const payload = JSON.stringify(body)
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(payload)
    }

    if (pathname === '/shop/pm/productType/ProductTypeTree') {
      return sendJson(200, {
        code: 200,
        msg: 'ok',
        data: [
          {
            id: 101,
            label: 'Hospital Furniture',
            langCode: 'hospital-furniture',
            children: [
              { id: 1011, label: 'Hospital Beds', langCode: 'hospital-beds', children: [] },
              { id: 1012, label: 'Operating Tables', langCode: 'operating-tables', children: [] },
            ],
          },
          {
            id: 102,
            label: 'Diagnostic Imaging',
            langCode: 'diagnostic-imaging',
            children: [
              { id: 1021, label: 'Ultrasound Machines', langCode: 'ultrasound-machines', children: [] },
            ],
          },
        ],
      })
    }

    if (pathname === '/shop/pm/articleCategory/listTree') {
      return sendJson(200, {
        code: 200,
        msg: 'ok',
        data: [
          { id: 1, label: 'Hospital Projects', langCode: 'hospital-projects' },
          { id: 2, label: 'Medical News', langCode: 'medical-news' },
        ],
      })
    }

    if (pathname === '/shop/pm/banner/list') {
      const type = String(query.type || '')
      const device = String(query.device || 'pc')
      const exNation = String(query.exNation || '0')
      const siteTag = exNation === '1' ? 'mx' : 'main'

      if (mode === 'slow') {
        const timer = setTimeout(() => {
          sendJson(200, { code: 200, msg: 'ok', data: [] })
        }, 4200)
        req.on('close', () => clearTimeout(timer))
        return
      }
      if (mode === 'fail-all') return sendJson(500, { code: 500, msg: 'mock all fail' })
      if (mode === 'fail-banner' && type === '1') return sendJson(500, { code: 500, msg: 'mock banner fail' })
      if (mode === 'fail-ad' && type === '2') return sendJson(500, { code: 500, msg: 'mock ad fail' })
      if (mode === 'empty') return sendJson(200, { code: 200, msg: 'ok', data: [] })

      if (type === '1') {
        return sendJson(200, {
          code: 200,
          msg: 'ok',
          data: [
            {
              id: `${siteTag}-${device}-b1`,
              imgUrl: `https://cdn.medwish.test/mock/${siteTag}-${device}-hero-1.webp`,
              url: '/about-medwish',
              title: `${siteTag.toUpperCase()} ${device.toUpperCase()} Hero Slide 1`,
            },
            {
              id: `${siteTag}-${device}-b2`,
              imgUrl: `https://cdn.medwish.test/mock/${siteTag}-${device}-hero-2.webp`,
              url: 'https://www.medwish.com/solution',
              title: `${siteTag.toUpperCase()} ${device.toUpperCase()} Hero Slide 2`,
            },
          ],
        })
      }

      if (type === '2') {
        return sendJson(200, {
          code: 200,
          msg: 'ok',
          data: [
            {
              id: `${siteTag}-${device}-ad1`,
              imgUrl: `https://cdn.medwish.test/mock/${siteTag}-${device}-ad-1.webp`,
              url: '/contact-us',
              title: `${siteTag.toUpperCase()} ${device.toUpperCase()} Top Ad 1`,
            },
            {
              id: `${siteTag}-${device}-ad2`,
              imgUrl: `https://cdn.medwish.test/mock/${siteTag}-${device}-ad-2.webp`,
              url: '/about-medwish',
              title: 'Should not override first ad item',
            },
          ],
        })
      }
    }

    return sendJson(404, { code: 404, msg: 'not mocked' })
  })

  await new Promise((res, rej) => {
    server.once('error', rej)
    server.listen(0, '127.0.0.1', res)
  })
  const port = server.address().port
  return {
    port,
    setMode: (nextMode) => { mode = nextMode },
    clearRequests: () => { requests.length = 0 },
    getRequests: () => [...requests],
    stop: async () => {
      server.closeAllConnections?.()
      await new Promise((r) => server.close(r))
    },
  }
}

test('B2-01 首页首屏与接口接入：3 入口 × PC/H5、并行请求、降级与恢复、慢响应预算', { timeout: 90000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before running tests.')

  const mockApi = await startHomeMockApi()
  t.after(async () => mockApi.stop())

  const server = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: `http://127.0.0.1:${mockApi.port}`,
  })
  t.after(async () => server.stop())

  await t.test('3 入口 × PC/H5 六格：原始 SSR HTML 含首图、广告、分类复用、切站与正确 SEO，无旧占位卡', async (st) => {
    mockApi.setMode('normal')
    const cells = [
      { label: 'Main PC', host: 'www.medwish.com', path: '/', ua: PC_UA, device: 'pc', siteCode: 'main', exNation: '0', title: MAIN_TITLE, canonical: 'https://www.medwish.com/', switchHref: '/mx/index' },
      { label: 'Main H5', host: 'www.medwish.com', path: '/', ua: H5_UA, device: 'mobile', siteCode: 'main', exNation: '0', title: MAIN_TITLE, canonical: 'https://www.medwish.com/', switchHref: '/mx/index' },
      { label: 'MX-path PC', host: 'www.medwish.com', path: '/mx/', ua: PC_UA, device: 'pc', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: '/' },
      { label: 'MX-path H5', host: 'www.medwish.com', path: '/mx/', ua: H5_UA, device: 'mobile', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: '/' },
      { label: 'MX-host PC', host: 'mx.medwish.test', path: '/', ua: PC_UA, device: 'pc', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: 'https://www.medwish.com/index?cityflag=main' },
      { label: 'MX-host H5', host: 'mx.medwish.test', path: '/', ua: H5_UA, device: 'mobile', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: 'https://www.medwish.com/index?cityflag=main' },
    ]

    const timings = []
    for (const c of cells) {
      mockApi.clearRequests()
      const start = Date.now()
      const res = await httpRequest(server.port, c.path, { host: c.host, 'user-agent': c.ua })
      const elapsedMs = Date.now() - start
      timings.push(`${c.label}:${elapsedMs}ms`)

      assert.equal(res.status, 200, `${c.label} status`)
      const html = res.body

      // 旧占位卡彻底消失
      assert.doesNotMatch(html, /data-testid="site-state"/, `${c.label} must not contain old SiteInfoCard`)
      assert.doesNotMatch(html, /Medwish 主站（Nuxt SSR 基础框架）/, `${c.label} must not contain old placeholder title`)

      // 首屏容器与状态
      assert.match(html, /data-testid="home-above-fold"/, `${c.label} home-above-fold`)
      assert.ok(html.includes(`data-site-code="${c.siteCode}"`), `${c.label} siteCode attr`)
      assert.ok(html.includes(`data-device="${c.device}"`), `${c.label} device attr`)
      assert.ok(html.includes('data-banners-status="ok"'), `${c.label} banners ok`)
      assert.ok(html.includes('data-ad-status="ok"'), `${c.label} ad ok`)

      // 首图与广告首项直接在原始 SSR HTML 中可见（且不取广告第二项）
      const expectedHeroImg = `https://cdn.medwish.test/mock/${c.siteCode}-${c.device}-hero-1.webp`
      const expectedAdImg = `https://cdn.medwish.test/mock/${c.siteCode}-${c.device}-ad-1.webp`
      assert.ok(html.includes(expectedHeroImg), `${c.label} hero first image must exist in raw SSR HTML`)
      assert.ok(html.includes(expectedAdImg), `${c.label} top ad first image must exist in raw SSR HTML`)
      assert.ok(!html.includes(`${c.siteCode}-${c.device}-ad-2.webp`), `${c.label} top ad must only use first item`)
      assert.match(html, /data-testid="home-hero-first-img"/, `${c.label} hero first img marker`)

      // PC/H5 结构与业务入口
      if (c.device === 'pc') {
        assert.match(html, /data-testid="home-top-pc"/, `${c.label} PC section`)
        assert.match(html, /data-testid="home-category-sidebar"/, `${c.label} PC category sidebar`)
        assert.ok(html.includes('Hospital Furniture'), `${c.label} reuses layout product categories`)
      } else {
        assert.match(html, /data-testid="home-top-h5"/, `${c.label} H5 section`)
      }
      assert.ok(html.includes('Financial Service') && html.includes('AR Showroom'), `${c.label} quick entries`)
      assert.ok(html.includes('Hospital Projects'), `${c.label} reuses layout article categories`)
      assert.ok(html.includes(`href="${c.switchHref}"`), `${c.label} site switch href ${c.switchHref}`)

      // SEO：标题、canonical、无未展示 FAQ 结构化数据
      assert.ok(html.includes(`<title>${c.title.replace(/&/g, '&amp;')}</title>`) || html.includes(`<title>${c.title}</title>`), `${c.label} title`)
      assert.ok(html.includes(`href="${c.canonical}"`), `${c.label} canonical`)
      assert.ok(!html.includes('"@type":"FAQPage"'), `${c.label} must not emit FAQPage JSON-LD when FAQ not shown`)

      // 核对 Mock 收到的 banner/list 参数（type=1 与 type=2 各 1 次，携带正确 device 与 exNation）
      const bannerReqs = mockApi.getRequests().filter((r) => r.pathname === '/shop/pm/banner/list')
      assert.equal(bannerReqs.length, 2, `${c.label} should send exactly 2 banner/list requests (type=1 & type=2)`)
      const types = bannerReqs.map((r) => r.query.type).sort()
      assert.deepEqual(types, ['1', '2'], `${c.label} banner types`)
      for (const r of bannerReqs) {
        assert.equal(r.query.device, c.device, `${c.label} banner device param`)
        assert.equal(r.query.exNation, c.exNation, `${c.label} banner exNation param`)
      }

      // 核对 SSR payload 已包含 home-above-fold key（保障水合不重复首取）
      assert.ok(html.includes(`home-above-fold-${c.siteCode}-${c.device}`), `${c.label} SSR payload key`)
    }
    st.diagnostic(`B2-01 6-cell SSR timings: ${timings.join(', ')}`)
  })

  await t.test('单侧失败隔离：type=1 失败保留广告，type=2 失败保留轮播', async () => {
    mockApi.setMode('fail-banner')
    const res1 = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(res1.status, 200)
    assert.ok(res1.body.includes('data-banners-status="error"'))
    assert.ok(res1.body.includes('data-ad-status="ok"'))
    assert.match(res1.body, /data-testid="home-hero-fallback"/, 'hero fallback must render when type=1 fails')
    assert.ok(res1.body.includes('https://cdn.medwish.test/mock/main-pc-ad-1.webp'), 'ad image must survive when type=1 fails')

    mockApi.setMode('fail-ad')
    const res2 = await httpRequest(server.port, '/mx/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(res2.status, 200)
    assert.ok(res2.body.includes('data-banners-status="ok"'))
    assert.ok(res2.body.includes('data-ad-status="error"'))
    assert.ok(res2.body.includes('https://cdn.medwish.test/mock/mx-pc-hero-1.webp'), 'hero image must survive when type=2 fails')
    assert.match(res2.body, /data-testid="home-top-ad-fallback"/, 'ad fallback must render when type=2 fails')
  })

  await t.test('全失败降级与恢复：无跨请求共享错误缓存，恢复后立即正常展示', async () => {
    mockApi.setMode('fail-all')
    const failedRes = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(failedRes.status, 200)
    assert.ok(failedRes.body.includes('data-banners-status="error"'))
    assert.ok(failedRes.body.includes('data-ad-status="error"'))
    assert.match(failedRes.body, /data-testid="home-hero-fallback"/)
    assert.match(failedRes.body, /data-testid="home-top-ad-fallback"/)
    assert.ok(failedRes.body.includes('One-Stop Hospital Project Solutions Provider'))

    mockApi.setMode('normal')
    const recoveredRes = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(recoveredRes.status, 200)
    assert.ok(recoveredRes.body.includes('data-banners-status="ok"'))
    assert.ok(recoveredRes.body.includes('data-ad-status="ok"'))
    assert.ok(recoveredRes.body.includes('https://cdn.medwish.test/mock/main-pc-hero-1.webp'))
  })

  await t.test('慢响应超时预算：后端超过 2800ms 预算时可取消并优雅降级（不拖满 30s）', async (st) => {
    mockApi.setMode('slow')
    const start = Date.now()
    const res = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    const elapsedMs = Date.now() - start
    assert.equal(res.status, 200)
    assert.ok(elapsedMs < 3800, `Expected slow banner fallback within ~3s budget, took ${elapsedMs}ms`)
    assert.ok(res.body.includes('data-banners-status="error"'))
    assert.ok(res.body.includes('data-ad-status="error"'))
    assert.match(res.body, /data-testid="home-hero-fallback"/)
    st.diagnostic(`B2-01 slow-backend SSR degradation elapsed=${elapsedMs}ms`)
  })

  await t.test('别名路由 /index 与 /mx/index 同样命中新版首屏且无旧占位卡', async () => {
    mockApi.setMode('normal')
    const mainAlias = await httpRequest(server.port, '/index', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(mainAlias.status, 200)
    assert.match(mainAlias.body, /data-testid="home-above-fold"/)
    assert.doesNotMatch(mainAlias.body, /data-testid="site-state"/)
    assert.ok(mainAlias.body.includes('https://cdn.medwish.test/mock/main-pc-hero-1.webp'))

    const mxAlias = await httpRequest(server.port, '/mx/index', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(mxAlias.status, 200)
    assert.match(mxAlias.body, /data-testid="home-above-fold"/)
    assert.doesNotMatch(mxAlias.body, /data-testid="site-state"/)
    assert.ok(mxAlias.body.includes('https://cdn.medwish.test/mock/mx-pc-hero-1.webp'))
  })
})
