import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { classifyHybridRequest } from '../config/hybrid-routing.mjs'
import {
  blogOwns,
  extractRawBlogId,
  isLegacyBlogRequest,
  isValidBlogSlugPath,
  parseBlogSlugInventory
} from '../config/blog-routing.mjs'
import { createHybridGateway } from '../scripts/hybrid-local-gateway.mjs'
import { renderHybridNginx } from '../scripts/render-hybrid-nginx.mjs'
import { httpRequest, startNitroServer } from './helpers/http.mjs'
import {
  assertSameDocumentSpa,
  captureSpaBaseline,
  findChrome,
  getSettledHeadSnapshot,
  launchBrowserSession,
  withHostProxy
} from './helpers/cdp-browser.mjs'
import { assertHeadContract, normalizeBrowserSnapshot } from './helpers/head-contract.mjs'
import { buildExpectedHead } from './helpers/head-fixtures.mjs'

const host = 'www.medwish.com'
const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
const h5 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const categoryPaths = ['/medical-imaging', '/medical-imaging/ultrasound-system']
const blogSlugs = {
  '/blog/medical-news': { kind: 'category', id: '12' },
  '/blog/ultrasound-buying-guide': { kind: 'article', id: '305' },
  '/blog/clinical-report-306': '',
  '/blog/private-inventory-sentinel-999': { kind: 'article', id: '999' }
}

test('HYBRID-05 local nuxt dev enables blog while production remains opt-in and server-private', async () => {
  const require = createRequire(import.meta.url)
  const nuxtRequire = createRequire(require.resolve('nuxt/package.json'))
  const { loadNuxtConfig } = await import(pathToFileURL(nuxtRequire.resolve('@nuxt/kit')).href)
  const keys = [
    'NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED',
    'NUXT_PUBLIC_BLOG_ENABLED',
    'NUXT_BLOG_ALLOW_DYNAMIC_LOOKUP',
    'NUXT_BLOG_SLUG_FILE'
  ]
  const previous = keys.map(k => process.env[k])
  const setFlags = (vals) => {
    for (const [i, k] of keys.entries()) {
      if (vals[i] === undefined) delete process.env[k]
      else process.env[k] = vals[i]
    }
  }
  try {
    setFlags([undefined, undefined, undefined, undefined])
    const devCfg = await loadNuxtConfig({ cwd: process.cwd(), envName: 'development', dotenv: false, globalRc: false, overrides: { dev: true } })
    assert.equal(devCfg.runtimeConfig.public.blogEnabled, true)
    assert.equal(devCfg.runtimeConfig.blogAllowDynamicLookup, true)
    assert.equal(devCfg.runtimeConfig.blogSlugFile, '')
    assert.equal('blogSlugFile' in devCfg.runtimeConfig.public, false, 'blog slug inventory must stay server-private')

    const prodCfg = await loadNuxtConfig({ cwd: process.cwd(), envName: 'production', dotenv: false, globalRc: false, overrides: { dev: false } })
    assert.equal(prodCfg.runtimeConfig.public.blogEnabled, false)
    assert.equal(prodCfg.runtimeConfig.blogAllowDynamicLookup, false)

    setFlags(['true', 'true', 'false', '/tmp/blog-slugs.json'])
    const enabledProd = await loadNuxtConfig({ cwd: process.cwd(), envName: 'production', dotenv: false, globalRc: false, overrides: { dev: false } })
    assert.equal(enabledProd.runtimeConfig.public.blogEnabled, true)
    assert.equal(enabledProd.runtimeConfig.blogSlugFile, '/tmp/blog-slugs.json')
    assert.equal(enabledProd.runtimeConfig.blogAllowDynamicLookup, false)
  } finally {
    setFlags(previous)
  }
})

function parseNginxMaps(conf) {
  const maps = new Map()
  const blockRe = /map\s+([^\s{]+)\s+\$(\w+)\s*\{([\s\S]*?)\n\s*\}/g
  for (const m of conf.matchAll(blockRe)) {
    const [, inputExpr, varName, body] = m
    let defaultVal = ''
    const exact = new Map()
    const regexes = []
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      if (line.startsWith('default ')) {
        defaultVal = line.slice('default '.length, -1).trim()
        continue
      }
      const quoted = line.match(/^"((?:\\.|[^"\\])*)"\s+([^;]+);$/)
      if (quoted) {
        const key = quoted[1].replace(/\\(.)/g, '$1')
        const val = quoted[2].trim()
        if (key.startsWith('~*')) regexes.push({ re: new RegExp(key.slice(2), 'i'), val })
        else if (key.startsWith('~')) regexes.push({ re: new RegExp(key.slice(1)), val })
        else exact.set(key, val)
        continue
      }
      const bare = line.match(/^(\S+)\s+([^;]+);$/)
      if (bare) exact.set(bare[1], bare[2].trim())
    }
    maps.set(varName, { inputExpr, defaultVal, exact, regexes })
  }
  return maps
}

function evalNginxMap(maps, varName, vars) {
  const def = maps.get(varName)
  if (!def) throw new Error('Missing Nginx map: ' + varName)
  const expand = expr => expr.replace(/^"|"$/g, '').replace(/\$(\w+)/g, (_, k) => vars[k] ?? '')
  const input = expand(def.inputExpr)
  if (def.exact.has(input)) return expand(def.exact.get(input))
  for (const { re, val } of def.regexes) {
    if (re.test(input)) return expand(val)
  }
  return expand(def.defaultVal)
}

function evaluateRenderedNginxRequest(maps, target) {
  const qIndex = target.indexOf('?')
  const rawPath = qIndex < 0 ? target : target.slice(0, qIndex)
  const args = qIndex < 0 ? '' : target.slice(qIndex + 1)
  let uri
  try { uri = decodeURIComponent(rawPath) } catch { return { status: 400 } }
  const vars = { request_uri: target, uri, args }
  vars.hybrid_raw_owner = evalNginxMap(maps, 'hybrid_raw_owner', vars)
  vars.hybrid_normal_owner = evalNginxMap(maps, 'hybrid_normal_owner', vars)
  vars.hybrid_unsafe = evalNginxMap(maps, 'hybrid_unsafe', vars)
  vars.hybrid_rollback_owner = evalNginxMap(maps, 'hybrid_rollback_owner', vars)
  if (maps.has('hybrid_catalog_owner')) {
    vars.hybrid_catalog_owner = evalNginxMap(maps, 'hybrid_catalog_owner', vars)
  }
  if (maps.has('hybrid_product_slug_owner')) {
    vars.hybrid_product_slug_owner = evalNginxMap(maps, 'hybrid_product_slug_owner', vars)
    vars.hybrid_product_encoded_path = evalNginxMap(maps, 'hybrid_product_encoded_path', vars)
    vars.hybrid_product_legacy_query = evalNginxMap(maps, 'hybrid_product_legacy_query', vars)
    vars.hybrid_product_valid_id = evalNginxMap(maps, 'hybrid_product_valid_id', vars)
    vars.hybrid_product_owner = evalNginxMap(maps, 'hybrid_product_owner', vars)
  }
  if (maps.has('hybrid_blog_slug_owner')) {
    vars.hybrid_blog_slug_owner = evalNginxMap(maps, 'hybrid_blog_slug_owner', vars)
    vars.hybrid_blog_encoded_path = evalNginxMap(maps, 'hybrid_blog_encoded_path', vars)
    vars.hybrid_blog_list_legacy_query = evalNginxMap(maps, 'hybrid_blog_list_legacy_query', vars)
    vars.hybrid_blog_detail_legacy_query = evalNginxMap(maps, 'hybrid_blog_detail_legacy_query', vars)
    vars.hybrid_blog_valid_id = evalNginxMap(maps, 'hybrid_blog_valid_id', vars)
    vars.hybrid_blog_owner = evalNginxMap(maps, 'hybrid_blog_owner', vars)
  }
  vars.hybrid_owner = evalNginxMap(maps, 'hybrid_owner', vars)
  if (vars.hybrid_unsafe === '1') return { status: 400 }
  if (vars.hybrid_raw_owner !== vars.hybrid_normal_owner) return { status: 400 }
  if (vars.hybrid_product_encoded_path === '1' || vars.hybrid_blog_encoded_path === '1') return { status: 400 }
  if (vars.hybrid_owner === 'missing') return { status: 404 }
  if (vars.hybrid_owner === 'reserved') return { status: 503 }
  return { owner: vars.hybrid_owner }
}

test('HYBRID-05 scalable slug inventory, reserved hospital-projects exclusion, and Node vs Nginx parity', () => {
  // Bulk O(1) parsing with 2,500 entries
  const bulk = Object.fromEntries(Array.from({ length: 2500 }, (_, i) => [`/blog/article-${i}`, `article:${1000 + i}`]))
  const bulkMap = parseBlogSlugInventory(bulk, { catalogCategoryPaths: categoryPaths })
  assert.equal(bulkMap.size, 2500)
  assert.deepEqual(bulkMap.get('/blog/article-2499'), { kind: 'article', idHint: '3499' })

  const slugMap = parseBlogSlugInventory(blogSlugs, { catalogCategoryPaths: categoryPaths })
  assert.deepEqual(slugMap.get('/blog/medical-news'), { kind: 'category', idHint: '12' })
  assert.deepEqual(slugMap.get('/blog/ultrasound-buying-guide'), { kind: 'article', idHint: '305' })
  assert.deepEqual(slugMap.get('/blog/clinical-report-306'), { kind: 'auto', idHint: '' })

  for (const bad of [
    ['/blog/hospital-projects-register'],
    ['/blog/hospital-projects-register-form'],
    ['/blog/hospital-projects-register/sub'],
    ['/blog'],
    ['/news/medical-news'],
    ['/medical-news'],
    ['/blog/Medical-News'],
    ['/blog/a/../b'],
    ['/blog/post.html'],
    ['/blog/dup', '/blog/dup']
  ]) {
    assert.throws(() => parseBlogSlugInventory(bad, { catalogCategoryPaths: categoryPaths }), String(bad))
  }
  assert.equal(isValidBlogSlugPath('/blog/hospital-projects-register'), false)
  assert.equal(isValidBlogSlugPath('/blog/hospital-projects-register-form'), false)
  assert.equal(isLegacyBlogRequest('/blog/hospital-projects-register'), true)

  assert.throws(() => renderHybridNginx({ blogEnabled: true }), /requires handoff/)

  const opts = {
    handoffEnabled: true,
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: true,
    productDetailSlugPaths: { '/medical-imaging/ultrasound-system/probe-71': '71' },
    blogEnabled: true,
    blogSlugPaths: blogSlugs,
    blogSlugMap: slugMap
  }
  const nginxConf = renderHybridNginx(opts)
  assert.equal((nginxConf.match(/map_hash_bucket_size 128;/g) || []).length, 1, 'emit map_hash_bucket_size once')
  assert.match(nginxConf, /map \$uri \$hybrid_blog_slug_owner/)
  assert.match(nginxConf, /location = \/__hybrid\/blog-slug/)

  const normalMaps = parseNginxMaps(nginxConf)
  const rollbackMaps = parseNginxMaps(renderHybridNginx({ ...opts, ssrEnabled: false }))

  const cases = [
    // Normal list / detail / approved slug routes -> nuxt-page
    ['/blog', 'nuxt-page'],
    ['/news', 'nuxt-page'],
    ['/blog?id=12', 'nuxt-page'],
    ['/blog?id=12&page=2&utm_source=google', 'nuxt-page'],
    ['/blog?title=ultrasound%20probe', 'nuxt-page'],
    ['/blog?id=', 'nuxt-page'],
    ['/blog-detail?id=305', 'nuxt-page'],
    ['/news-detail?id=305&utm_campaign=spring%20sale', 'nuxt-page'],
    ['/blog/medical-news', 'nuxt-page'],
    ['/blog/medical-news?page=2&utm_source=google', 'nuxt-page'],
    ['/blog/ultrasound-buying-guide', 'nuxt-page'],
    ['/blog/clinical-report-306', 'nuxt-page'],

    // Duplicate IDs -> legacy
    ['/blog-detail?id=305&id=306', 'legacy'],
    ['/blog-detail?id=305&a=1&id=306', 'legacy'],
    ['/blog-detail?id=305&id', 'legacy'],
    ['/blog?id=12&id=13', 'legacy'],
    ['/blog/medical-news?id=12&id=13', 'legacy'],

    // Encoded query params & keys -> legacy
    ['/blog-detail?id=%33%30%35', 'legacy'],
    ['/blog-detail?%69d=305', 'legacy'],
    ['/news-detail?id=%33%30%35', 'legacy'],
    ['/blog?id=%31%32', 'legacy'],
    ['/blog?%69d=12', 'legacy'],
    ['/blog/medical-news?%69d=12', 'legacy'],

    // Encoded paths crossing ownership boundary -> 400 in BOTH
    ['/%62log', '400'],
    ['/%62log-detail?id=305', '400'],
    ['/blog/%6dedical-news', '400'],

    // Missing / invalid detail IDs -> legacy
    ['/blog-detail', 'legacy'],
    ['/news-detail', 'legacy'],
    ['/blog-detail?id=', 'legacy'],
    ['/blog-detail?id=305/2', 'legacy'],
    [`/blog-detail?id=${'a'.repeat(81)}`, 'legacy'],
    ['/blog?id=12/3', 'legacy'],
    [`/blog?id=${'a'.repeat(81)}`, 'legacy'],

    // Reserved hospital-projects & unlisted slugs -> legacy
    ['/blog/hospital-projects-register', 'legacy'],
    ['/blog/hospital-projects-register-form', 'legacy'],
    ['/hospital-projects-register', 'legacy'],
    ['/blog/unlisted-article-999', 'legacy']
  ]

  for (const prefix of ['', '/mx']) {
    const legacyOwner = prefix ? 'legacy-mx-page' : 'legacy-main-page'
    for (const [path, kind] of cases) {
      const target = prefix + path
      const expected = kind === '400' ? '400' : (kind === 'legacy' ? legacyOwner : 'nuxt-page')
      const nodeRes = classifyHybridRequest({ host, target, ...opts })
      const nginxRes = evaluateRenderedNginxRequest(normalMaps, target)
      const nodeActual = nodeRes.status ? String(nodeRes.status) : nodeRes.owner
      const nginxActual = nginxRes.status ? String(nginxRes.status) : nginxRes.owner
      assert.equal(nodeActual, expected, `Node mismatch for ${target}`)
      assert.equal(nginxActual, expected, `Nginx mismatch for ${target}`)
      assert.equal(nginxActual, nodeActual, `Node vs Nginx parity failure for ${target}`)

      if (kind === 'nuxt-page') {
        // Opt-in disabled falls back to legacy
        const offNode = classifyHybridRequest({ host, target, ...opts, blogEnabled: false })
        assert.equal(offNode.owner, legacyOwner, `blogEnabled=false mismatch for ${target}`)
        // Global SSR rollback falls back to legacy in BOTH Node and Nginx
        const rbNode = classifyHybridRequest({ host, target, ...opts, ssrEnabled: false })
        const rbNginx = evaluateRenderedNginxRequest(rollbackMaps, target)
        assert.equal(rbNode.owner, legacyOwner, `Rollback Node mismatch for ${target}`)
        assert.equal(rbNginx.owner, legacyOwner, `Rollback Nginx mismatch for ${target}`)
      }
    }
  }

  assert.equal(classifyHybridRequest({ host, target: '/__hybrid/blog-slug?path=/blog/medical-news', ...opts }).owner, 'nuxt-hybrid-check')
  assert.equal(blogOwns('/blog/medical-news', { blogEnabled: true, slugMap }), true)
  assert.equal(blogOwns('/blog/hospital-projects-register', { blogEnabled: true, slugMap }), false)
  assert.equal(extractRawBlogId('/blog-detail?id=305&utm_source=x'), '305')
  assert.equal(extractRawBlogId('/blog-detail?id=%33%30%35'), '')
  assert.equal(extractRawBlogId('/blog-detail?id=305&id=306'), '')
})

test('HYBRID-05 blog API contract, XSS sanitizer, and real-only JSON-LD (real compiled TS)', async () => {
  const { build } = await import('esbuild')
  const stubPlugin = {
    name: 'nuxt-stub',
    setup(b) {
      b.onResolve({ filter: /^#app$/ }, () => ({ path: 'app', namespace: 'stub' }))
      b.onResolve({ filter: /^~\// }, async (args) => {
        const res = await b.resolve(args.path.slice(2), { kind: 'import-statement', resolveDir: process.cwd() })
        return { path: res.path }
      })
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: 'export const useRequestEvent=()=>undefined; export const useState=()=>({value:null}); export const useHead=()=>{};',
        loader: 'js'
      }))
    }
  }
  const apiBuilt = await build({
    entryPoints: ['api/shop/blog.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    plugins: [stubPlugin]
  })
  const jsonLdBuilt = await build({
    entryPoints: ['composables/useBlogJsonLd.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    plugins: [stubPlugin]
  })
  const apiLib = await import('data:text/javascript;base64,' + Buffer.from(apiBuilt.outputFiles[0].text).toString('base64'))
  const jsonLdLib = await import('data:text/javascript;base64,' + Buffer.from(jsonLdBuilt.outputFiles[0].text).toString('base64'))

  const calls = []
  const mockApi = {
    get: async (url, opts) => {
      calls.push({ url, opts })
      if (url === '/shop/pm/articleCategory/listTree') {
        return {
          code: 200,
          data: [
            {
              id: 10,
              parentId: 0,
              label: 'Industry Insights',
              langCode: 'industry-insights',
              children: [
                {
                  id: 12,
                  parentId: 10,
                  label: 'Medical News',
                  langCode: 'medical-news',
                  pageTitle: 'Medical News & Hospital Guides',
                  metaDescription: 'Latest clinical purchasing news.',
                  metaKeywords: 'medical news, hospital',
                  faq: JSON.stringify([{ attrKey: 'How often updated?', attrValue: 'Weekly.' }])
                }
              ]
            }
          ]
        }
      }
      if (url === '/shop/pm/article/getDetailByModel') {
        if (opts.query.langCode === 'clinical-report-306') return { code: 200, data: { articleId: '306' } }
        return { code: 200, data: null }
      }
      if (url === '/shop/pm/article/305') {
        return {
          code: 200,
          data: {
            articleId: '305',
            title: 'Ultrasound Buying Guide',
            langCode: 'ultrasound-buying-guide',
            articleType: '12',
            mainImgUrl: 'https://cdn.medwish.com/blog/305.jpg',
            publicationTime: '2026-11-15 09:30:00',
            aiBody: '1',
            content: '<h1>Inner Heading</h1><section><p>Real guide text</p><script>window.__blogXss=1</script><iframe src="https://evil.example"></iframe><img src="https://cdn.medwish.com/b.jpg" onerror="alert(1)"></section>',
            pageTitle: 'Ultrasound Buying Guide 2026',
            metaDescription: 'Comprehensive B2B ultrasound buyer guide.',
            metaKeywords: 'ultrasound, buying guide',
            faq: JSON.stringify([{ attrKey: 'CE required?', attrValue: 'Yes for EU hospitals.' }])
          }
        }
      }
      if (url === '/shop/pm/article/404') return { code: 200, data: null }
      if (url === '/shop/pm/article/500') throw new Error('500')
      throw new Error('unexpected ' + url)
    },
    post: async (url, body, opts) => {
      calls.push({ url, body, opts })
      return {
        code: 200,
        total: 2,
        rows: [
          {
            articleId: '305',
            title: 'Ultrasound Buying Guide',
            langCode: 'ultrasound-buying-guide',
            mainImgUrl: 'https://cdn.medwish.com/blog/305.jpg',
            publicationTime: '2026-11-15 09:30:00',
            webUrl: ''
          },
          {
            articleId: '309',
            title: 'Unsafe External Link',
            webUrl: 'javascript:alert(1)',
            publicationTime: '2026-11-10 08:00:00'
          }
        ]
      }
    }
  }

  const catRes = await apiLib.fetchBlogCategoryTree(mockApi, { timeout: 2000 })
  assert.equal(catRes.status, 'ok')
  assert.equal(apiLib.findBlogCategoryBySlug(catRes.categories, 'medical-news')?.id, '12')
  assert.equal(apiLib.findBlogCategoryById(catRes.categories, '12')?.label, 'Medical News')

  const listRes = await apiLib.fetchBlogList(mockApi, { categoryId: '12', page: 1, timeout: 2000 })
  assert.equal(listRes.status, 'ok')
  assert.equal(listRes.total, 2)
  assert.equal(listRes.items[1].webUrl, '', 'javascript: webUrl must be stripped')

  // idHint skips getDetailByModel
  const beforeDetail = calls.length
  const detailRes = await apiLib.fetchBlogDetail(mockApi, {
    idHint: '305',
    langCode: 'ultrasound-buying-guide',
    siteId: 0,
    timeout: 2000
  })
  assert.equal(detailRes.status, 'ok')
  assert.equal(calls.slice(beforeDetail).some(c => c.url === '/shop/pm/article/getDetailByModel'), false)
  assert.ok(calls.every(c => c.opts.withToken === false && c.opts.fetchOptions.retry === 0))
  assert.match(detailRes.article.contentHtml, /<h2>Inner Heading<\/h2>/)
  assert.match(detailRes.article.contentHtml, /<section><p>Real guide text<\/p>/)
  assert.doesNotMatch(detailRes.article.contentHtml, /<h1\b|<script|<iframe|onerror|__blogXss/i)

  const missingRes = await apiLib.fetchBlogDetail(mockApi, { id: '404', siteId: 0, timeout: 2000 })
  assert.equal(missingRes.status, 'missing')
  const errorRes = await apiLib.fetchBlogDetail(mockApi, { id: '500', siteId: 0, timeout: 2000 })
  assert.equal(errorRes.status, 'error')

  const detailSchema = jsonLdLib.buildBlogDetailJsonLd({
    article: detailRes.article,
    canonicalUrl: 'https://www.medwish.com/blog/ultrasound-buying-guide',
    siteCode: 'main',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name: 'Ultrasound Buying Guide', path: '' }]
  })
  const posting = detailSchema['@graph'].find(n => n['@type'] === 'BlogPosting')
  assert.equal(posting.headline, 'Ultrasound Buying Guide 2026')
  assert.equal(posting.datePublished, '2026-11-15T09:30:00.000Z')
  assert.equal(posting.image, 'https://cdn.medwish.com/blog/305.jpg')
  assert.equal('aggregateRating' in posting, false)
  assert.ok(detailSchema['@graph'].some(n => n['@type'] === 'FAQPage'))

  const listSchema = jsonLdLib.buildBlogListJsonLd({
    canonicalUrl: 'https://www.medwish.com/blog/medical-news',
    siteCode: 'main',
    title: 'Medical News & Hospital Guides',
    description: 'Latest clinical purchasing news.',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name: 'Medical News', path: '' }],
    items: listRes.items,
    faq: catRes.categories[0].children[0].faq
  })
  assert.ok(listSchema['@graph'].some(n => n['@type'] === 'CollectionPage'))
  assert.ok(listSchema['@graph'].some(n => n['@type'] === 'ItemList'))
  assert.ok(listSchema['@graph'].some(n => n['@type'] === 'FAQPage'))
})

test('HYBRID-05 runtime router registers fixed + guarded /blog slug routes only when enabled', async () => {
  const { build } = await import('esbuild')
  const compiled = await build({
    entryPoints: ['config/blog-router.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm'
  })
  const { resolveBlogRouteRecords } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
  )
  const { createRouter, createMemoryHistory } = await import('vue-router')
  const comp = {}
  const base = [
    { path: '/', name: 'index', component: comp },
    { path: '/mx', name: 'mx-index', component: comp, meta: { site: 'mx' }, alias: '/mx/index' },
    { path: '/blog', name: 'blog', component: comp },
    { path: '/mx/blog', name: 'mx-blog', component: comp, meta: { site: 'mx' } },
    { path: '/blog-detail', name: 'blog-detail', component: comp },
    { path: '/mx/blog-detail', name: 'mx-blog-detail', component: comp, meta: { site: 'mx' } }
  ]

  const offRoutes = resolveBlogRouteRecords(base, { blogEnabled: false })
  const offRouter = createRouter({ history: createMemoryHistory(), routes: offRoutes })
  for (const p of ['/blog', '/news', '/blog-detail', '/news-detail', '/mx/blog', '/blog/medical-news']) {
    assert.equal(offRouter.resolve(p).matched.length, 0, p)
  }

  const onRoutes = resolveBlogRouteRecords(base, { blogEnabled: true })
  const onRouter = createRouter({ history: createMemoryHistory(), routes: onRoutes })
  assert.equal(onRouter.resolve('/blog').name, 'blog')
  assert.equal(onRouter.resolve('/news').name, 'news')
  assert.equal(onRouter.resolve('/mx/blog').name, 'mx-blog')
  assert.equal(onRouter.resolve('/mx/news').name, 'mx-news')
  assert.equal(onRouter.resolve('/blog-detail').name, 'blog-detail')
  assert.equal(onRouter.resolve('/news-detail').name, 'news-detail')
  assert.equal(onRouter.resolve('/mx/blog-detail').name, 'mx-blog-detail')
  assert.equal(onRouter.resolve('/mx/news-detail').name, 'mx-news-detail')
  assert.equal(onRouter.resolve('/blog/medical-news').name, 'blog-slug')
  const mxSlug = onRouter.resolve('/mx/blog/ultrasound-buying-guide')
  assert.equal(mxSlug.name, 'mx-blog-slug')
  assert.equal(mxSlug.meta.site, 'mx')
  assert.equal(onRouter.resolve('/blog/UPPERCASE').matched.length, 0)
  assert.ok(onRouter.getRoutes().every(r => !r.path.includes(':pathMatch') && !r.path.includes('(.*)')))
  assert.equal(base.length, 6, 'never mutate shared generated route records')
})

const articleCategories = [
  {
    id: 10,
    parentId: 0,
    label: 'Industry Insights',
    langCode: 'industry-insights',
    children: [
      {
        id: 12,
        parentId: 10,
        label: 'Medical News',
        langCode: 'medical-news',
        pageTitle: 'Medical News & Hospital Procurement',
        metaDescription: 'Curated medical equipment industry news.',
        metaKeywords: 'medical news, hospital procurement',
        faq: JSON.stringify([{ attrKey: 'Who writes these guides?', attrValue: 'MedWish clinical procurement team.' }])
      }
    ]
  },
  { id: 3, parentId: 0, label: 'Hospital Projects', langCode: '' }
]
const envelope = data => ({ code: 200, data })

async function startBlogMock() {
  const calls = []
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null
      calls.push({
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        method: req.method,
        body,
        authorization: req.headers.authorization,
        cookie: req.headers.cookie
      })

      let result
      if (url.pathname.endsWith('/ProductTypeTree')) result = envelope([])
      else if (url.pathname.endsWith('/articleCategory/listTree')) result = envelope(articleCategories)
      else if (url.pathname.endsWith('/rates/getLatest')) result = envelope({ exchangeRate: 18.5 })
      else if (url.pathname === '/shop/pm/article/list') {
        if (String(body?.articleType) === '500') { res.writeHead(500).end(); return }
        result = {
          code: 200,
          total: 2,
          rows: [
            {
              articleId: '305',
              title: body?.title ? `Search Hit: ${body.title}` : 'Ultrasound Buying Guide 2026',
              langCode: 'ultrasound-buying-guide',
              mainImgUrl: 'https://cdn.medwish.com/blog/305.jpg',
              publicationTime: '2026-11-15 09:30:00',
              articleType: '12'
            },
            {
              articleId: '306',
              title: 'Clinical Report 306',
              langCode: 'clinical-report-306',
              mainImgUrl: 'https://cdn.medwish.com/blog/306.jpg',
              publicationTime: '2026-11-12 10:00:00',
              articleType: '12'
            }
          ]
        }
      } else if (url.pathname === '/shop/pm/article/getDetailByModel') {
        const slug = url.searchParams.get('langCode')
        if (slug === 'clinical-report-306') result = envelope({ articleId: '306' })
        else if (slug === 'ultrasound-buying-guide') result = envelope({ articleId: '305' })
        else result = envelope(null)
      } else if (url.pathname.startsWith('/shop/pm/article/')) {
        const id = url.pathname.slice('/shop/pm/article/'.length)
        if (id === '500') { res.writeHead(500).end(); return }
        if (id === '404') result = envelope(null)
        else if (id === '305' || id === '306') {
          result = envelope({
            articleId: id,
            title: id === '305' ? 'Ultrasound Buying Guide 2026' : 'Clinical Report 306',
            langCode: id === '305' ? 'ultrasound-buying-guide' : 'clinical-report-306',
            articleType: '12',
            mainImgUrl: `https://cdn.medwish.com/blog/${id}.jpg`,
            publicationTime: '2026-11-15 09:30:00',
            content: '<p>Verified hospital procurement analysis.</p><script>window.__blogXssPwn=1</script><iframe src="https://evil.example"></iframe><img src="x" onerror="alert(1)">',
            pageTitle: id === '305' ? 'Ultrasound Buying Guide 2026' : 'Clinical Report 306',
            metaDescription: 'Practical hospital equipment procurement guide.',
            metaKeywords: 'ultrasound, hospital procurement',
            faq: JSON.stringify([{ attrKey: 'Are CE specs covered?', attrValue: 'Yes, CE and FDA specs included.' }])
          })
        } else {
          result = envelope(null)
        }
      } else {
        res.writeHead(404).end()
        return
      }

      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(result))
    } catch {
      res.writeHead(500).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    port: server.address().port,
    calls,
    stop: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
}

const visible = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')

test('HYBRID-05 production Nitro six-cell SSR, file-based slug inventory, XSS, SEO/JSON-LD, 404/503 and concurrency', { timeout: 60000 }, async (t) => {
  const mock = await startBlogMock()
  const tempDir = await mkdtemp(join(tmpdir(), 'medwish-blog-slugs-'))
  const slugFile = join(tempDir, 'blog-slugs.json')
  await writeFile(slugFile, JSON.stringify(blogSlugs), 'utf8')

  let server
  t.after(async () => {
    await server?.stop()
    await mock.stop()
    await rm(tempDir, { recursive: true, force: true })
  })

  server = await startNitroServer({
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: `http://127.0.0.1:${mock.port}`,
    NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED: 'true',
    NUXT_PUBLIC_BLOG_ENABLED: 'true',
    NUXT_BLOG_SLUG_FILE: slugFile
  })

  const get = (p, hostname = host, ua = pc, cred = 'A') =>
    httpRequest(server.port, p, {
      Host: hostname,
      'User-Agent': ua,
      Cookie: `shop_Admin-Token=secret-cookie-${cred}`,
      Authorization: `secret-auth-${cred}`
    })

  // Six cells (Main, /mx, mx.medwish.test x PC/H5) for list, category slug, detail fixed, and detail slug
  for (const [hostname, prefix, site] of [[host, '', 'main'], [host, '/mx', 'mx'], ['mx.medwish.test', '', 'mx']]) {
    for (const ua of [pc, h5]) {
      const catRes = await get(`${prefix}/blog/medical-news?utm_source=google`, hostname, ua)
      assert.equal(catRes.status, 200, `${hostname}${prefix}/blog/medical-news`)
      assert.equal(catRes.headers['cache-control'], 'private, no-store')
      const catBody = visible(catRes.body)
      assert.match(catBody, /data-testid="blog-list"/)
      assert.match(catBody, new RegExp(`data-site-code="${site}"`))
      assert.match(catBody, /Ultrasound Buying Guide 2026/)
      assert.match(catRes.body, /"@type":"CollectionPage"/)
      assert.match(catRes.body, /"@type":"ItemList"/)
      assert.doesNotMatch(catRes.body, /secret-cookie|secret-auth|private-inventory-sentinel-999/)
      const expectedCatCanon = `https://www.medwish.com${site === 'mx' ? '/mx' : ''}/blog/medical-news`
      assert.ok(catRes.body.includes(`rel="canonical" href="${expectedCatCanon}"`), expectedCatCanon)

      const detailRes = await get(`${prefix}/blog/ultrasound-buying-guide?utm_source=google`, hostname, ua)
      assert.equal(detailRes.status, 200, `${hostname}${prefix}/blog/ultrasound-buying-guide`)
      assert.equal(detailRes.headers['cache-control'], 'private, no-store')
      const detailBody = visible(detailRes.body)
      assert.match(detailBody, /data-testid="blog-detail"/)
      assert.match(detailBody, /Verified hospital procurement analysis\./)
      assert.match(detailBody, /Are CE specs covered\?/)
      assert.doesNotMatch(detailBody, /__blogXssPwn|<iframe|onerror=/i)
      assert.doesNotMatch(detailRes.body, /secret-cookie|secret-auth|private-inventory-sentinel-999/)
      assert.match(detailRes.body, /"@type":"BlogPosting"/)
      assert.match(detailRes.body, /"@type":"FAQPage"/)
      assert.match(detailRes.body, /property="og:type" content="article"/)
      const expectedDetailCanon = `https://www.medwish.com${site === 'mx' ? '/mx' : ''}/blog/ultrasound-buying-guide`
      assert.ok(detailRes.body.includes(`rel="canonical" href="${expectedDetailCanon}"`), expectedDetailCanon)
    }
  }

  // Fixed /blog, /news, /blog-detail?id=305, /news-detail?id=305, and auto-resolved slug /blog/clinical-report-306
  for (const p of ['/blog', '/news', '/blog?id=12&page=2', '/blog-detail?id=305', '/news-detail?id=305', '/blog/clinical-report-306']) {
    const r = await get(p)
    assert.equal(r.status, 200, p)
  }

  // Search query on /blog must output noindex and omit canonical
  const searchRes = await get('/blog?title=ultrasound')
  assert.equal(searchRes.status, 200)
  assert.match(searchRes.body, /noindex, nofollow/)
  assert.doesNotMatch(searchRes.body, /rel="canonical"/)
  assert.match(visible(searchRes.body), /Search Hit: ultrasound/)

  // Missing article (404 + noindex + no canonical + no BlogPosting)
  const missingRes = await get('/blog-detail?id=404')
  assert.equal(missingRes.status, 404)
  assert.match(missingRes.body, /noindex, nofollow/)
  assert.doesNotMatch(missingRes.body, /rel="canonical"|"@type":"BlogPosting"/)

  // Backend 500 (503 + Retry-After + noindex + no canonical)
  const errDetailRes = await get('/blog-detail?id=500')
  assert.equal(errDetailRes.status, 503)
  assert.equal(errDetailRes.headers['retry-after'], '30')
  assert.match(errDetailRes.body, /noindex, nofollow/)
  assert.doesNotMatch(errDetailRes.body, /rel="canonical"/)

  const errListRes = await get('/blog?id=500')
  assert.equal(errListRes.status, 503)
  assert.equal(errListRes.headers['retry-after'], '30')

  // Reserved hospital-projects, unlisted slugs, duplicate/encoded/missing IDs => 404 with ZERO article API calls
  const beforeRejected = mock.calls.filter(c => c.path.startsWith('/shop/pm/article/')).length
  for (const p of [
    '/blog/hospital-projects-register',
    '/blog/hospital-projects-register-form',
    '/blog/unlisted-article-999',
    '/blog-detail',
    '/news-detail',
    '/blog-detail?id=305&id=306',
    '/blog-detail?id=%33%30%35',
    '/blog?id=12&id=13',
    '/blog?id=%31%32'
  ]) {
    const r = await get(p)
    assert.equal(r.status, 404, p)
  }
  assert.equal(mock.calls.filter(c => c.path.startsWith('/shop/pm/article/')).length, beforeRejected, 'rejected blog URLs must not query article APIs')

  // O(1) client slug check endpoint
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/medical-news')).body), { approved: true, kind: 'category', idHint: '12' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/ultrasound-buying-guide')).body), { approved: true, kind: 'article', idHint: '305' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/hospital-projects-register')).body), { approved: false })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/unlisted-article')).body), { approved: false })

  // 8 concurrent interleaved Main/MX requests
  const concurrent = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      get(i % 2 ? '/mx/blog/ultrasound-buying-guide' : '/blog/medical-news', host, pc, String(i))
    )
  )
  for (let i = 0; i < concurrent.length; i += 1) {
    assert.equal(concurrent[i].status, 200)
    assert.match(visible(concurrent[i].body), i % 2 ? /data-site-code="mx"/ : /data-site-code="main"/)
    assert.doesNotMatch(concurrent[i].body, /secret-cookie|secret-auth/)
  }

  // Home page after blog has zero leaked blog Head/JSON-LD
  const homeRes = await get('/')
  assert.equal(homeRes.status, 200)
  assert.doesNotMatch(homeRes.body, /"@type":"BlogPosting"|"@type":"CollectionPage"/)
  assert.ok(mock.calls.every(c => !c.authorization && !c.cookie))
})

test('HYBRID-05 production defaults keep /blog, /news, /blog-detail and /blog slugs returning 404 on direct Nitro', async (t) => {
  const server = await startNitroServer()
  t.after(() => server.stop())
  for (const p of ['/blog', '/news', '/blog-detail?id=305', '/news-detail?id=305', '/mx/blog', '/blog/medical-news']) {
    const r = await httpRequest(server.port, p, { Host: host })
    assert.equal(r.status, 404, p)
  }
})

test('HYBRID-05 live gateway handoff + real Chrome hydration, list->detail SPA & SPA 404 Head cleanup', { timeout: 90000 }, async (t) => {
  const chrome = findChrome()
  assert.ok(chrome, 'real Chrome/Edge required')
  const mock = await startBlogMock()
  const baseDir = await mkdtemp(join(tmpdir(), 'medwish-blog-gw-'))
  const slugFile = join(baseDir, 'blog-slugs.json')
  await writeFile(slugFile, JSON.stringify(blogSlugs), 'utf8')
  const distDirs = {}
  for (const site of ['main', 'mx']) {
    const d = join(baseDir, site)
    await mkdir(join(d, 'assets'), { recursive: true })
    await writeFile(join(d, 'index.html'), `<html><body>LEGACY_CSR_${site.toUpperCase()}</body></html>`)
    distDirs[`${site}Dist`] = d
  }

  let nitro
  let gateway
  t.after(async () => {
    if (gateway?.listening) await new Promise(r => { gateway.close(r); gateway.closeAllConnections() })
    await nitro?.stop()
    await mock.stop()
    await rm(baseDir, { recursive: true, force: true })
  })

  nitro = await startNitroServer({
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: `http://127.0.0.1:${mock.port}`,
    NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED: 'true',
    NUXT_PUBLIC_BLOG_ENABLED: 'true',
    NUXT_BLOG_SLUG_FILE: slugFile
  })
  gateway = await createHybridGateway({
    ...distDirs,
    nuxtOrigin: `http://127.0.0.1:${nitro.port}`,
    devApiOrigin: `http://127.0.0.1:${mock.port}`,
    handoffEnabled: true,
    blogEnabled: true,
    blogSlugFile: slugFile
  })
  gateway.listen(0, '127.0.0.1')
  await once(gateway, 'listening')
  const gwPort = gateway.address().port

  // Gateway routes approved blog URLs to Nuxt and reserved/unlisted/malformed URLs to legacy CSR
  for (const prefix of ['', '/mx']) {
    const legacyOwner = prefix ? 'legacy-mx-page' : 'legacy-main-page'
    const legacyMarker = prefix ? /LEGACY_CSR_MX/ : /LEGACY_CSR_MAIN/

    for (const ssrUrl of ['/blog', '/news', '/blog-detail?id=305', '/blog/medical-news', '/blog/ultrasound-buying-guide']) {
      const r = await httpRequest(gwPort, prefix + ssrUrl, { Host: host, 'User-Agent': pc })
      assert.equal(r.status, 200, prefix + ssrUrl)
      assert.equal(r.headers['x-hybrid-owner'], 'nuxt-page', prefix + ssrUrl)
    }

    for (const legacyUrl of [
      '/blog/hospital-projects-register',
      '/blog/hospital-projects-register-form',
      '/blog/unlisted-article-999',
      '/blog-detail',
      '/blog-detail?id=305&id=306',
      '/blog-detail?id=%33%30%35',
      '/blog?id=12&id=13'
    ]) {
      const r = await httpRequest(gwPort, prefix + legacyUrl, { Host: host })
      assert.equal(r.status, 200, prefix + legacyUrl)
      assert.equal(r.headers['x-hybrid-owner'], legacyOwner, prefix + legacyUrl)
      assert.match(r.body, legacyMarker)
    }
  }

  // Real Chrome browser checks through live gateway: list hydration -> SPA detail -> SPA 404 Head cleanup
  await withHostProxy(gwPort, async (proxy) => {
    const browser = await launchBrowserSession(chrome)
    try {
      await browser.navigate(`http://${host}/blog/medical-news`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && !!document.querySelector('[data-testid="blog-list"]')`),
        'blog list hydration'
      )

      // Click first article card -> same-document SPA transition to /blog/ultrasound-buying-guide
      const baseline1 = await captureSpaBaseline(browser, proxy)
      await browser.evalInPage(`(() => { const a = document.querySelector('[data-testid="blog-card"] a'); a?.click(); return Boolean(a) })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.pathname === '/blog/ultrasound-buying-guide' && !!document.querySelector('[data-testid="blog-detail"]')`),
        'SPA transition from blog list to blog detail'
      )
      await assertSameDocumentSpa(browser, proxy, baseline1, '/blog/ultrasound-buying-guide')
      const hasBlogPosting = await browser.evalInPage(`[...document.querySelectorAll('script[type="application/ld+json"]')].some(s => s.textContent.includes('"BlogPosting"'))`)
      assert.equal(hasBlogPosting, true, 'detail SPA view must emit BlogPosting JSON-LD')

      // SPA transition to unmatched 404 must restore exact original 404 Head contract with zero stale Blog JSON-LD
      const baseline2 = await captureSpaBaseline(browser, proxy)
      await browser.evalInPage(`(() => { void document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.push('/non-exist-page-test'); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.pathname === '/non-exist-page-test' && document.title.startsWith('404 - Page Not Found')`),
        'SPA 404 transition from blog detail'
      )
      await assertSameDocumentSpa(browser, proxy, baseline2, '/non-exist-page-test')
      const headSnap = normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser))
      assertHeadContract(headSnap, buildExpectedHead({ host, path: '/non-exist-page-test', siteCode: 'main', routeKind: '404', statusCode: 404 }), 'blog-detail -> 404')
      const hasStaleBlogSchema = await browser.evalInPage(`[...document.querySelectorAll('script[type="application/ld+json"]')].some(s => s.textContent.includes('"BlogPosting"') || s.textContent.includes('"CollectionPage"'))`)
      assert.equal(hasStaleBlogSchema, false, '404 must not retain stale Blog JSON-LD')
    } finally {
      await browser.close()
    }
  })
})
