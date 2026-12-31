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
// 严格 HTML 元素、区域子树、文本与 Head 解析器（分离 <head>、可见 <body> 与 <script>）
// ---------------------------------------------------------------------------
const stripHtmlComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '')

const decodeHtmlEntities = (text) =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")

const parseTagAttrs = (attrText) => {
  const attrs = Object.create(null)
  const re = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const m of attrText.matchAll(re)) {
    const name = m[1].toLowerCase()
    const val = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '')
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

const collectVisibleTags = (fragment) => {
  const tags = []
  for (const m of fragment.matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)\/?\s*>/gi)) {
    tags.push({ tag: m[1].toLowerCase(), attrs: parseTagAttrs(m[2]) })
  }
  return tags
}

/**
 * 提取指定 data-testid 容器的完整内部 HTML（支持同名嵌套标签平衡计数）
 */
const extractElementInnerHtmlByTestId = (fragment, testId, expectedTag = null) => {
  const openRe = /<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?)\s*>/gi
  let found = null
  for (const m of fragment.matchAll(openRe)) {
    const tag = m[1].toLowerCase()
    if (expectedTag && tag !== expectedTag.toLowerCase()) continue
    const attrs = parseTagAttrs(m[2])
    if (attrs['data-testid'] === testId) {
      found = { tag, selfClosing: m[3] === '/', contentStart: m.index + m[0].length }
      break
    }
  }
  if (!found) return null
  if (found.selfClosing) return ''

  const tagTokenRe = new RegExp(`<(\\/?)${found.tag}\\b(?:"[^"]*"|'[^']*'|[^>"'])*(\\/?)\\s*>`, 'gi')
  tagTokenRe.lastIndex = found.contentStart
  let depth = 1
  let match
  while ((match = tagTokenRe.exec(fragment)) !== null) {
    const isClose = match[1] === '/'
    const isSelf = match[2] === '/'
    if (isClose) {
      depth -= 1
      if (depth === 0) {
        return fragment.slice(found.contentStart, match.index)
      }
    } else if (!isSelf) {
      depth += 1
    }
  }
  return null
}

const extractVisibleText = (fragment) =>
  decodeHtmlEntities(
    fragment
      .replace(/<svg\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()

const INTERNAL_HOST_SET = new Set([
  'www.medwish.com',
  'medwish.com',
  'mx.medwish.com',
  'mx.medwish.test',
  'test.medwish.com',
  'localhost',
  '127.0.0.1',
])

const isUnmigratedSolutionHref = (href, extraInternalHost = null) => {
  const trimmed = String(href || '').trim()
  if (!trimmed) return false
  const isAbs = /^https?:\/\//i.test(trimmed)
  const isRel = trimmed.startsWith('/') && !trimmed.startsWith('//')
  if (!isAbs && !isRel) return false
  let parsed
  try {
    parsed = isAbs ? new URL(trimmed) : new URL(trimmed, 'https://www.medwish.com')
  } catch {
    return false
  }
  if (isAbs) {
    const host = parsed.hostname.toLowerCase()
    const extra = extraInternalHost ? String(extraInternalHost).toLowerCase().replace(/:\d+$/, '') : null
    if (!INTERNAL_HOST_SET.has(host) && host !== extra) {
      return false
    }
  }
  const logical = parsed.pathname.replace(/^\/mx(?=\/|$)/i, '') || '/'
  return /^\/solution(?:\/|$)/i.test(logical)
}

/**
 * 严格核验首页 SSR HTML 实际渲染元素、区域内按钮文案与 Head 唯一性
 */
const assertHomeSsrMarkup = (html, expected, label) => {
  const headClean = extractCleanHead(html)
  assert.ok(headClean !== null, `${label}: missing real <head>`)

  // 1. 真实 <head> 中的 <title> 与唯一 <link rel="canonical">
  const titleMatch = headClean.match(/<title\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/title>/i)
  const actualTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]).trim() : ''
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

  // 4. 广告区域真实 <img> 严格唯一（不得展示第 2 项广告图片）与目标链接
  if (expected.adImg) {
    const adBoxHtml = extractElementInnerHtmlByTestId(visibleBody, 'home-top-ad')
    assert.ok(adBoxHtml !== null, `${label}: missing container data-testid="home-top-ad"`)
    const adImgs = collectVisibleTags(adBoxHtml).filter((t) => t.tag === 'img')
    assert.equal(adImgs.length, 1, `${label}: home-top-ad must render strictly 1 ad <img> (found ${adImgs.length})`)
    const adImg = adImgs[0]
    assert.equal(adImg.attrs['data-testid'], 'home-top-ad-img', `${label}: ad <img> data-testid`)
    assert.equal(adImg.attrs.src, expected.adImg, `${label}: ad <img> src`)
    assert.ok(Number(adImg.attrs.width) > 0 && Number(adImg.attrs.height) > 0, `${label}: ad <img> must reserve width & height`)
    if (expected.device === "pc") {
      assert.equal(Number(adImg.attrs.width), 240, label + ": legacy desktop ad width")
      assert.equal(Number(adImg.attrs.height), 335, label + ": legacy desktop ad height")
    }
    if (expected.forbiddenAdImg) {
      const leakedSecondAd = tags.find((t) => t.tag === 'img' && t.attrs.src === expected.forbiddenAdImg)
      assert.equal(leakedSecondAd, undefined, `${label}: forbidden 2nd ad <img> (${expected.forbiddenAdImg}) must not be rendered`)
    }
    if (expected.adHref) {
      const adLink = collectVisibleTags(adBoxHtml).find((t) => t.tag === 'a' && t.attrs['data-testid'] === 'home-top-ad-link')
      assert.ok(adLink, `${label}: missing real <a data-testid="home-top-ad-link">`)
      assert.equal(adLink.attrs.href, expected.adHref, `${label}: ad <a> href (preserving query+hash)`)
    }
  }

  // 5. 首页快捷入口区域：真实 <nav> 内 4 个按钮及可见文案非空准确
  const quickHtml = extractElementInnerHtmlByTestId(visibleBody, 'home-quick-entries', 'nav')
  assert.ok(quickHtml !== null, `${label}: missing real <nav data-testid="home-quick-entries">`)
  for (const [key, expectedText] of [
    ['home-quick-financial', 'Financial Service'],
    ['home-quick-city-partner', 'City Partner'],
    ['home-quick-ar-showroom', 'AR Showroom'],
    ['home-quick-live', 'Live'],
  ]) {
    const btnHtml = extractElementInnerHtmlByTestId(quickHtml, key, 'button')
    assert.ok(btnHtml !== null, `${label}: missing quick-entry <button data-testid="${key}">`)
    const icons = collectVisibleTags(btnHtml).filter((t) => t.tag === 'img')
    assert.equal(icons.length, 1, label + ": quick-entry button " + key + " requires one legacy image")
    assert.ok(icons[0].attrs.src, label + ": quick-entry icon " + key + " requires src")
    const btnText = extractVisibleText(btnHtml)
    assert.ok(btnText.includes(expectedText), `${label}: quick-entry button ${key} text must include "${expectedText}" (got "${btnText}")`)
  }

  // 6. PC/H5 专属容器与首页商品分类按钮（检查真实区域内按钮文案非空准确）
  if (expected.device === 'pc') {
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-top-pc'), `${label}: missing home-top-pc`)
    const sidebarHtml = extractElementInnerHtmlByTestId(visibleBody, 'home-category-sidebar', 'aside')
    assert.ok(sidebarHtml !== null, `${label}: missing real <aside data-testid="home-category-sidebar">`)
    const catBtnHtml = extractElementInnerHtmlByTestId(sidebarHtml, 'home-cat-l1-101', 'button')
    assert.ok(catBtnHtml !== null, `${label}: missing real <button data-testid="home-cat-l1-101"> in sidebar`)
    const catText = extractVisibleText(catBtnHtml)
    const expectedCatLabel = expected.catLabel ?? 'Hospital Furniture'
    assert.ok(catText.includes(expectedCatLabel), `${label}: category button text must include "${expectedCatLabel}" (got "${catText}")`)
  } else {
    assert.ok(tags.some((t) => t.attrs['data-testid'] === 'home-top-h5'), `${label}: missing home-top-h5`)
  }

  // 7. 切站卡真实 <a> 与 href
  const switchCard = tags.find((t) => t.tag === 'a' && t.attrs['data-testid'] === 'home-site-switch-card')
  assert.ok(switchCard, `${label}: missing real <a data-testid="home-site-switch-card">`)
  assert.equal(switchCard.attrs.href, expected.switchHref, `${label}: site-switch-card href`)

  // 8. Keep the real article category destination in the public PC footer.
  // The invented homepage strip is not part of the legacy UI.
  assert.equal(tags.some((t) => t.attrs["data-testid"] === "home-article-strip"), false, label + ": unapproved homepage article strip must be absent")
  if (expected.device === "pc") {
    const footer = visibleBody.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)
    assert.ok(footer, label + ": missing public PC footer")
    const expectedArticleLabel = expected.articleLabel ?? "Hospital Projects"
    const articleButtons = [...footer[1].matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)]
    assert.ok(articleButtons.some((m) => extractVisibleText(m[1]).includes(expectedArticleLabel)), label + ' : footer article button text must include "' + expectedArticleLabel + '"')
  }

  // 9. 未迁移站内目标（含主站 /solution、MX /mx/solution、站内绝对域名 /solution 等）不得输出 <a href>；真实外链放行
  const leakedUnmigrated = tags.find(
    (t) => t.tag === 'a' && typeof t.attrs.href === 'string' && isUnmigratedSolutionHref(t.attrs.href, expected.host)
  )
  assert.equal(
    leakedUnmigrated,
    undefined,
    `${label}: unmigrated internal target (${leakedUnmigrated?.attrs.href}) must not render <a href>`
  )
}

// ---------------------------------------------------------------------------
// 轻量内存 Vue 渲染器 & SFC 编译助手（直接挂载真实 .vue 组件验证编译后事件绑定，无新增依赖）
// ---------------------------------------------------------------------------
const createMemoryDomRenderer = (vue) => {
  const toCamel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
  const makeEl = (tag) => ({
    nodeType: 1,
    tag,
    props: Object.create(null),
    dataset: Object.create(null),
    listeners: Object.create(null),
    children: [],
    parentNode: null,
    complete: false,
    naturalWidth: 100,
  })
  const removeChild = (parent, child) => {
    const idx = parent.children.indexOf(child)
    if (idx !== -1) parent.children.splice(idx, 1)
    child.parentNode = null
  }
  const renderer = vue.createRenderer({
    createElement: (tag) => makeEl(tag),
    createText: (text) => ({ nodeType: 3, text, parentNode: null }),
    createComment: (text) => ({ nodeType: 8, text, parentNode: null }),
    setText: (node, text) => { node.text = text },
    setElementText: (el, text) => { el.children = [{ nodeType: 3, text, parentNode: el }] },
    insert: (child, parent, anchor) => {
      if (child.parentNode) removeChild(child.parentNode, child)
      child.parentNode = parent
      const idx = anchor ? parent.children.indexOf(anchor) : -1
      if (idx === -1) parent.children.push(child)
      else parent.children.splice(idx, 0, child)
    },
    remove: (child) => {
      if (child.parentNode) removeChild(child.parentNode, child)
    },
    parentNode: (node) => node.parentNode,
    nextSibling: (node) => {
      if (!node.parentNode) return null
      const idx = node.parentNode.children.indexOf(node)
      return idx >= 0 ? (node.parentNode.children[idx + 1] ?? null) : null
    },
    patchProp: (el, key, _prev, next) => {
      if (key.startsWith('on') && key.length > 2) {
        const evt = key.slice(2).toLowerCase()
        if (next) el.listeners[evt] = next
        else delete el.listeners[evt]
        return
      }
      if (next == null) {
        delete el.props[key]
        if (key.startsWith('data-')) delete el.dataset[toCamel(key.slice(5))]
        return
      }
      el.props[key] = next
      if (key.startsWith('data-')) {
        el.dataset[toCamel(key.slice(5))] = String(next)
      }
    },
  })
  const findAll = (node, pred, out = []) => {
    if (!node) return out
    if (node.nodeType === 1 && pred(node)) out.push(node)
    for (const ch of node.children ?? []) findAll(ch, pred, out)
    return out
  }
  return { renderer, makeEl, findAll }
}

const compileSfcComponent = async (sfcRelPath, stubs) => {
  const sfcCompiler = require('@vue/compiler-sfc')
  const esbuild = require('esbuild')
  const absPath = resolve(process.cwd(), sfcRelPath)
  const source = readFileSync(absPath, 'utf8')
  const id = sfcRelPath.replace(/[^a-z0-9]/gi, '_')
  const { descriptor } = sfcCompiler.parse(source, { filename: absPath })
  const compiled = sfcCompiler.compileScript(descriptor, {
    id,
    inlineTemplate: true,
    templateOptions: { id, filename: absPath },
  })
  const built = await esbuild.build({
    stdin: {
      contents: compiled.content,
      resolveDir: process.cwd(),
      loader: 'ts',
      sourcefile: `${absPath}.ts`,
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    external: ['vue'],
    define: { 'import.meta.client': 'true', 'import.meta.server': 'false' },
    logLevel: 'silent',
    alias: { '~': process.cwd() },
    plugins: [{
      name: 'sfc-test-stubs',
      setup(builder) {
        builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'stub-app', namespace: 'stub' }))
        builder.onResolve({ filter: /^~\/composables\/useShopNavigation$/ }, () => ({ path: 'stub-nav', namespace: 'stub' }))
        builder.onResolve({ filter: /^~\/composables\/useSite$/ }, () => ({ path: 'stub-site', namespace: 'stub' }))
        builder.onResolve({ filter: /^~\/composables\/useSitePath$/ }, () => ({ path: 'stub-site-path', namespace: 'stub' }))
        builder.onLoad({ filter: /^stub-/, namespace: 'stub' }, (args) => ({
          contents: stubs[args.path],
          loader: 'js',
        }))
      },
    }],
  })
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, mod, mod.exports)
  return mod.exports.default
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

test('B2-01 首页首屏与接口接入：严格 DOM/文案校验、切换隔离、组件错误绑定与链接统一规则', { timeout: 90000 }, async (t) => {
  const serverEntry = resolve(process.cwd(), '.output', 'server', 'index.mjs')
  assert.ok(existsSync(serverEntry), '.output/server/index.mjs must exist. Run `pnpm build` before running tests.')

  // --- Fix D 负测：从完整正确基线分别做单项变异，确保每条断言独立生效而非全都卡在 canonical ---
  await t.test('D. 严格 DOM/文案断言单项变异负测：覆盖快捷入口、分类文案、双广告、MX /mx/solution 及真实外链放行', () => {
    const makeValidHtml = ({
      siteCode = 'main',
      title = MAIN_TITLE,
      canonical = 'https://www.medwish.com/',
      heroImg = 'http://127.0.0.1:9999/mock-img/main-pc-hero-1.svg',
      adImg = 'http://127.0.0.1:9999/mock-img/main-pc-ad-1.svg',
      adHref = '/contact-us?a=1#q',
      switchHref = '/mx/index',
      extraAdMarkup = '',
      quickMarkup = null,
      catText = 'Hospital Furniture',
      articleText = 'Hospital Projects',
      extraBodyLink = '',
      includeCanonical = true,
      includeSwitchCard = true,
    } = {}) => {
      const quick = quickMarkup ?? `<nav data-testid="home-quick-entries">
        <button data-testid="home-quick-financial"><img src="/mock-icon.png" alt="" width="48" height="48"/><span>Financial Service</span></button>
        <button data-testid="home-quick-city-partner"><img src="/mock-icon.png" alt="" width="48" height="48"/><span>City Partner</span></button>
        <button data-testid="home-quick-ar-showroom"><img src="/mock-icon.png" alt="" width="48" height="48"/><span>AR Showroom</span></button>
        <button data-testid="home-quick-live"><img src="/mock-icon.png" alt="" width="48" height="48"/><span>Live</span></button>
      </nav>`
      return `<!DOCTYPE html>
<html>
<head>
  <title>${title}</title>
  ${includeCanonical ? `<link rel="canonical" href="${canonical}">` : ''}
</head>
<body>
  <div data-testid="home-above-fold" data-site-code="${siteCode}" data-device="pc" data-banners-status="ok" data-ad-status="ok">
    <section data-testid="home-top-pc">
      <aside data-testid="home-category-sidebar">
        <button data-testid="home-cat-l1-101"><span>${catText}</span></button>
      </aside>
      <div>
        <img data-testid="home-hero-first-img" src="${heroImg}" width="830" height="388" fetchpriority="high" />
        ${quick}
      </div>
      <div>
        <div data-testid="home-top-ad">
          <a data-testid="home-top-ad-link" href="${adHref}">
            <img data-testid="home-top-ad-img" src="${adImg}" width="240" height="335" />
          </a>
          ${extraAdMarkup}
        </div>
        ${includeSwitchCard ? `<a data-testid="home-site-switch-card" href="${switchHref}">Switch</a>` : ''}
      </div>
    </section>
    <footer class="footer-box"><button>${articleText}</button></footer>
    ${extraBodyLink}
  </div>
</body>
</html>`
    }

    const mainExpected = {
      host: 'www.medwish.com',
      title: MAIN_TITLE,
      canonical: 'https://www.medwish.com/',
      siteCode: 'main',
      device: 'pc',
      heroImg: 'http://127.0.0.1:9999/mock-img/main-pc-hero-1.svg',
      adImg: 'http://127.0.0.1:9999/mock-img/main-pc-ad-1.svg',
      forbiddenAdImg: 'http://127.0.0.1:9999/mock-img/main-pc-ad-2.svg',
      adHref: '/contact-us?a=1#q',
      switchHref: '/mx/index',
    }
    const mxExpected = {
      host: 'www.medwish.com',
      title: MX_TITLE,
      canonical: 'https://www.medwish.com/mx/',
      siteCode: 'mx',
      device: 'pc',
      heroImg: 'http://127.0.0.1:9999/mock-img/mx-pc-hero-1.svg',
      adImg: 'http://127.0.0.1:9999/mock-img/mx-pc-ad-1.svg',
      forbiddenAdImg: 'http://127.0.0.1:9999/mock-img/mx-pc-ad-2.svg',
      adHref: '/mx/contact-us?a=1#q',
      switchHref: '/',
    }

    // 正确基线必须先通过
    assert.doesNotThrow(() => assertHomeSsrMarkup(makeValidHtml(), mainExpected, 'valid-main'))
    assert.doesNotThrow(() => assertHomeSsrMarkup(makeValidHtml({
      siteCode: 'mx',
      title: MX_TITLE,
      canonical: 'https://www.medwish.com/mx/',
      heroImg: mxExpected.heroImg,
      adImg: mxExpected.adImg,
      adHref: mxExpected.adHref,
      switchHref: mxExpected.switchHref,
    }), mxExpected, 'valid-mx'))

    // 1. 仅首图 src 错误
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({ heroImg: 'http://127.0.0.1:9999/mock-img/WRONG.svg' }), mainExpected, 'mut-hero-src'),
      /hero <img> src/
    )
    // 2. 保留第一张广告图同时额外输出第二张广告图
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({
        extraAdMarkup: '<img src="http://127.0.0.1:9999/mock-img/main-pc-ad-2.svg" width="240" height="335" />',
      }), mainExpected, 'mut-extra-second-ad'),
      /must render strictly 1 ad <img>/
    )
    // 3. 整块删除首页快捷入口
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({ quickMarkup: '' }), mainExpected, 'mut-no-quick-entries'),
      /missing real <nav data-testid="home-quick-entries">/
    )
    // 4. 清空商品分类按钮文案（保留 testid）
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({ catText: '   ' }), mainExpected, 'mut-empty-cat-text'),
      /category button text must include "Hospital Furniture"/
    )
    // 5. 清空文章分类按钮文案（保留 testid）
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({ articleText: '' }), mainExpected, 'mut-empty-article-text'),
      /footer article button text must include "Hospital Projects"/
    )
    assert.throws(() => assertHomeSsrMarkup(makeValidHtml({ extraBodyLink: '<section data-testid="home-article-strip">Invented strip</section>' }), mainExpected, 'mut-invented-strip'), /unapproved homepage article strip must be absent/)
    // 6. 仅缺少 canonical
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({ includeCanonical: false }), mainExpected, 'mut-no-canonical'),
      /unique <link rel="canonical">/
    )
    // 7. 仅缺少切站卡
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({ includeSwitchCard: false }), mainExpected, 'mut-no-switch'),
      /missing real <a data-testid="home-site-switch-card">/
    )
    // 8. MX 子路径页面插入未迁移的 href="/mx/solution"（必须被拦截）
    assert.throws(
      () => assertHomeSsrMarkup(makeValidHtml({
        siteCode: 'mx',
        title: MX_TITLE,
        canonical: 'https://www.medwish.com/mx/',
        heroImg: mxExpected.heroImg,
        adImg: mxExpected.adImg,
        adHref: mxExpected.adHref,
        switchHref: mxExpected.switchHref,
        extraBodyLink: '<a href="/mx/solution">Leaked MX Solution</a>',
      }), mxExpected, 'mut-mx-solution-href'),
      /unmigrated internal target \(\/mx\/solution\)/
    )
    // 9. 正照：真正外链 https://partner.example.com/solution 必须放行
    assert.doesNotThrow(
      () => assertHomeSsrMarkup(makeValidHtml({
        extraBodyLink: '<a href="https://partner.example.com/solution" target="_blank">Partner</a>',
      }), mainExpected, 'valid-external-solution')
    )
  })

  // --- Fix A1 纯函数验证：切换空窗期读取隔离 ---
  await t.test('A1. 纯函数验证（selectScopedHomeAboveFold）：切换空窗期按 (siteCode, siteId, device) 隔离读取', () => {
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

    assert.deepEqual(selectScopedHomeAboveFold(mainPcData, { siteCode: 'main', siteId: 0, device: 'pc' }), mainPcData)
    const pendingMx = selectScopedHomeAboveFold(mainPcData, { siteCode: 'mx', siteId: 1, device: 'pc' })
    assert.equal(pendingMx.siteCode, 'mx')
    assert.equal(pendingMx.siteId, 1)
    assert.deepEqual(pendingMx.banners, [])
    assert.equal(pendingMx.advertisement, null)
    assert.equal(pendingMx.bannersStatus, 'empty')
    assert.deepEqual(selectScopedHomeAboveFold(mxPcData, { siteCode: 'mx', siteId: 1, device: 'pc' }), mxPcData)
    const pendingH5 = selectScopedHomeAboveFold(mainPcData, { siteCode: 'main', siteId: 0, device: 'mobile' })
    assert.equal(pendingH5.device, 'mobile')
    assert.deepEqual(pendingH5.banners, [])
    assert.equal(pendingH5.advertisement, null)
    assert.deepEqual(selectScopedHomeAboveFold(mainH5Data, { siteCode: 'main', siteId: 0, device: 'mobile' }), mainH5Data)
    assert.deepEqual(selectScopedHomeAboveFold(mainPcData, { siteCode: 'main', siteId: 0, device: 'mobile' }).banners, [])
  })

  // --- Fix A2 真实 composable 切换与迟到响应对照 ---
  await t.test('A2. 真实 useHomeAboveFold 切换与迟到响应对照：main PC -> mx PC -> main PC 迟到不覆盖 + PC -> H5', async () => {
    const vue = require('vue')
    const esbuild = require('esbuild')
    const siteRef = vue.ref({ siteCode: 'main', siteId: 0 })
    const isPcRef = vue.ref(true)
    const pendingQueue = []
    const cacheByKey = new Map()

    const mockApiClient = {
      get: (_url, opts = {}) => new Promise((resolveReq, rejectReq) => {
        const entry = {
          query: opts.query || {},
          timeout: opts.timeout,
          signal: opts.signal,
          aborted: false,
          resolve: (data) => resolveReq({ code: 200, data }),
          reject: rejectReq,
        }
        if (opts.signal) {
          opts.signal.addEventListener('abort', () => { entry.aborted = true })
        }
        pendingQueue.push(entry)
      }),
    }

    globalThis.__B2_A2_HARNESS__ = {
      useSite: () => ({ site: siteRef }),
      useDevice: () => ({ isPc: isPcRef }),
      useNuxtApp: () => ({ $api: mockApiClient }),
      // 模拟 Nuxt useAsyncData 响应式 key 行为：key 切换且无缓存时，data.value 仍保留旧 key 数据直到新 handler resolve
      useAsyncData: (keyGetter, handler, opts = {}) => {
        const data = vue.ref(opts.default ? opts.default() : null)
        const pending = vue.ref(false)
        const execute = async () => {
          const k = typeof keyGetter === 'function' ? keyGetter() : keyGetter
          if (cacheByKey.has(k)) {
            data.value = cacheByKey.get(k)
            return
          }
          pending.value = true
          const res = await handler()
          // 仅按 handler 返回值写入当前 key（复现 Nuxt 写回）
          cacheByKey.set(k, res)
          if ((typeof keyGetter === 'function' ? keyGetter() : keyGetter) === k) {
            data.value = res
          }
          pending.value = false
        }
        vue.watch(
          () => (typeof keyGetter === 'function' ? keyGetter() : keyGetter),
          () => { void execute() }
        )
        const initialPromise = execute()
        return { data, pending, refresh: execute, then: (r, j) => initialPromise.then(r, j) }
      },
    }

    const built = await esbuild.build({
      entryPoints: [resolve(process.cwd(), 'composables/useHomeAboveFold.ts')],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      external: ['vue'],
      define: { 'import.meta.client': 'true', 'import.meta.server': 'false' },
      logLevel: 'silent',
      alias: { '~': process.cwd() },
      plugins: [{
        name: 'a2-stubs',
        setup(builder) {
          builder.onResolve({ filter: /^#app$/ }, () => ({ path: 'a2-app', namespace: 'stub' }))
          builder.onResolve({ filter: /^~\/composables\/useSite$/ }, () => ({ path: 'a2-site', namespace: 'stub' }))
          builder.onResolve({ filter: /^~\/composables\/useDevice$/ }, () => ({ path: 'a2-device', namespace: 'stub' }))
          builder.onLoad({ filter: /^a2-app$/, namespace: 'stub' }, () => ({
            contents: 'export const useAsyncData = (...a) => globalThis.__B2_A2_HARNESS__.useAsyncData(...a); export const useNuxtApp = () => globalThis.__B2_A2_HARNESS__.useNuxtApp();',
            loader: 'js',
          }))
          builder.onLoad({ filter: /^a2-site$/, namespace: 'stub' }, () => ({
            contents: 'export const useSite = () => globalThis.__B2_A2_HARNESS__.useSite();',
            loader: 'js',
          }))
          builder.onLoad({ filter: /^a2-device$/, namespace: 'stub' }, () => ({
            contents: 'export const useDevice = () => globalThis.__B2_A2_HARNESS__.useDevice();',
            loader: 'js',
          }))
        },
      }],
    })
    const mod = { exports: {} }
    new Function('require', 'module', 'exports', built.outputFiles[0].text)(require, mod, mod.exports)
    const { useHomeAboveFold } = mod.exports

    const state = useHomeAboveFold()
    // 1) 初始 Main PC 两请求发出并完成
    assert.equal(pendingQueue.length, 2)
    assert.ok(pendingQueue.slice(0, 2).every(entry => entry.timeout === 60000), 'client banner requests use the global 60s deadline')
    pendingQueue[0].resolve([{ id: 'm1', imgUrl: '/main-pc.svg', url: '/about-medwish' }])
    pendingQueue[1].resolve([{ id: 'ma1', imgUrl: '/main-pc-ad.svg', url: '/contact-us' }])
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(state.banners.value[0]?.imgUrl, '/main-pc.svg')
    assert.equal(state.advertisement.value?.imgUrl, '/main-pc-ad.svg')

    // 2) 切换至 MX PC，暂缓 MX 响应：立即清空旧 Main PC 图与广告
    siteRef.value = { siteCode: 'mx', siteId: 1 }
    await vue.nextTick()
    assert.equal(state.banners.value.length, 0, 'switching to MX PC must immediately clear stale Main PC banners')
    assert.equal(state.advertisement.value, null, 'switching to MX PC must immediately clear stale Main PC ad')
    assert.equal(pendingQueue.length, 4)
    const mxReq1 = pendingQueue[2]
    const mxReq2 = pendingQueue[3]

    // 3) 快速切回 Main PC，随后放行迟到的 MX 响应：旧 MX 请求被 abort 且绝不覆盖 Main PC
    siteRef.value = { siteCode: 'main', siteId: 0 }
    await vue.nextTick()
    assert.equal(state.banners.value[0]?.imgUrl, '/main-pc.svg')
    mxReq1.resolve([{ id: 'x1', imgUrl: '/mx-late.svg', url: '/about-medwish' }])
    mxReq2.resolve([{ id: 'xa1', imgUrl: '/mx-late-ad.svg', url: '/contact-us' }])
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(state.banners.value[0]?.imgUrl, '/main-pc.svg', 'late MX response must not overwrite Main PC')
    assert.equal(state.advertisement.value?.imgUrl, '/main-pc-ad.svg')

    // 4) Main PC -> Main H5，暂缓 H5 响应：立即清空 PC 图，响应到达后展示 H5
    isPcRef.value = false
    await vue.nextTick()
    assert.equal(state.banners.value.length, 0, 'switching PC -> H5 must immediately clear stale PC banners')
    assert.equal(state.advertisement.value, null)
    const h5Reqs = pendingQueue.slice(-2)
    h5Reqs[0].resolve([{ id: 'mh1', imgUrl: '/main-h5.svg', url: '/about-medwish' }])
    h5Reqs[1].resolve([{ id: 'mha1', imgUrl: '/main-h5-ad.svg', url: '/contact-us' }])
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(state.banners.value[0]?.imgUrl, '/main-h5.svg')
    assert.equal(state.advertisement.value?.imgUrl, '/main-h5-ad.svg')
    delete globalThis.__B2_A2_HARNESS__
  })

  // --- Fix A/B2 真实编译组件验证：HomeTopAd 两个模板分支旧图迟到 @error 不得隐藏新图 C，C 失败降级，D 恢复 ---
  await t.test('A(R2). 真实编译 HomeTopAd.vue 组件两分支：旧图 B 迟到报错保留新图 C、C 自身失败降级、D 自动恢复', async () => {
    const vue = require('vue')
    const navCalls = []
    const deferCalls = []
    globalThis.__B2_TOP_AD_TEST__ = {
      navigateTo: (target) => { navCalls.push(target) },
      navigateOrDefer: (target, feature) => { deferCalls.push({ target, feature }) },
      openExternal: () => {},
      openSiteEntry: () => {},
      site: vue.ref({ siteCode: 'main', siteId: 0, basePath: '' }),
      requestContext: vue.ref({ requestBasePath: '', requestHost: 'www.medwish.com' }),
      sitePath: (p) => p,
    }
    const HomeTopAdComp = await compileSfcComponent('components/home/HomeTopAd.vue', {
      'stub-app': 'export const navigateTo = (t) => globalThis.__B2_TOP_AD_TEST__.navigateTo(t);',
      'stub-nav': 'export const useShopNavigation = () => ({ navigateOrDefer: globalThis.__B2_TOP_AD_TEST__.navigateOrDefer, openExternal: globalThis.__B2_TOP_AD_TEST__.openExternal, openSiteEntry: globalThis.__B2_TOP_AD_TEST__.openSiteEntry });',
      'stub-site': 'export const useSite = () => ({ site: globalThis.__B2_TOP_AD_TEST__.site, requestContext: globalThis.__B2_TOP_AD_TEST__.requestContext });',
      'stub-site-path': 'export const resolveSitePath = (base, input) => { const p = input.startsWith("/") ? input : "/" + input; if (!base || p === "/mx" || p.startsWith("/mx/")) return p; return base + p; }; export const useSitePath = () => ({ sitePath: globalThis.__B2_TOP_AD_TEST__.sitePath });',
    })

    for (const [branchLabel, adUrl] of [
      ['migrated-link-branch', '/contact-us?a=1&a=2#hello%20there'],
      ['deferred-div-branch', '/solution'],
    ]) {
      const { renderer, makeEl, findAll } = createMemoryDomRenderer(vue)
      const adRef = vue.ref({ id: 'same-ad-id', imgUrl: '/mock-img/ad-B.svg', url: adUrl, alt: 'Ad B' })
      const Wrapper = vue.defineComponent({
        setup() {
          return () => vue.h(HomeTopAdComp, { advertisement: adRef.value, status: 'ok', isPc: true })
        },
      })
      const container = makeEl('div')
      const app = renderer.createApp(Wrapper)
      app.mount(container)
      await vue.nextTick()

      // Step 1: 展示旧图 B，保存旧 <img> 节点及其真实绑定 error 回调
      const imgsB = findAll(container, (el) => el.tag === 'img' && el.props['data-testid'] === 'home-top-ad-img')
      assert.equal(imgsB.length, 1, `${branchLabel}: initial B img must render`)
      const oldImgB = imgsB[0]
      const oldOnErrorB = oldImgB.listeners.error
      assert.equal(typeof oldOnErrorB, 'function', `${branchLabel}: B img must have @error listener`)
      assert.equal(oldImgB.dataset.materialKey, 'same-ad-id::/mock-img/ad-B.svg')

      // Step 2: 保持同 ID 不变，切换为新图 C
      adRef.value = { id: 'same-ad-id', imgUrl: '/mock-img/ad-C.svg', url: adUrl, alt: 'Ad C' }
      await vue.nextTick()
      const imgsC = findAll(container, (el) => el.tag === 'img' && el.props['data-testid'] === 'home-top-ad-img')
      assert.equal(imgsC.length, 1, `${branchLabel}: C img must render after update`)
      assert.equal(imgsC[0].props.src, '/mock-img/ad-C.svg')

      // Step 3: 触发旧节点 B 的迟到 error 事件 -> C 必须保留（绝不被隐藏！）
      oldOnErrorB({ currentTarget: oldImgB })
      await vue.nextTick()
      const imgsAfterLateB = findAll(container, (el) => el.tag === 'img' && el.props['data-testid'] === 'home-top-ad-img')
      assert.equal(imgsAfterLateB.length, 1, `${branchLabel}: C must stay visible after late error from old node B`)
      assert.equal(imgsAfterLateB[0].props.src, '/mock-img/ad-C.svg')

      // 缺少 dataset.materialKey 的事件也不得回退读 currentMaterialKey
      imgsAfterLateB[0].listeners.error({ currentTarget: { dataset: {} } })
      await vue.nextTick()
      assert.equal(findAll(container, (el) => el.tag === 'img' && el.props['data-testid'] === 'home-top-ad-img').length, 1)

      // Step 4: 新图 C 自身触发 error -> 正确降级为 fallback
      const imgC = imgsAfterLateB[0]
      imgC.listeners.error({ currentTarget: imgC })
      await vue.nextTick()
      assert.equal(findAll(container, (el) => el.tag === 'img' && el.props['data-testid'] === 'home-top-ad-img').length, 0, `${branchLabel}: C must degrade on own error`)
      assert.equal(findAll(container, (el) => el.props['data-testid'] === 'home-top-ad-fallback').length, 1, `${branchLabel}: fallback must appear`)

      // Step 5: 更换为有效新图 D（仍同 ID） -> 自动恢复展示
      adRef.value = { id: 'same-ad-id', imgUrl: '/mock-img/ad-D.svg', url: adUrl, alt: 'Ad D' }
      await vue.nextTick()
      const imgsD = findAll(container, (el) => el.tag === 'img' && el.props['data-testid'] === 'home-top-ad-img')
      assert.equal(imgsD.length, 1, `${branchLabel}: D must automatically recover`)
      assert.equal(imgsD[0].props.src, '/mock-img/ad-D.svg')

      // 顺带验证已迁移分支点击时传给 navigateTo 的是完整字符串（保留重复 query 与单次编码 hash）
      if (branchLabel === 'migrated-link-branch') {
        navCalls.length = 0
        const linkEl = findAll(container, (el) => el.props['data-testid'] === 'home-top-ad-link')[0]
        linkEl.listeners.click({ preventDefault: () => {} })
        assert.equal(navCalls[0], '/contact-us?a=1&a=2#hello%20there')
      }

      app.unmount()
    }
    delete globalThis.__B2_TOP_AD_TEST__
  })

  // --- Fix B/C 单元测试：统一链接解析 + 真实 Vue Router resolve 验证重复 query 与已编码 hash ---
  await t.test('B/C. 统一首页链接解析与 Vue Router resolve：重复 query、已编码 hash、未迁移 /solution、外链 pagePlusImage 与年卡', async () => {
    const esbuild = require('esbuild')
    const { createRouter, createMemoryHistory } = require('vue-router')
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

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: {} },
        { path: '/contact-us', component: {} },
        { path: '/mx', component: {} },
        { path: '/mx/contact-us', component: {} },
      ],
    })

    const mainCtx = { siteCode: 'main', requestBasePath: '', requestHost: 'www.medwish.com', sitePath: (p) => p }
    const mxPathCtx = { siteCode: 'mx', requestBasePath: '/mx', requestHost: 'www.medwish.com', sitePath: (p) => (p.startsWith('/mx') ? p : `/mx${p}`) }
    const mxHostCtx = { siteCode: 'mx', requestBasePath: '', requestHost: 'mx.medwish.test', sitePath: (p) => p }

    // 1. 重复同名查询参数 /contact-us?a=1&a=2#q 在三入口经 Vue Router resolve 均完整保留顺序与值
    for (const [label, ctx, expectedHref, expectedFullPath] of [
      ['main', mainCtx, '/contact-us?a=1&a=2#q', '/contact-us?a=1&a=2#q'],
      ['mx-path', mxPathCtx, '/mx/contact-us?a=1&a=2#q', '/mx/contact-us?a=1&a=2#q'],
      ['mx-host', mxHostCtx, '/contact-us?a=1&a=2#q', '/mx/contact-us?a=1&a=2#q'],
    ]) {
      const r = resolveHomeLinkTarget('/contact-us?a=1&a=2#q', ctx)
      assert.equal(r.kind, 'internal', label)
      assert.equal(r.href, expectedHref, `${label} public href`)
      assert.equal(r.to, expectedFullPath, `${label} SPA to`)
      const resolvedRoute = router.resolve(r.to)
      assert.equal(resolvedRoute.fullPath, expectedFullPath, `${label} vue-router fullPath`)
      assert.deepEqual(resolvedRoute.query.a, ['1', '2'], `${label} duplicate query values & order`)
      assert.equal(resolvedRoute.hash, '#q', `${label} hash`)
    }

    // 2. 已百分号编码锚点 /contact-us?a=1#hello%20there 在三入口经 Vue Router resolve 不得二次编码为 %2520
    for (const [label, ctx, expectedHref, expectedFullPath] of [
      ['main', mainCtx, '/contact-us?a=1#hello%20there', '/contact-us?a=1#hello%20there'],
      ['mx-path', mxPathCtx, '/mx/contact-us?a=1#hello%20there', '/mx/contact-us?a=1#hello%20there'],
      ['mx-host', mxHostCtx, '/contact-us?a=1#hello%20there', '/mx/contact-us?a=1#hello%20there'],
    ]) {
      const r = resolveHomeLinkTarget('/contact-us?a=1#hello%20there', ctx)
      assert.equal(r.kind, 'internal', label)
      assert.equal(r.href, expectedHref, `${label} public href`)
      assert.equal(r.to, expectedFullPath, `${label} SPA to`)
      const resolvedRoute = router.resolve(r.to)
      assert.equal(resolvedRoute.fullPath, expectedFullPath, `${label} vue-router fullPath (single-encoded hash)`)
      assert.equal(resolvedRoute.hash, '#hello there', `${label} decoded vue-router hash (no double-encoding)`)
    }

    // 3. 相对与绝对 /solution 均识别为未迁移 deferred，且不输出 href
    const relSol = resolveHomeLinkTarget('/solution', mainCtx)
    assert.equal(relSol.kind, 'deferred')
    assert.equal(relSol.href, undefined)
    const absSol = resolveHomeLinkTarget('https://www.medwish.com/solution?tab=1#top', mainCtx)
    assert.equal(absSol.kind, 'deferred')
    assert.equal(absSol.href, undefined)
    assert.deepEqual(absSol.query, { tab: '1' })

    // 4. 真实外链带已有 query 与 #hash 时，pagePlusImage 正确编码并置于 #hash 之前
    const ext = resolveHomeLinkTarget('https://partner.example.com/promo?foo=1#sec', {
      ...mainCtx,
      pagePlusImage: 'hero img&2',
    })
    assert.equal(ext.kind, 'external')
    assert.equal(ext.href, 'https://partner.example.com/promo?foo=1&pagePlusImage=hero+img%262#sec')

    // 5. 年卡走延后提示，不输出直达 href，不绕过登录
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

  await t.test('3 入口 × PC/H5 六格：真实 DOM/文案/Head 校验 + 4 接口计数与并行重叠证明', async (st) => {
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
      const forbiddenAdImg = `${imgOrigin}/mock-img/${c.siteCode}-${c.device}-ad-2.svg`
      assertHomeSsrMarkup(res.body, {
        host: c.host,
        title: c.title,
        canonical: c.canonical,
        siteCode: c.siteCode,
        device: c.device,
        heroImg,
        adImg,
        forbiddenAdImg,
        adHref: c.adHref,
        switchHref: c.switchHref,
      }, c.label)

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

      assert.ok(res.body.includes(`home-above-fold-${c.siteCode}-${c.device}`), `${c.label} SSR payload key`)
    }
    st.diagnostic(`B2-01-R2 6-cell SSR timings (35ms mock delay): ${timings.join(', ')}`)
  })

  await t.test('广告严格取原始第 1 项：首项空图次项有效时必须降级为 empty，不拿第 2 项补位', async () => {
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

  await t.test('慢响应超时预算：后端超过 2800ms 预算时可取消并优雅降级（不拖满全局 60s）', async (st) => {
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
    st.diagnostic(`B2-01-R2 slow-backend SSR degradation elapsed=${elapsedMs}ms`)
  })

  await t.test('别名路由 /index 与 /mx/index 同样命中新版首屏且无旧占位卡', async () => {
    mockApi.setMode('normal')
    mockApi.setDelay(10)
    const imgOrigin = `http://127.0.0.1:${mockApi.port}`
    const mainAlias = await httpRequest(server.port, '/index', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(mainAlias.status, 200)
    assertHomeSsrMarkup(mainAlias.body, {
      host: 'www.medwish.com',
      title: MAIN_TITLE,
      canonical: 'https://www.medwish.com/',
      siteCode: 'main',
      device: 'pc',
      heroImg: `${imgOrigin}/mock-img/main-pc-hero-1.svg`,
      adImg: `${imgOrigin}/mock-img/main-pc-ad-1.svg`,
      forbiddenAdImg: `${imgOrigin}/mock-img/main-pc-ad-2.svg`,
      adHref: '/contact-us?a=1#q',
      switchHref: '/mx/index',
    }, '/index alias')

    const mxAlias = await httpRequest(server.port, '/mx/index', { host: 'www.medwish.com', 'user-agent': PC_UA })
    assert.equal(mxAlias.status, 200)
    assertHomeSsrMarkup(mxAlias.body, {
      host: 'www.medwish.com',
      title: MX_TITLE,
      canonical: 'https://www.medwish.com/mx/',
      siteCode: 'mx',
      device: 'pc',
      heroImg: `${imgOrigin}/mock-img/mx-pc-hero-1.svg`,
      adImg: `${imgOrigin}/mock-img/mx-pc-ad-1.svg`,
      forbiddenAdImg: `${imgOrigin}/mock-img/mx-pc-ad-2.svg`,
      adHref: '/mx/contact-us?a=1#q',
      switchHref: '/',
    }, '/mx/index alias')
  })
})
