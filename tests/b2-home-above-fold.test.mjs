import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { httpRequest, startNitroServer } from './helpers/http.mjs'

const require = createRequire(import.meta.url)

const PC_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
const H5_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const MAIN_TITLE = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
const MX_TITLE = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'

// ---------------------------------------------------------------------------
// 严格 HTML 元素与 Head 解析器（分离 <head>、可见 <body> 与 <script> 序列化数据）
// ---------------------------------------------------------------------------
const stripHtmlComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '')

const parseTagAttrs = (attrText) => {
  const attrs = Object.create(null)
  const re = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const m of attrText.matchAll(re)) {
    const name = m[1].toLowerCase()
    const val = (m[2] ?? m[3] ?? m[4] ?? '').replace(/&amp;/g, '&')
    if (!(name in attrs)) attrs[name] = val
  }
  return attrs
}

const extractCleanHead = (html) => {
  const noComments = stripHtmlComments(html)
  const headMatch = noComments.match(/<head\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/head>/i)
  if (!headMatch) return null
  return headMatch[1]
    .replace(/<script\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style>/gi, '')
}

const extractVisibleBody = (html) => {
  const noComments = stripHtmlComments(html)
  const bodyMatch = noComments.match(/<body\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/body>/i)
  const rawBody = bodyMatch
    ? bodyMatch[1]
    : noComments.replace(/<head\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/head>/gi, '')
  return rawBody
    .replace(/<script\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/style>/gi, '')
}

const collectVisibleTags = (visibleBody) => {
  const tags = []
  for (const m of visibleBody.matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)\/?\s*>/gi)) {
    tags.push({ tag: m[1].toLowerCase(), attrs: parseTagAttrs(m[2]) })
  }
  return tags
}

/**
 * 严格核验首页 SSR HTML 实际渲染元素（绝不依赖整页字符串或序列化 payload 兜底）
 */
const assertHomeSsrMarkup = (html, expected, label) => {
  const headClean = extractCleanHead(html)
  assert.ok(headClean !== null, `${label}: missing real <head>`)

  // 1. 真实 <head> 中的 <title> 与唯一 <link rel="canonical">
  const titleMatch = headClean.match(/<title\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/title>/i)
  const actualTitle = titleMatch ? titleMatch[1].replace(/&amp;/g, '&').trim() : ''
  assert.equal(actualTitle, expected.title, `${label}: real <head><title>`)

  const canonicalLinks = []
  for (const m of headClean.matchAll(/<link\b((?:"[^"]*"|'[^']*'|[^>"'])*)\/?\s*>/gi)) {
    const attrs = parseTagAttrs(m[1])
    if (typeof attrs.rel === 'string' && attrs.rel.toLowerCase().trim().split(/[\t\n\f\r ]+/).includes('canonical')) {
      canonicalLinks.push(attrs.href ?? null)
    }
  }
  assert.equal(canonicalLinks.length, 1, `${label}: <head> must contain unique <link rel="canonical"> (found ${canonicalLinks.length})`)
  assert.equal(canonicalLinks[0], expected.canonical, `${label}: canonical href`)
  assert.ok(!html.includes('"@type":"FAQPage"'), `${label}: must not emit FAQPage JSON-LD when FAQ not shown`)

  // 2. 可见 <body> 中的真实元素（已剥离 <script>/<style>/注释）
  const visibleBody = extractVisibleBody(html)
  const tags = collectVisibleTags(visibleBody)

  assert.equal(tags.some((t) => t.attrs['data-testid'] === 'site-state'), false, `${label}: old SiteInfoCard must be absent`)
  assert.ok(!visibleBody.includes('Medwish 主站（Nuxt SSR 基础框架）'), `${label}: old placeholder copy must be absent`)

  const root = tags.find((t) => t.attrs['data-testid'] === 'home-above-fold')
  assert.ok(root, `${label}: missing data-testid="home-above-fold"`)
  assert.equal(root.attrs['data-site-code'], expected.siteCode, `${label}: data-site-code`)
  assert.equal(root.attrs['data-device'], expected.device, `${label}: data-device`)
  assert.equal(root.attrs['data-banners-status'], expected.bannersStatus ?? 'ok', `${label}: data-banners-status`)
  assert.equal(root.attrs['data-ad-status'], expected.adStatus ?? 'ok', `${label}: data-ad-status`)

  // 3. 首图真实 <img> 元素：精确 src、fetchpriority="high" 与预留宽高
  if (expected.heroImg) {
    const heroImg = tags.find((t) => t.tag === 'img' && t.attrs['data-testid'] === 'home-hero-first-img')
    assert.ok(heroImg, `${label}: missing real <img data-testid="home-hero-first-img">`)
    assert.equal(heroImg.attrs.src, expected.heroImg, `${label}: hero <img> src`)
    assert.equal(heroImg.attrs.fetchpriority, 'high', `${label}: hero <img> fetchpriority="high"`)
    assert.ok(Number(heroImg.attrs.width) > 0 && Number(heroImg.attrs.height) > 0, `${label}: hero <img> must reserve width & height`)
  }

  // 4. 广告真实 <img> 元素与目标链接
  if (expected.adImg) {
    const adImg = tags.find((t) => t.tag === 'img' && t.attrs['data-testid'] === 'home-top-ad-img')
    assert.ok(adImg, `${label}: missing real <img data-testid="home-top-ad-img">`)
    assert.equal(adImg.attrs.src, expected.adImg, `${label}: ad <img> src`)
    assert.ok(Number(adImg.attrs.width) > 0 && Number(adImg.attrs.height) > 0, `${label}: ad <img> must reserve width & height`)
    if (expected.adHref) {
      const adLink = tags.find((t) => t.tag === 'a' && t.attrs['data-testid'] === 'home-top-ad-link')
      assert.ok(adLink, `${label}: missing real <a data-testid="home-top-ad-link">`)
      assert.equal(adLink.attrs.href, expected.adHref, `${label}: ad <a> href (preserving query+hash)`)
    }
  }

  // 5. PC/H5 专属容器与首页分类按钮
  if (expected.device === 'pc') {
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-top-pc'), `${label}: missing home-top-pc`)
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-category-sidebar'), `${label}: missing home-category-sidebar`)
    const catBtn = tags.find((t) => t.tag === 'button' && t.attrs['data-testid'] === 'home-cat-l1-101')
    assert.ok(catBtn, `${label}: missing real <button data-testid="home-cat-l1-101"> in sidebar`)
  } else {
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-top-h5'), `${label}: missing home-top-h5`)
  }

  // 6. 切站卡真实 <a> 与 href
  const switchCard = tags.find((t) => t.tag === 'a' && t.attrs['data-testid'] === 'home-site-switch-card')
  assert.ok(switchCard, `${label}: missing real <a data-testid="home-site-switch-card">`)
  assert.equal(switchCard.attrs.href, expected.switchHref, `${label}: site-switch-card href`)

  // 7. 资讯分类按钮（复用布局文章分类）
  const articleBtn = tags.find((t) => t.tag === 'button' && t.attrs['data-testid'] === 'home-article-cat-1')
  assert.ok(articleBtn, `${label}: missing real <button data-testid="home-article-cat-1">`)

  // 8. 未迁移目标（如 /solution、https://www.medwish.com/solution）不得输出可直接打开的错误 href
  const leakedUnmigrated = tags.find((t) => t.tag === 'a' && typeof t.attrs.href === 'string' && /(?:^|medwish\.com)\/solution(?:\?|#|$)/i.test(t.attrs.href))
  assert.equal(leakedUnmigrated, undefined, `${label}: unmigrated /solution must not render <a href>`)
}

// ---------------------------------------------------------------------------
// 本地隔离 Mock 后端（含可加载本地 SVG 图片与并行重叠区间记录，绝不出网）
// ---------------------------------------------------------------------------
const makeSvg = (label, bg = '#008016') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="830" height="388"><rect width="100%" height="100%" fill="${bg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="24">${label}</text></svg>`

const startHomeMockApi = async () => {
  let mode = 'normal'
  let artificialDelayMs = 30
  const requests = []

  const server = http.createServer((req, res) => {
    const startTs = Date.now()
    const u = new URL(req.url || '/', 'http://127.0.0.1')
    const pathname = u.pathname
    const query = Object.fromEntries(u.searchParams.entries())

    if (pathname.startsWith('/mock-img/')) {
      if (pathname.endsWith('broken.svg')) {
        res.writeHead(404, { 'Content-Type': 'text/plain' })
        res.end('not found')
        return
      }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' })
      res.end(makeSvg(pathname.replace('/mock-img/', '')))
      return
    }

    const record = { startTs, endTs: null, method: req.method, pathname, query }
    requests.push(record)

    const sendJson = (status, body) => {
      if (res.writableEnded) return
      record.endTs = Date.now()
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(body))
    }

    const finishAfterDelay = (delayMs, fn) => {
      const timer = setTimeout(fn, delayMs)
      req.on('close', () => clearTimeout(timer))
    }

    if (pathname === '/shop/pm/productType/ProductTypeTree') {
      return finishAfterDelay(artificialDelayMs, () => sendJson(200, {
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
      }))
    }

    if (pathname === '/shop/pm/articleCategory/listTree') {
      return finishAfterDelay(artificialDelayMs, () => sendJson(200, {
        code: 200,
        msg: 'ok',
        data: [
          { id: 1, label: 'Hospital Projects', langCode: 'hospital-projects' },
          { id: 2, label: 'Medical News', langCode: 'medical-news' },
        ],
      }))
    }

    if (pathname === '/shop/pm/banner/list') {
      const type = String(query.type || '')
      const device = String(query.device || 'pc')
      const exNation = String(query.exNation || '0')
      const siteTag = exNation === '1' ? 'mx' : 'main'
      const imgOrigin = `http://127.0.0.1:${server.address().port}`

      if (mode === 'slow') {
        return finishAfterDelay(4200, () => sendJson(200, { code: 200, msg: 'ok', data: [] }))
      }
      return finishAfterDelay(artificialDelayMs, () => {
        if (mode === 'fail-all') return sendJson(500, { code: 500, msg: 'mock all fail' })
        if (mode === 'fail-banner' && type === '1') return sendJson(500, { code: 500, msg: 'mock banner fail' })
        if (mode === 'fail-ad' && type === '2') return sendJson(500, { code: 500, msg: 'mock ad fail' })
        if (mode === 'empty') return sendJson(200, { code: 200, msg: 'ok', data: [] })

        if (mode === 'first-ad-empty' && type === '2') {
          return sendJson(200, {
            code: 200,
            msg: 'ok',
            data: [
              { id: 'ad-empty-0', imgUrl: '   ', url: '/contact-us' },
              { id: 'ad-valid-1', imgUrl: `${imgOrigin}/mock-img/should-not-use-second.svg`, url: '/about-medwish' },
            ],
          })
        }

        if (type === '1') {
          return sendJson(200, {
            code: 200,
            msg: 'ok',
            data: [
              {
                id: `${siteTag}-${device}-b1`,
                imgUrl: `${imgOrigin}/mock-img/${siteTag}-${device}-hero-1.svg`,
                url: '/about-medwish',
                title: `${siteTag.toUpperCase()} ${device.toUpperCase()} Hero Slide 1`,
              },
              {
                id: `${siteTag}-${device}-b2`,
                imgUrl: `${imgOrigin}/mock-img/${siteTag}-${device}-hero-2.svg`,
                url: 'https://www.medwish.com/solution',
                title: `${siteTag.toUpperCase()} ${device.toUpperCase()} Unmigrated Solution Slide`,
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
                imgUrl: `${imgOrigin}/mock-img/${siteTag}-${device}-ad-1.svg`,
                url: '/contact-us?a=1#q',
                title: `${siteTag.toUpperCase()} ${device.toUpperCase()} Top Ad 1`,
              },
              {
                id: `${siteTag}-${device}-ad2`,
                imgUrl: `${imgOrigin}/mock-img/${siteTag}-${device}-ad-2.svg`,
                url: '/about-medwish',
                title: 'Should not override first ad item',
              },
            ],
          })
        }
        return sendJson(200, { code: 200, msg: 'ok', data: [] })
      })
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
    setDelay: (ms) => { artificialDelayMs = ms },
    clearRequests: () => { requests.length = 0 },
    getRequests: () => [...requests],
    stop: async () => {
      server.closeAllConnections?.()
      await new Promise((r) => server.close(r))
    },
  }
}

test('B2-01 首页首屏与接口接入：严格 DOM 校验、切换隔离、广告首项与链接统一规则', { timeout: 90000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before running tests.')

  // --- Fix D 负测：复现复审反例（首图 src 错、缺广告图/分类按钮/切站卡/canonical，仅序列化数据含文本）必须被拒绝 ---
  await t.test('D. 严格 DOM 断言负测：反例 HTML（仅序列化数据或页脚含目标字符串）必须失败', () => {
    const fakeHtml = `<!DOCTYPE html>
<html>
<head><title>${MAIN_TITLE}</title></head>
<body>
  <div data-testid="home-above-fold" data-site-code="main" data-device="pc" data-banners-status="ok" data-ad-status="ok">
    <section data-testid="home-top-pc">
      <aside data-testid="home-category-sidebar"></aside>
      <img data-testid="home-hero-first-img" src="http://127.0.0.1:9999/mock-img/WRONG.svg" width="830" height="388" fetchpriority="high" />
    </section>
  </div>
  <footer><a href="/mx/index">other</a><a href="https://www.medwish.com/">canonical-in-footer</a></footer>
  <script id="__NUXT_DATA__">{"img":"http://127.0.0.1:9999/mock-img/main-pc-hero-1.svg","ad":"http://127.0.0.1:9999/mock-img/main-pc-ad-1.svg","cat":"Hospital Furniture","art":"Hospital Projects"}</script>
</body>
</html>`
    assert.throws(
      () => assertHomeSsrMarkup(fakeHtml, {
        title: MAIN_TITLE,
        canonical: 'https://www.medwish.com/',
        siteCode: 'main',
        device: 'pc',
        heroImg: 'http://127.0.0.1:9999/mock-img/main-pc-hero-1.svg',
        adImg: 'http://127.0.0.1:9999/mock-img/main-pc-ad-1.svg',
        switchHref: '/mx/index',
      }, 'counterexample'),
      /unique <link rel="canonical">|hero <img> src/
    )
  })

  // --- Fix A 单元测试：切换期间按 (siteCode, siteId, device) 隔离读取，旧响应迟到不得覆盖 ---
  await t.test('A. 切换期间隔离读取与迟到保护：main PC -> mx PC / PC -> H5 / 快速往返均不泄露旧图', () => {
    const src = readFileSync(resolve(process.cwd(), 'composables/useHomeAboveFold.ts'), 'utf8')
    const fnStart = src.indexOf('export const createHomeAboveFoldFallback')
    const fnEnd = src.indexOf('export function useHomeAboveFold')
    const pureTs = src.slice(fnStart, fnEnd).replace(/export /g, '')
    const esbuild = require('esbuild')
    const js = esbuild.transformSync(pureTs, { loader: 'ts', format: 'cjs' }).code
    const { selectScopedHomeAboveFold } = new Function(`${js}\nreturn { selectScopedHomeAboveFold };`)()

    const mainPcData = {
      siteCode: 'main', siteId: 0, device: 'pc',
      banners: [{ id: 'm1', imgUrl: '/main-pc.svg', url: '/about-medwish' }],
      advertisement: { id: 'ma1', imgUrl: '/main-pc-ad.svg', url: '/contact-us' },
      bannersStatus: 'ok', adStatus: 'ok',
    }
    const mxPcData = {
      siteCode: 'mx', siteId: 1, device: 'pc',
      banners: [{ id: 'x1', imgUrl: '/mx-pc.svg', url: '/about-medwish' }],
      advertisement: { id: 'xa1', imgUrl: '/mx-pc-ad.svg', url: '/contact-us' },
      bannersStatus: 'ok', adStatus: 'ok',
    }
    const mainH5Data = {
      siteCode: 'main', siteId: 0, device: 'mobile',
      banners: [{ id: 'mh1', imgUrl: '/main-h5.svg', url: '/about-medwish' }],
      advertisement: { id: 'mha1', imgUrl: '/main-h5-ad.svg', url: '/contact-us' },
      bannersStatus: 'ok', adStatus: 'ok',
    }

    // 1) 主站 PC 命中自身
    assert.deepEqual(selectScopedHomeAboveFold(mainPcData, { siteCode: 'main', siteId: 0, device: 'pc' }), mainPcData)
    // 2) 主站 PC -> MX PC，新响应未到时 asyncData.data.value 仍为 mainPcData -> 必须立即返回 MX 降级空态
    const pendingMx = selectScopedHomeAboveFold(mainPcData, { siteCode: 'mx', siteId: 1, device: 'pc' })
    assert.equal(pendingMx.siteCode, 'mx')
    assert.equal(pendingMx.siteId, 1)
    assert.deepEqual(pendingMx.banners, [])
    assert.equal(pendingMx.advertisement, null)
    assert.equal(pendingMx.bannersStatus, 'empty')
    // 3) MX PC 响应到达后展示 MX 数据
    assert.deepEqual(selectScopedHomeAboveFold(mxPcData, { siteCode: 'mx', siteId: 1, device: 'pc' }), mxPcData)
    // 4) 主站 PC -> 主站 H5，新响应未到时 -> 必须立即返回 H5 降级空态，不泄露 PC 图
    const pendingH5 = selectScopedHomeAboveFold(mainPcData, { siteCode: 'main', siteId: 0, device: 'mobile' })
    assert.equal(pendingH5.device, 'mobile')
    assert.deepEqual(pendingH5.banners, [])
    assert.equal(pendingH5.advertisement, null)
    // 5) H5 响应到达后展示 H5 数据；若旧主站 PC 响应迟到，切回检测仍拒绝泄露
    assert.deepEqual(selectScopedHomeAboveFold(mainH5Data, { siteCode: 'main', siteId: 0, device: 'mobile' }), mainH5Data)
    assert.deepEqual(selectScopedHomeAboveFold(mainPcData, { siteCode: 'main', siteId: 0, device: 'mobile' }).banners, [])
  })

  // --- Fix C 单元测试：统一链接解析（相对/绝对未迁移 /solution、带 query+hash 的 /contact-us、外链 pagePlusImage 置于 #hash 前、annualcard） ---
  await t.test('C. 统一首页链接解析：未迁移 /solution、带 query+hash 的 Contact、外链 pagePlusImage 与年卡', async () => {
    const esbuild = require('esbuild')
    const built = await esbuild.build({
      entryPoints: [resolve(process.cwd(), 'utils/home-link.ts')],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      logLevel: 'silent',
      alias: { '~': process.cwd() },
      plugins: [{
        name: 'stub-nuxt-app',
        setup(builder) {
          builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'nuxt-app-stub', namespace: 'stub' }))
          builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export const useRequestEvent = () => undefined; export const useState = () => ({ value: null });',
            loader: 'js',
          }))
        },
      }],
    })
    const mod = { exports: {} }
    new Function('module', 'exports', built.outputFiles[0].text)(mod, mod.exports)
    const { resolveHomeLinkTarget } = mod.exports

    const mainCtx = { siteCode: 'main', requestBasePath: '', requestHost: 'www.medwish.com', sitePath: (p) => p }
    const mxPathCtx = { siteCode: 'mx', requestBasePath: '/mx', requestHost: 'www.medwish.com', sitePath: (p) => (p.startsWith('/mx') ? p : `/mx${p}`) }
    const mxHostCtx = { siteCode: 'mx', requestBasePath: '', requestHost: 'mx.medwish.test', sitePath: (p) => p }

    // 1. 相对与绝对 /solution 均识别为未迁移 deferred，且不输出 href
    const relSol = resolveHomeLinkTarget('/solution', mainCtx)
    assert.equal(relSol.kind, 'deferred')
    assert.equal(relSol.href, undefined)
    const absSol = resolveHomeLinkTarget('https://www.medwish.com/solution?tab=1#top', mainCtx)
    assert.equal(absSol.kind, 'deferred')
    assert.equal(absSol.href, undefined)
    assert.deepEqual(absSol.query, { tab: '1' })

    // 2. 已迁移 /contact-us?a=1#q 在三入口均保留 query 与 hash
    const mainContact = resolveHomeLinkTarget('/contact-us?a=1#q', mainCtx)
    assert.equal(mainContact.kind, 'internal')
    assert.equal(mainContact.href, '/contact-us?a=1#q')
    assert.deepEqual(mainContact.query, { a: '1' })
    assert.equal(mainContact.hash, '#q')

    const mxPathContact = resolveHomeLinkTarget('/contact-us?a=1#q', mxPathCtx)
    assert.equal(mxPathContact.kind, 'internal')
    assert.equal(mxPathContact.href, '/mx/contact-us?a=1#q')

    const mxHostContact = resolveHomeLinkTarget('/contact-us?a=1#q', mxHostCtx)
    assert.equal(mxHostContact.kind, 'internal')
    assert.equal(mxHostContact.href, '/contact-us?a=1#q')
    assert.equal(mxHostContact.path, '/mx/contact-us')

    // 3. 真实外链带已有 query 与 #hash 时，pagePlusImage 正确编码并置于 #hash 之前
    const ext = resolveHomeLinkTarget('https://partner.example.com/promo?foo=1#sec', {
      ...mainCtx,
      pagePlusImage: 'hero img&2',
    })
    assert.equal(ext.kind, 'external')
    assert.equal(ext.href, 'https://partner.example.com/promo?foo=1&pagePlusImage=hero+img%262#sec')

    // 4. 年卡走延后提示，不输出直达 href，不绕过登录
    const annual = resolveHomeLinkTarget('annualcard', mainCtx)
    assert.equal(annual.kind, 'deferred')
    assert.equal(annual.feature, 'account')
    assert.equal(annual.href, undefined)
  })

  const mockApi = await startHomeMockApi()
  t.after(async () => mockApi.stop())

  const server = await startNitroServer({
    NUXT_PUBLIC_SITE_ENV: 'prod',
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: `http://127.0.0.1:${mockApi.port}`,
  })
  t.after(async () => server.stop())

  await t.test('3 入口 × PC/H5 六格：真实 DOM/Head 元素校验 + 4 接口计数与并行重叠证明', async (st) => {
    mockApi.setMode('normal')
    mockApi.setDelay(35)
    const imgOrigin = `http://127.0.0.1:${mockApi.port}`
    const cells = [
      { label: 'Main PC', host: 'www.medwish.com', path: '/', ua: PC_UA, device: 'pc', siteCode: 'main', exNation: '0', title: MAIN_TITLE, canonical: 'https://www.medwish.com/', switchHref: '/mx/index', adHref: '/contact-us?a=1#q' },
      { label: 'Main H5', host: 'www.medwish.com', path: '/', ua: H5_UA, device: 'mobile', siteCode: 'main', exNation: '0', title: MAIN_TITLE, canonical: 'https://www.medwish.com/', switchHref: '/mx/index', adHref: '/contact-us?a=1#q' },
      { label: 'MX-path PC', host: 'www.medwish.com', path: '/mx/', ua: PC_UA, device: 'pc', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: '/', adHref: '/mx/contact-us?a=1#q' },
      { label: 'MX-path H5', host: 'www.medwish.com', path: '/mx/', ua: H5_UA, device: 'mobile', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: '/', adHref: '/mx/contact-us?a=1#q' },
      { label: 'MX-host PC', host: 'mx.medwish.test', path: '/', ua: PC_UA, device: 'pc', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: 'https://www.medwish.com/index?cityflag=main', adHref: '/contact-us?a=1#q' },
      { label: 'MX-host H5', host: 'mx.medwish.test', path: '/', ua: H5_UA, device: 'mobile', siteCode: 'mx', exNation: '1', title: MX_TITLE, canonical: 'https://www.medwish.com/mx/', switchHref: 'https://www.medwish.com/index?cityflag=main', adHref: '/contact-us?a=1#q' },
    ]

    const timings = []
    for (const c of cells) {
      mockApi.clearRequests()
      const start = Date.now()
      const res = await httpRequest(server.port, c.path, { host: c.host, 'user-agent': c.ua })
      const elapsedMs = Date.now() - start
      timings.push(`${c.label}:${elapsedMs}ms`)
      assert.equal(res.status, 200, `${c.label} status`)

      const heroImg = `${imgOrigin}/mock-img/${c.siteCode}-${c.device}-hero-1.svg`
      const adImg = `${imgOrigin}/mock-img/${c.siteCode}-${c.device}-ad-1.svg`
      assertHomeSsrMarkup(res.body, {
        title: c.title,
        canonical: c.canonical,
        siteCode: c.siteCode,
        device: c.device,
        heroImg,
        adImg,
        adHref: c.adHref,
        switchHref: c.switchHref,
      }, c.label)

      // 核对 Mock 收到的 4 个接口次数与 banner type=1/2 并行时间区间重叠
      const allReqs = mockApi.getRequests()
      const prodCats = allReqs.filter((r) => r.pathname === '/shop/pm/productType/ProductTypeTree')
      const artCats = allReqs.filter((r) => r.pathname === '/shop/pm/articleCategory/listTree')
      const bannerReqs = allReqs.filter((r) => r.pathname === '/shop/pm/banner/list')
      assert.equal(prodCats.length, 1, `${c.label}: ProductTypeTree count`)
      assert.equal(artCats.length, 1, `${c.label}: articleCategory/listTree count`)
      assert.equal(bannerReqs.length, 2, `${c.label}: banner/list count (type=1 & type=2)`)

      const b1 = bannerReqs.find((r) => r.query.type === '1')
      const b2 = bannerReqs.find((r) => r.query.type === '2')
      assert.ok(b1 && b2, `${c.label}: both type=1 and type=2 must be requested`)
      assert.equal(b1.query.device, c.device)
      assert.equal(b2.query.device, c.device)
      assert.equal(b1.query.exNation, c.exNation)
      assert.equal(b2.query.exNation, c.exNation)
      assert.ok(Math.max(b1.startTs, b2.startTs) < Math.min(b1.endTs, b2.endTs), `${c.label}: type=1 and type=2 must overlap in parallel`)

      // 核对 SSR payload key 存在（保障水合复用）
      assert.ok(res.body.includes(`home-above-fold-${c.siteCode}-${c.device}`), `${c.label} SSR payload key`)
    }
    st.diagnostic(`B2-01-R1 6-cell SSR timings (35ms mock delay): ${timings.join(', ')}`)
  })

  await t.test('B. 广告严格取原始第 1 项：首项空图次项有效时必须降级为 empty，不拿第 2 项补位', async () => {
    mockApi.setMode('first-ad-empty')
    mockApi.setDelay(10)
    const res = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(res.status, 200)
    const visibleBody = extractVisibleBody(res.body)
    const tags = collectVisibleTags(visibleBody)
    const root = tags.find((t) => t.attrs['data-testid'] === 'home-above-fold')
    assert.equal(root?.attrs['data-banners-status'], 'ok')
    assert.equal(root?.attrs['data-ad-status'], 'empty')
    assert.equal(tags.some((t) => t.tag === 'img' && t.attrs['data-testid'] === 'home-top-ad-img'), false, 'must not render 2nd ad item when 1st item has empty imgUrl')
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-top-ad-fallback'), 'must render ad fallback')
    assert.ok(!visibleBody.includes('should-not-use-second.svg'))
  })

  await t.test('单侧失败隔离：type=1 失败保留广告，type=2 失败保留轮播', async () => {
    mockApi.setDelay(10)
    mockApi.setMode('fail-banner')
    const res1 = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(res1.status, 200)
    const tags1 = collectVisibleTags(extractVisibleBody(res1.body))
    assert.equal(tags1.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-banners-status'], 'error')
    assert.equal(tags1.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-ad-status'], 'ok')
    assert.ok(tags1.some((t) => t.attrs['data-testid'] === 'home-hero-fallback'))
    assert.ok(tags1.some((t) => t.tag === 'img' && t.attrs['data-testid'] === 'home-top-ad-img'))

    mockApi.setMode('fail-ad')
    const res2 = await httpRequest(server.port, '/mx/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(res2.status, 200)
    const tags2 = collectVisibleTags(extractVisibleBody(res2.body))
    assert.equal(tags2.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-banners-status'], 'ok')
    assert.equal(tags2.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-ad-status'], 'error')
    assert.ok(tags2.some((t) => t.tag === 'img' && t.attrs['data-testid'] === 'home-hero-first-img'))
    assert.ok(tags2.some((t) => t.attrs['data-testid'] === 'home-top-ad-fallback'))
  })

  await t.test('全失败降级与恢复 + 空数组降级：无跨请求共享错误缓存，恢复后立即正常展示', async () => {
    mockApi.setDelay(10)
    mockApi.setMode('fail-all')
    const failedRes = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(failedRes.status, 200)
    const failTags = collectVisibleTags(extractVisibleBody(failedRes.body))
    assert.equal(failTags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-banners-status'], 'error')
    assert.equal(failTags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-ad-status'], 'error')
    assert.ok(failTags.some((t) => t.attrs['data-testid'] === 'home-hero-fallback'))
    assert.ok(failTags.some((t) => t.attrs['data-testid'] === 'home-top-ad-fallback'))

    mockApi.setMode('empty')
    const emptyRes = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(emptyRes.status, 200)
    const emptyTags = collectVisibleTags(extractVisibleBody(emptyRes.body))
    assert.equal(emptyTags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-banners-status'], 'empty')
    assert.equal(emptyTags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-ad-status'], 'empty')

    mockApi.setMode('normal')
    const recoveredRes = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(recoveredRes.status, 200)
    const recTags = collectVisibleTags(extractVisibleBody(recoveredRes.body))
    assert.equal(recTags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-banners-status'], 'ok')
    assert.equal(recTags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-ad-status'], 'ok')
    assert.ok(recTags.some((t) => t.tag === 'img' && t.attrs['data-testid'] === 'home-hero-first-img'))
  })

  await t.test('慢响应超时预算：后端超过 2800ms 预算时可取消并优雅降级（不拖满 30s）', async (st) => {
    mockApi.setMode('slow')
    const start = Date.now()
    const res = await httpRequest(server.port, '/', { host: 'www.medwish.com', 'user-agent': PC_UA })
    const elapsedMs = Date.now() - start
    assert.equal(res.status, 200)
    assert.ok(elapsedMs < 3800, `Expected slow banner fallback within ~3s budget, took ${elapsedMs}ms`)
    const tags = collectVisibleTags(extractVisibleBody(res.body))
    assert.equal(tags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-banners-status'], 'error')
    assert.equal(tags.find((t) => t.attrs['data-testid'] === 'home-above-fold')?.attrs['data-ad-status'], 'error')
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-hero-fallback'))
    st.diagnostic(`B2-01-R1 slow-backend SSR degradation elapsed=${elapsedMs}ms`)
  })

  await t.test('别名路由 /index 与 /mx/index 同样命中新版首屏且无旧占位卡', async () => {
    mockApi.setMode('normal')
    mockApi.setDelay(10)
    const imgOrigin = `http://127.0.0.1:${mockApi.port}`
    const mainAlias = await httpRequest(server.port, '/index', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(mainAlias.status, 200)
    assertHomeSsrMarkup(mainAlias.body, {
      title: MAIN_TITLE,
      canonical: 'https://www.medwish.com/',
      siteCode: 'main',
      device: 'pc',
      heroImg: `${imgOrigin}/mock-img/main-pc-hero-1.svg`,
      adImg: `${imgOrigin}/mock-img/main-pc-ad-1.svg`,
      adHref: '/contact-us?a=1#q',
      switchHref: '/mx/index',
    }, '/index alias')

    const mxAlias = await httpRequest(server.port, '/mx/index', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(mxAlias.status, 200)
    assertHomeSsrMarkup(mxAlias.body, {
      title: MX_TITLE,
      canonical: 'https://www.medwish.com/mx/',
      siteCode: 'mx',
      device: 'pc',
      heroImg: `${imgOrigin}/mock-img/mx-pc-hero-1.svg`,
      adImg: `${imgOrigin}/mock-img/mx-pc-ad-1.svg`,
      adHref: '/mx/contact-us?a=1#q',
      switchHref: '/',
    }, '/mx/index alias')
  })
})
