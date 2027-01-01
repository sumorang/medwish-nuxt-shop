import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { classifyHybridRequest, SSR_LOGICAL_PATHS } from '../config/hybrid-routing.mjs'
import { createHandoffManifest } from '../config/hybrid-handoff.mjs'
import {
  blogOwns,
  extractRawBlogId,
  isLegacyBlogRequest,
  isValidBlogSlugPath,
  parseBlogSlugInventory
} from '../config/blog-routing.mjs'
import { buildBlogSlugInventoryFromLegacy } from '../scripts/build-blog-slug-inventory.mjs'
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
const mxHost = 'mx.medwish.test'
const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36'
const h5 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const categoryPaths = ['/medical-imaging', '/medical-imaging/ultrasound-system']
const blogSlugs = {
  '/blog/medical-news': { kind: 'category', id: '12' },
  '/blog/ultrasound-buying-guide': { kind: 'article', id: '305' },
  '/blog/clinical-report-306': '',
  '/blog/http-404-slug': '',
  '/blog/legacy-history-207': { kind: 'article', id: '207' },
  '/blog/essential-factors-to-choose-the-best-hospital-recliner-chairs': { kind: 'article', id: '101' },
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

function evaluateRenderedNginxRequest(maps, target, { httpHost = host, method = 'GET' } = {}) {
  const qIndex = target.indexOf('?')
  const rawPath = qIndex < 0 ? target : target.slice(0, qIndex)
  const args = qIndex < 0 ? '' : target.slice(qIndex + 1)
  let uri
  try { uri = decodeURIComponent(rawPath) } catch { return { status: 400 } }
  const vars = { http_host: httpHost, request_method: method, request_uri: target, uri, args }
  vars.hybrid_host_site = evalNginxMap(maps, 'hybrid_host_site', vars)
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
  vars.hybrid_preserved = evalNginxMap(maps, 'hybrid_preserved', vars)
  vars.hybrid_read_method = evalNginxMap(maps, 'hybrid_read_method', vars)
  vars.hybrid_forbidden_method = evalNginxMap(maps, 'hybrid_forbidden_method', vars)
  vars.hybrid_mx_unsupported = evalNginxMap(maps, 'hybrid_mx_unsupported', vars)
  if (vars.hybrid_host_site === 'reject') return { status: 421 }
  if (vars.hybrid_unsafe === '1') return { status: 400 }
  if (vars.hybrid_raw_owner !== vars.hybrid_normal_owner) return { status: 400 }
  if (vars.hybrid_product_encoded_path === '1' || vars.hybrid_blog_encoded_path === '1') return { status: 400 }
  if (vars.hybrid_forbidden_method === '1') return { status: 405 }
  if (vars.hybrid_mx_unsupported === '1') return { status: 503 }
  if (vars.hybrid_owner === 'missing') return { status: 404 }
  if (vars.hybrid_owner === 'reserved') return { status: 503 }
  if (vars.hybrid_owner === 'redirect-mx') return { status: 308 }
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
    testMxHost: true,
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
  assert.match(nginxConf, /proxy_pass http:\/\/nuxt\$request_uri;/)

  const manifestLoc = nginxConf.split('location = /__hybrid/manifest {')[1]?.split('\n        }')[0] || ''
  assert.match(manifestLoc, /if \(\$hybrid_host_site = mx\)/, 'manifest must still disable legacy CSR handoff on MX independent host')
  const activeBlogSlugLoc = nginxConf.split('location = /__hybrid/blog-slug {')[1]?.split('\n        }')[0] || ''
  assert.doesNotMatch(activeBlogSlugLoc, /\$hybrid_host_site = mx/, 'active /__hybrid/blog-slug must allow MX independent host')
  assert.match(activeBlogSlugLoc, /proxy_pass http:\/\/nuxt\$request_uri;/, 'active /__hybrid/blog-slug must proxy to Nuxt')

  const rollbackNginxConf = renderHybridNginx({ ...opts, ssrEnabled: false })
  const blogSlugLoc = rollbackNginxConf.split('location = /__hybrid/blog-slug {')[1]?.split('\n        }')[0] || ''
  assert.match(blogSlugLoc, /return 200 '\{"approved":false\}';/, 'rollback Nginx must fail closed on /__hybrid/blog-slug')
  assert.doesNotMatch(blogSlugLoc, /proxy_pass/, 'rollback Nginx must not forward /__hybrid/blog-slug to Nuxt')

  const disabledBlogNginxConf = renderHybridNginx({ ...opts, blogEnabled: false })
  assert.doesNotMatch(disabledBlogNginxConf, /location = \/__hybrid\/blog-slug/, 'disabled blog must not expose /__hybrid/blog-slug location')

  const normalMaps = parseNginxMaps(nginxConf)
  const rollbackMaps = parseNginxMaps(rollbackNginxConf)
  const disabledBlogMaps = parseNginxMaps(disabledBlogNginxConf)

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
    ['/blog/essential-factors-to-choose-the-best-hospital-recliner-chairs?sl=fr', 'nuxt-page'],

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

    // Reserved hospital-projects, raw unnormalized special URLs, & unlisted slugs -> legacy
    ['/blog/hospital-projects-register', 'legacy'],
    ['/blog/hospital-projects-register-form', 'legacy'],
    ['/hospital-projects-register', 'legacy'],
    ['/blog/ct-simulator-vs.-ct-scanner-what-is-the-difference', 'legacy'],
    ['/blog/230-Units-Electric&Manual-Hospital-Beds-For-Chile', 'legacy'],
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
        const offNode = classifyHybridRequest({ host, target, ...opts, blogEnabled: false })
        assert.equal(offNode.owner, legacyOwner, `blogEnabled=false mismatch for ${target}`)
        const rbNode = classifyHybridRequest({ host, target, ...opts, ssrEnabled: false })
        const rbNginx = evaluateRenderedNginxRequest(rollbackMaps, target)
        assert.equal(rbNode.owner, legacyOwner, `Rollback Node mismatch for ${target}`)
        assert.equal(rbNginx.owner, legacyOwner, `Rollback Nginx mismatch for ${target}`)
      }
    }
  }

  // HYBRID-05-R2: /__hybrid/blog-slug parity across Main, MX subpath query, MX independent host,
  // illegal URLs, rollback, and blogEnabled=false negative cases in both Node and rendered Nginx.
  for (const [reqHost, target] of [
    [host, '/__hybrid/blog-slug?path=/blog/medical-news'],
    [host, '/__hybrid/blog-slug?path=/mx/blog/medical-news'],
    [mxHost, '/__hybrid/blog-slug?path=/blog/medical-news'],
    [mxHost, '/__hybrid/blog-slug?path=/mx/blog/medical-news']
  ]) {
    const nodeOn = classifyHybridRequest({ host: reqHost, target, ...opts })
    const nginxOn = evaluateRenderedNginxRequest(normalMaps, target, { httpHost: reqHost })
    assert.equal(nodeOn.owner, 'nuxt-hybrid-check', `Node enabled ${reqHost}${target}`)
    assert.equal(nginxOn.owner, 'nuxt-hybrid-check', `Nginx enabled ${reqHost}${target}`)

    const nodeOff = classifyHybridRequest({ host: reqHost, target, ...opts, blogEnabled: false })
    const nginxOff = evaluateRenderedNginxRequest(disabledBlogMaps, target, { httpHost: reqHost })
    const expectedOff = reqHost === mxHost ? '503' : 'legacy-main-page'
    assert.equal(nodeOff.status ? String(nodeOff.status) : nodeOff.owner, expectedOff, `Node disabled ${reqHost}${target}`)
    assert.equal(nginxOff.status ? String(nginxOff.status) : nginxOff.owner, expectedOff, `Nginx disabled ${reqHost}${target}`)

    const nodePost = classifyHybridRequest({ host: reqHost, target, method: 'POST', ...opts })
    const nginxPost = evaluateRenderedNginxRequest(normalMaps, target, { httpHost: reqHost, method: 'POST' })
    assert.equal(nodePost.status, 405, `Node POST ${reqHost}${target}`)
    assert.equal(nginxPost.status, 405, `Nginx POST ${reqHost}${target}`)
  }

  for (const reqHost of [host, mxHost]) {
    const encodedCheck = '/__hybrid/%62log-slug?path=/blog/medical-news'
    assert.equal(classifyHybridRequest({ host: reqHost, target: encodedCheck, ...opts }).status, 400)
    assert.equal(evaluateRenderedNginxRequest(normalMaps, encodedCheck, { httpHost: reqHost }).status, 400)
  }
  assert.equal(classifyHybridRequest({ host: 'evil.example', target: '/__hybrid/blog-slug?path=/blog/medical-news', ...opts }).status, 421)
  assert.equal(evaluateRenderedNginxRequest(normalMaps, '/__hybrid/blog-slug?path=/blog/medical-news', { httpHost: 'evil.example' }).status, 421)

  // MX independent host still keeps legacy / reserved / unapproved blog routes blocked (503) and manifest allowed as hybrid-manifest
  assert.equal(classifyHybridRequest({ host: mxHost, target: '/__hybrid/manifest', ...opts }).owner, 'hybrid-manifest')
  assert.equal(evaluateRenderedNginxRequest(normalMaps, '/__hybrid/manifest', { httpHost: mxHost }).owner, 'hybrid-manifest')
  for (const mxLegacy of ['/cart', '/mx', '/blog/hospital-projects-register', '/blog/unlisted-article-999', '/blog-detail?id=305&id=306']) {
    assert.equal(classifyHybridRequest({ host: mxHost, target: mxLegacy, ...opts }).status, 503, `Node MX legacy ${mxLegacy}`)
    assert.equal(evaluateRenderedNginxRequest(normalMaps, mxLegacy, { httpHost: mxHost }).status, 503, `Nginx MX legacy ${mxLegacy}`)
  }
  assert.equal(blogOwns('/blog/medical-news', { blogEnabled: true, slugMap }), true)
  assert.equal(blogOwns('/blog/hospital-projects-register', { blogEnabled: true, slugMap }), false)
  assert.equal(extractRawBlogId('/blog-detail?id=305&utm_source=x'), '305')
  assert.equal(extractRawBlogId('/blog-detail?id=%33%30%35'), '')
  assert.equal(extractRawBlogId('/blog-detail?id=305&id=306'), '')
})

test('HYBRID-05-R1 additive legacy patch contract: CSR -> Blog SSR bidirectional handoff without bloating manifest', async () => {
  const gitattributes = await readFile(new URL('../integrations/legacy/.gitattributes', import.meta.url), 'utf8')
  assert.match(gitattributes, /hybrid-05-after-hybrid04b\.patch -text -diff/)

  const rawPatch = await readFile(new URL('../integrations/legacy/hybrid-05-after-hybrid04b.patch', import.meta.url), 'utf8')
  assert.equal(rawPatch.includes('\r\n'), false, 'hybrid-05 patch must remain pure LF')
  assert.match(rawPatch, /diff --git a\/src\/permission\.ts b\/src\/permission\.ts/)
  assert.match(rawPatch, /diff --git a\/src\/utils\/hybrid-blog-handoff\.ts b\/src\/utils\/hybrid-blog-handoff\.ts/)

  // Extract and compile src/utils/hybrid-blog-handoff.ts verbatim from the patch
  const helperSection = rawPatch
    .split('diff --git a/src/utils/hybrid-blog-handoff.ts b/src/utils/hybrid-blog-handoff.ts\n')[1]
    ?.split('\ndiff --git ')[0]
  assert.ok(helperSection)
  const helperLines = helperSection.split('\n')
  const hunkStart = helperLines.findIndex(l => l.startsWith('@@ '))
  const helperSource = helperLines
    .slice(hunkStart + 1)
    .filter(l => l.startsWith('+'))
    .map(l => l.slice(1))
    .join('\n')

  const { build } = await import('esbuild')
  const built = await build({
    stdin: { contents: helperSource, loader: 'ts', resolveDir: join(process.cwd(), 'config') },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node'
  })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'))

  for (const ok of [
    '/blog',
    '/news',
    '/blog?id=12&imgSrc=https%3A%2F%2Fcdn.medwish.com%2Fa.jpg',
    '/blog-detail?id=305',
    '/news-detail?id=305',
    '/blog/medical-news',
    '/blog/ultrasound-buying-guide'
  ]) {
    assert.equal(mod.isBlogHandoffCandidate(ok), true, `expected candidate: ${ok}`)
  }

  for (const reject of [
    '/cart',
    '/my',
    '/blog/hospital-projects-register',
    '/blog/hospital-projects-register-form',
    '/blog-detail',
    '/news-detail',
    '/blog-detail?id=305&id=306',
    '/blog-detail?id=%33%30%35',
    '/blog?id=12&id=13',
    '/blog?token=secret',
    '/blog/ct-simulator-vs.-ct-scanner-what-is-the-difference',
    '/blog/230-Units-Electric&Manual-Hospital-Beds-For-Chile'
  ]) {
    assert.equal(mod.isBlogHandoffCandidate(reject), false, `expected rejected: ${reject}`)
  }

  const enabledManifest = createHandoffManifest(SSR_LOGICAL_PATHS, true)
  const disabledManifest = createHandoffManifest(SSR_LOGICAL_PATHS, false)
  assert.equal(enabledManifest.paths.includes('/blog'), false, 'manifest must not be bloated with blog slug inventory')

  const fetched = []
  const approvedFetcher = async (url, init) => {
    fetched.push({ url, init })
    const approved = url.includes('%2Fblog%2Fmedical-news') || url.includes('path=%2Fblog')
    return new Response(JSON.stringify({ approved }), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  // Initial load or disabled manifest must NEVER fetch or redirect (prevents rollback loops)
  assert.equal(await mod.blogSsrDocumentFor('/blog/medical-news', '', enabledManifest, true, approvedFetcher), null)
  assert.equal(await mod.blogSsrDocumentFor('/blog/medical-news', '', disabledManifest, false, approvedFetcher), null)
  assert.equal(await mod.blogSsrDocumentFor('/blog/medical-news', '', null, false, approvedFetcher), null)
  assert.equal(await mod.blogSsrDocumentFor('/blog/medical-news', 'https://evil.example', enabledManifest, false, approvedFetcher), null)
  assert.equal(fetched.length, 0)

  // Approved fixed & dynamic routes hand off cleanly on Main & MX
  assert.equal(await mod.blogSsrDocumentFor('/blog', '', enabledManifest, false, approvedFetcher), '/blog')
  assert.equal(await mod.blogSsrDocumentFor('/blog/medical-news', '/mx', enabledManifest, false, approvedFetcher), '/mx/blog/medical-news')
  assert.equal(fetched[0].init.cache, 'no-store')
  assert.equal(fetched[0].init.credentials, 'same-origin')
  assert.equal(fetched[0].init.redirect, 'error')

  // Unapproved slug or fetch failure returns null (stays in legacy CSR)
  assert.equal(
    await mod.blogSsrDocumentFor('/blog/unmigrated-post', '', enabledManifest, false, async () => new Response(JSON.stringify({ approved: false }))),
    null
  )
  assert.equal(
    await mod.blogSsrDocumentFor('/blog/medical-news', '', enabledManifest, false, async () => { throw new Error('offline') }),
    null
  )
})

test('HYBRID-05-R1 reusable blog.json migration script handles standard entries and all 3 special legacy URLs', () => {
  const sampleLegacyBlogJson = {
    'ultrasound-buying-guide': 305,
    'hospital-bed-selection-guide': 210,
    'ct-simulator-vs.-ct-scanner-what-is-the-difference': 207,
    'essential-factors-to-choose-the-best-hospital-recliner-chairs?sl=fr': 101,
    '230-Units-Electric&Manual-Hospital-Beds-For-Chile': 161
  }
  const { inventory, validatedSize, report } = buildBlogSlugInventoryFromLegacy(sampleLegacyBlogJson, {
    catalogCategoryPaths: categoryPaths
  })
  assert.equal(validatedSize, 5)
  assert.equal(report.totalLegacyEntries, 5)
  assert.equal(report.directCount, 2)
  assert.equal(report.specialCount, 3)
  assert.equal(report.skippedCount, 0)

  assert.deepEqual(inventory['/blog/ultrasound-buying-guide'], { kind: 'article', id: '305' })
  assert.deepEqual(inventory['/blog/ct-simulator-vs-ct-scanner-what-is-the-difference'], { kind: 'article', id: '207' })
  assert.deepEqual(inventory['/blog/essential-factors-to-choose-the-best-hospital-recliner-chairs'], { kind: 'article', id: '101' })
  assert.deepEqual(inventory['/blog/230-units-electric-and-manual-hospital-beds-for-chile'], { kind: 'article', id: '161' })

  const byId = Object.fromEntries(report.specialEntries.map(e => [e.id, e]))
  assert.equal(byId['101'].reason, 'embedded-query-in-key')
  assert.equal(byId['101'].rawPathOwnedBy, 'nuxt-ssr')
  assert.equal(byId['207'].reason, 'contains-dot-punctuation')
  assert.equal(byId['207'].rawPathOwnedBy, 'legacy-csr')
  assert.equal(byId['161'].reason, 'contains-uppercase-or-ampersand')
  assert.equal(byId['161'].rawPathOwnedBy, 'legacy-csr')
})

test('HYBRID-05 blog API contract, 404 vs 500/network/timeout error mapping, XSS sanitizer, and real-only JSON-LD (real compiled TS)', async () => {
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
  const typesApiBuilt = await build({
    entryPoints: ['types/api.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm'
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
  const { ApiError } = await import('data:text/javascript;base64,' + Buffer.from(typesApiBuilt.outputFiles[0].text).toString('base64'))
  const jsonLdLib = await import('data:text/javascript;base64,' + Buffer.from(jsonLdBuilt.outputFiles[0].text).toString('base64'))

  assert.equal(apiLib.BLOG_PC_PAGE_SIZE, 10)
  assert.equal(apiLib.BLOG_H5_PAGE_SIZE, 20)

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
        if (opts.query.langCode === 'http-404-slug') throw new ApiError({ kind: 'http', status: 404, message: 'Not Found' })
        if (opts.query.langCode === 'timeout-slug') throw new ApiError({ kind: 'timeout', status: 0, message: 'Timed out' })
        if (opts.query.langCode === 'network-slug') throw new ApiError({ kind: 'network', status: 0, message: 'ECONNREFUSED' })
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
      if (url === '/shop/pm/article/4040') throw new ApiError({ kind: 'http', status: 404, message: 'HTTP 404' })
      if (url === '/shop/pm/article/500') throw new ApiError({ kind: 'http', status: 500, message: 'HTTP 500' })
      if (url === '/shop/pm/article/503net') throw new ApiError({ kind: 'network', status: 0, message: 'Network failed' })
      if (url === '/shop/pm/article/504to') throw new ApiError({ kind: 'timeout', status: 0, message: 'Timeout' })
      throw new Error('unexpected ' + url)
    },
    post: async (url, body, opts) => {
      calls.push({ url, body, opts })
      if (body?.articleType === '4040') throw new ApiError({ kind: 'http', status: 404, message: 'HTTP 404' })
      if (body?.articleType === '500') throw new ApiError({ kind: 'http', status: 500, message: 'HTTP 500' })
      if (body?.articleType === 'net') throw new ApiError({ kind: 'network', status: 0, message: 'Network failed' })
      if (body?.articleType === 'to') throw new ApiError({ kind: 'timeout', status: 0, message: 'Timeout' })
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

  // List negative error status mapping: HTTP 404 -> missing; 500/network/timeout -> error
  assert.equal((await apiLib.fetchBlogList(mockApi, { categoryId: '4040', timeout: 2000 })).status, 'missing')
  assert.equal((await apiLib.fetchBlogList(mockApi, { categoryId: '500', timeout: 2000 })).status, 'error')
  assert.equal((await apiLib.fetchBlogList(mockApi, { categoryId: 'net', timeout: 2000 })).status, 'error')
  assert.equal((await apiLib.fetchBlogList(mockApi, { categoryId: 'to', timeout: 2000 })).status, 'error')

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

  // Detail negative status mapping: null & HTTP 404 -> missing; 500/network/timeout -> error
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { id: '404', siteId: 0, timeout: 2000 })).status, 'missing')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { id: '4040', siteId: 0, timeout: 2000 })).status, 'missing')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { langCode: 'http-404-slug', siteId: 0, timeout: 2000 })).status, 'missing')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { id: '500', siteId: 0, timeout: 2000 })).status, 'error')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { id: '503net', siteId: 0, timeout: 2000 })).status, 'error')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { id: '504to', siteId: 0, timeout: 2000 })).status, 'error')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { langCode: 'timeout-slug', siteId: 0, timeout: 2000 })).status, 'error')
  assert.equal((await apiLib.fetchBlogDetail(mockApi, { langCode: 'network-slug', siteId: 0, timeout: 2000 })).status, 'error')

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

function makeMockArticles(prefix, count, articleType = '') {
  return Array.from({ length: count }, (_, i) => {
    const idx = i + 1
    if (idx === 1 && !prefix.startsWith('CAT12')) {
      return {
        articleId: '305',
        title: `${prefix}Ultrasound Buying Guide 2026`,
        langCode: 'ultrasound-buying-guide',
        mainImgUrl: 'https://cdn.medwish.com/blog/305.jpg',
        publicationTime: '2026-11-15 09:30:00',
        articleType: articleType || '12'
      }
    }
    if (idx === 2 && !prefix.startsWith('CAT12')) {
      return {
        articleId: '306',
        title: `${prefix}Clinical Report 306`,
        langCode: 'clinical-report-306',
        mainImgUrl: 'https://cdn.medwish.com/blog/306.jpg',
        publicationTime: '2026-11-12 10:00:00',
        articleType: articleType || '12'
      }
    }
    return {
      articleId: `${prefix}A${idx}`,
      title: `${prefix}Hospital Equipment Article #${idx}`,
      langCode: '',
      mainImgUrl: `https://cdn.medwish.com/blog/item-${idx}.jpg`,
      publicationTime: '2026-11-01 08:00:00',
      articleType: articleType || '10'
    }
  })
}

async function startBlogMock(options = {}) {
  const calls = []
  const state = {
    failPage3Once: options.failPage3Once === true,
    delayPage2Ms: options.delayPage2Ms ?? 0,
    refreshGeneration: 0
  }
  const allDataset = makeMockArticles('', 45)
  const cat12Dataset = makeMockArticles('CAT12 ', 6, '12')
  cat12Dataset[0] = {
    articleId: '305',
    title: 'Ultrasound Buying Guide 2026',
    langCode: 'ultrasound-buying-guide',
    mainImgUrl: 'https://cdn.medwish.com/blog/305.jpg',
    publicationTime: '2026-11-15 09:30:00',
    articleType: '12'
  }
  cat12Dataset[1] = {
    articleId: '306',
    title: 'Clinical Report 306',
    langCode: 'clinical-report-306',
    mainImgUrl: 'https://cdn.medwish.com/blog/306.jpg',
    publicationTime: '2026-11-12 10:00:00',
    articleType: '12'
  }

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
      else if (url.pathname.includes('/banner/list') || url.pathname.includes('/activity/list')) result = envelope([])
      else if (url.pathname === '/shop/pm/article/list') {
        const type = String(body?.articleType || '')
        if (type === '500') { res.writeHead(500).end(); return }
        if (type === '4040') { res.writeHead(404).end(); return }
        if (type === '502net') { req.socket.destroy(); return }
        const pageNum = Math.max(1, Number(body?.pageNum || 1))
        const pageSize = Math.max(1, Number(body?.pageSize || 10))
        if (pageNum === 2 && state.delayPage2Ms > 0) {
          await new Promise(r => setTimeout(r, state.delayPage2Ms))
        }
        if (pageNum === 3 && state.failPage3Once) {
          state.failPage3Once = false
          res.writeHead(500).end()
          return
        }
        if (body?.title) {
          result = {
            code: 200,
            total: 1,
            rows: [
              {
                articleId: '305',
                title: `Search Hit: ${body.title}`,
                langCode: 'ultrasound-buying-guide',
                mainImgUrl: 'https://cdn.medwish.com/blog/305.jpg',
                publicationTime: '2026-11-15 09:30:00',
                articleType: '12'
              }
            ]
          }
        } else {
          const source = type === '12' ? cat12Dataset : allDataset
          const startIdx = (pageNum - 1) * pageSize
          const slice = source.slice(startIdx, startIdx + pageSize).map((item, idx) =>
            pageNum === 1 && idx === 0 && state.refreshGeneration > 0
              ? { ...item, title: `[Refreshed v${state.refreshGeneration}] ${item.title}` }
              : item
          )
          result = { code: 200, total: source.length, rows: slice }
        }
      } else if (url.pathname === '/shop/pm/article/getDetailByModel') {
        const slug = url.searchParams.get('langCode')
        if (slug === 'http-404-slug') { res.writeHead(404).end(); return }
        if (slug === 'clinical-report-306') result = envelope({ articleId: '306' })
        else if (slug === 'ultrasound-buying-guide') result = envelope({ articleId: '305' })
        else result = envelope(null)
      } else if (url.pathname.startsWith('/shop/pm/article/')) {
        const id = url.pathname.slice('/shop/pm/article/'.length)
        if (id === '500') { res.writeHead(500).end(); return }
        if (id === '4040') { res.writeHead(404).end(); return }
        if (id === '502net') { req.socket.destroy(); return }
        if (id === '404') result = envelope(null)
        else if (['101', '207', '305', '306'].includes(id)) {
          const titles = {
            '101': 'Essential Factors for Hospital Recliner Chairs',
            '207': 'CT Simulator vs CT Scanner Guide',
            '305': 'Ultrasound Buying Guide 2026',
            '306': 'Clinical Report 306'
          }
          result = envelope({
            articleId: id,
            title: titles[id],
            langCode: id === '305' ? 'ultrasound-buying-guide' : (id === '306' ? 'clinical-report-306' : ''),
            articleType: '12',
            mainImgUrl: `https://cdn.medwish.com/blog/${id}.jpg`,
            publicationTime: '2026-11-15 09:30:00',
            content: '<p>Verified hospital procurement analysis.</p><script>window.__blogXssPwn=1</script><iframe src="https://evil.example"></iframe><img src="x" onerror="alert(1)">',
            pageTitle: titles[id],
            metaDescription: 'Practical hospital equipment procurement guide.',
            metaKeywords: 'ultrasound, hospital procurement',
            faq: JSON.stringify([{ attrKey: 'Are CE specs covered?', attrValue: 'Yes, CE and FDA specs included.' }])
          })
        } else {
          result = envelope(null)
        }
      } else {
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(envelope([])))
        return
      }

      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(result))
    } catch {
      if (!res.headersSent) res.writeHead(500).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    port: server.address().port,
    calls,
    state,
    stop: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  }
}

const visible = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')

test('HYBRID-05 production Nitro six-cell SSR, legacy ID fallback, PC(10)/H5(20) batch sizing, HTTP 404 vs 503 negatives, and concurrency', { timeout: 60000 }, async (t) => {
  const mock = await startBlogMock()
  const tempDir = await mkdtemp(join(tmpdir(), 'medwish-blog-slugs-'))
  const slugFile = join(tempDir, 'blog-slugs.json')
  await writeFile(slugFile, JSON.stringify(blogSlugs), 'utf8')

  let server
  let unreachableServer
  t.after(async () => {
    await server?.stop()
    await unreachableServer?.stop()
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

  // Six cells (Main, /mx, mx.medwish.test x PC/H5) for list, category slug, and detail slug
  for (const [hostname, prefix, site] of [[host, '', 'main'], [host, '/mx', 'mx'], ['mx.medwish.test', '', 'mx']]) {
    for (const ua of [pc, h5]) {
      const isMobile = ua === h5
      const catRes = await get(`${prefix}/blog/medical-news?utm_source=google`, hostname, ua)
      assert.equal(catRes.status, 200, `${hostname}${prefix}/blog/medical-news`)
      assert.equal(catRes.headers['cache-control'], 'private, no-store')
      const catBody = visible(catRes.body)
      assert.match(catBody, /data-testid="blog-list"/)
      assert.match(catBody, new RegExp(`data-site-code="${site}"`))
      assert.match(catBody, new RegExp(`data-page-size="${isMobile ? 20 : 10}"`))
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

  // PC SSR /blog uses pageSize=10 + pagination; H5 SSR /blog uses pageSize=20 + infinite-scroll sentinel
  const beforeSizeCheck = mock.calls.length
  const pcListRes = await get('/blog', host, pc)
  assert.equal(pcListRes.status, 200)
  assert.equal((visible(pcListRes.body).match(/data-testid="blog-card"/g) || []).length, 10)
  assert.match(visible(pcListRes.body), /data-testid="blog-pagination"/)
  assert.doesNotMatch(visible(pcListRes.body), /data-testid="blog-h5-sentinel"/)
  const pcListCall = mock.calls.slice(beforeSizeCheck).find(c => c.path === '/shop/pm/article/list')
  assert.equal(pcListCall?.body?.pageSize, 10)

  const beforeH5Check = mock.calls.length
  const h5ListRes = await get('/blog', host, h5)
  assert.equal(h5ListRes.status, 200)
  assert.equal((visible(h5ListRes.body).match(/data-testid="blog-card"/g) || []).length, 20)
  assert.match(visible(h5ListRes.body), /data-testid="blog-h5-sentinel"/)
  assert.match(visible(h5ListRes.body), /data-testid="blog-h5-refresh"/)
  assert.doesNotMatch(visible(h5ListRes.body), /data-testid="blog-pagination"/)
  const h5ListCall = mock.calls.slice(beforeH5Check).find(c => c.path === '/shop/pm/article/list')
  assert.equal(h5ListCall?.body?.pageSize, 20)

  // Historical blog.json ID fallback via idHint (even when getDetailByModel returns null) + ?sl=fr clean canonical
  const beforeHist = mock.calls.length
  const histRes = await get('/blog/legacy-history-207')
  assert.equal(histRes.status, 200)
  assert.match(visible(histRes.body), /CT Simulator vs CT Scanner Guide/)
  assert.equal(mock.calls.slice(beforeHist).some(c => c.path === '/shop/pm/article/getDetailByModel'), false)

  const slFrRes = await get('/blog/essential-factors-to-choose-the-best-hospital-recliner-chairs?sl=fr')
  assert.equal(slFrRes.status, 200)
  assert.match(visible(slFrRes.body), /Essential Factors for Hospital Recliner Chairs/)
  assert.ok(slFrRes.body.includes('rel="canonical" href="https://www.medwish.com/blog/essential-factors-to-choose-the-best-hospital-recliner-chairs"'))

  // Fixed /news, /blog?id=12&page=2, /blog-detail?id=305, /news-detail?id=305, auto slug /blog/clinical-report-306
  for (const p of ['/news', '/blog?id=12&page=2', '/blog-detail?id=305', '/news-detail?id=305', '/blog/clinical-report-306']) {
    const r = await get(p)
    assert.equal(r.status, 200, p)
  }

  // Search query on /blog must output noindex and omit canonical
  const searchRes = await get('/blog?title=ultrasound')
  assert.equal(searchRes.status, 200)
  assert.match(searchRes.body, /noindex, nofollow/)
  assert.doesNotMatch(searchRes.body, /rel="canonical"/)
  assert.match(visible(searchRes.body), /Search Hit: ultrasound/)

  // Negative status checks: null data AND real HTTP 404 => HTTP 404 + noindex + no canonical + no BlogPosting
  for (const missingPath of ['/blog-detail?id=404', '/blog-detail?id=4040', '/blog/http-404-slug', '/blog?id=4040']) {
    const r = await get(missingPath)
    assert.equal(r.status, 404, `expected 404 for ${missingPath}`)
    assert.match(r.body, /noindex, nofollow/, missingPath)
    assert.doesNotMatch(r.body, /rel="canonical"|"@type":"BlogPosting"/, missingPath)
  }

  // Negative status checks: HTTP 500 AND network socket drop => HTTP 503 + Retry-After + noindex + no canonical
  for (const errPath of ['/blog-detail?id=500', '/blog-detail?id=502net', '/blog?id=500', '/blog?id=502net']) {
    const r = await get(errPath)
    assert.equal(r.status, 503, `expected 503 for ${errPath}`)
    assert.equal(r.headers['retry-after'], '30', errPath)
    assert.match(r.body, /noindex, nofollow/, errPath)
    assert.doesNotMatch(r.body, /rel="canonical"/, errPath)
  }

  // Unreachable backend network error => HTTP 503 + Retry-After
  unreachableServer = await startNitroServer({
    NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1',
    NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED: 'true',
    NUXT_PUBLIC_BLOG_ENABLED: 'true',
    NUXT_BLOG_SLUG_FILE: slugFile
  })
  const netErrDetail = await httpRequest(unreachableServer.port, '/blog-detail?id=305', { Host: host })
  assert.equal(netErrDetail.status, 503)
  assert.equal(netErrDetail.headers['retry-after'], '30')
  const netErrList = await httpRequest(unreachableServer.port, '/blog', { Host: host })
  assert.equal(netErrList.status, 503)
  assert.equal(netErrList.headers['retry-after'], '30')

  // Reserved hospital-projects, unlisted slugs, raw special URLs, duplicate/encoded/missing IDs => 404 with ZERO article API calls
  const beforeRejected = mock.calls.filter(c => c.path.startsWith('/shop/pm/article/')).length
  for (const p of [
    '/blog/hospital-projects-register',
    '/blog/hospital-projects-register-form',
    '/blog/ct-simulator-vs.-ct-scanner-what-is-the-difference',
    '/blog/230-Units-Electric&Manual-Hospital-Beds-For-Chile',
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

  // O(1) ownership check endpoint supports fixed routes AND dynamic slugs while rejecting reserved/abnormal/unlisted
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog')).body), { approved: true, kind: 'list' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/news')).body), { approved: true, kind: 'list' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog-detail?id=305')).body), { approved: true, kind: 'detail' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/medical-news')).body), { approved: true, kind: 'category', idHint: '12' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/ultrasound-buying-guide')).body), { approved: true, kind: 'article', idHint: '305' })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog/hospital-projects-register')).body), { approved: false })
  assert.deepEqual(JSON.parse((await get('/__hybrid/blog-slug?path=/blog-detail?id=305%26id=306')).body), { approved: false })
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
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())
  for (const p of ['/blog', '/news', '/blog-detail?id=305', '/news-detail?id=305', '/mx/blog', '/blog/medical-news']) {
    const r = await httpRequest(server.port, p, { Host: host })
    assert.equal(r.status, 404, p)
  }
  for (const reqHost of [host, mxHost]) {
    for (const checkPath of ['/__hybrid/blog-slug?path=/blog', '/__hybrid/blog-slug?path=/blog/medical-news', '/__hybrid/blog-slug?path=/mx/blog/ultrasound-buying-guide']) {
      const r = await httpRequest(server.port, checkPath, { Host: reqHost })
      assert.equal(r.status, 200, `${reqHost}${checkPath}`)
      assert.deepEqual(JSON.parse(r.body), { approved: false }, `${reqHost}${checkPath} must fail closed when blog SSR is off`)
    }
  }
})

test('HYBRID-05-R1 live gateway + Chrome PC SPA, H5 20-item scroll append/pull-refresh/dedupe/failure recovery, and real legacy dual-dist bidirectional handoff & rollback', { timeout: 150000 }, async (t) => {
  const chrome = findChrome()
  assert.ok(chrome, 'real Chrome/Edge required')
  const mock = await startBlogMock({ failPage3Once: true, delayPage2Ms: 180 })
  const baseDir = await mkdtemp(join(tmpdir(), 'medwish-blog-gw-'))
  const slugFile = join(baseDir, 'blog-slugs.json')
  await writeFile(slugFile, JSON.stringify(blogSlugs), 'utf8')

  const envMainDist = process.env.HYBRID_LEGACY_MAIN_DIST || ''
  const envMxDist = process.env.HYBRID_LEGACY_MX_DIST || ''
  const usingRealLegacy = Boolean(envMainDist && envMxDist && existsSync(join(envMainDist, 'index.html')) && existsSync(join(envMxDist, 'index.html')))
  const distDirs = {}
  if (usingRealLegacy) {
    distDirs.mainDist = envMainDist
    distDirs.mxDist = envMxDist
  } else {
    for (const site of ['main', 'mx']) {
      const d = join(baseDir, site)
      await mkdir(join(d, 'assets'), { recursive: true })
      await writeFile(join(d, 'index.html'), `<html><body>LEGACY_CSR_${site.toUpperCase()}</body></html>`)
      distDirs[`${site}Dist`] = d
    }
  }

  let nitro
  let gateway
  let rollbackGateway
  let disabledBlogGateway
  t.after(async () => {
    if (gateway?.listening) await new Promise(r => { gateway.close(r); gateway.closeAllConnections() })
    if (rollbackGateway?.listening) await new Promise(r => { rollbackGateway.close(r); rollbackGateway.closeAllConnections() })
    if (disabledBlogGateway?.listening) await new Promise(r => { disabledBlogGateway.close(r); disabledBlogGateway.closeAllConnections() })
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
    testMxHost: true,
    handoffEnabled: true,
    blogEnabled: true,
    blogSlugFile: slugFile
  })
  gateway.listen(0, '127.0.0.1')
  await once(gateway, 'listening')
  const gwPort = gateway.address().port

  rollbackGateway = await createHybridGateway({
    ...distDirs,
    nuxtOrigin: `http://127.0.0.1:${nitro.port}`,
    devApiOrigin: `http://127.0.0.1:${mock.port}`,
    testMxHost: true,
    ssrEnabled: false,
    handoffEnabled: true,
    blogEnabled: true,
    blogSlugFile: slugFile
  })
  rollbackGateway.listen(0, '127.0.0.1')
  await once(rollbackGateway, 'listening')
  const rbPort = rollbackGateway.address().port

  disabledBlogGateway = await createHybridGateway({
    ...distDirs,
    nuxtOrigin: `http://127.0.0.1:${nitro.port}`,
    devApiOrigin: `http://127.0.0.1:${mock.port}`,
    testMxHost: true,
    handoffEnabled: true,
    blogEnabled: false
  })
  disabledBlogGateway.listen(0, '127.0.0.1')
  await once(disabledBlogGateway, 'listening')
  const offPort = disabledBlogGateway.address().port

  // Gateway routes approved blog URLs to Nuxt and reserved/unlisted/malformed URLs to legacy CSR
  for (const prefix of ['', '/mx']) {
    const legacyOwner = prefix ? 'legacy-mx-page' : 'legacy-main-page'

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
    }
  }

  // HYBRID-05-R2: /__hybrid/blog-slug works on Main, MX subpath query, AND MX independent host when blog SSR is enabled,
  // while MX independent host keeps manifest disabled (no legacy CSR handoff) and rejects legacy/illegal routes.
  for (const [reqHost, checkTarget, expectedJson] of [
    [host, '/__hybrid/blog-slug?path=/blog', { approved: true, kind: 'list' }],
    [host, '/__hybrid/blog-slug?path=/blog/medical-news', { approved: true, kind: 'category', idHint: '12' }],
    [host, '/__hybrid/blog-slug?path=/mx/blog/ultrasound-buying-guide', { approved: true, kind: 'article', idHint: '305' }],
    [mxHost, '/__hybrid/blog-slug?path=/blog', { approved: true, kind: 'list' }],
    [mxHost, '/__hybrid/blog-slug?path=/blog/medical-news', { approved: true, kind: 'category', idHint: '12' }],
    [mxHost, '/__hybrid/blog-slug?path=/blog/ultrasound-buying-guide', { approved: true, kind: 'article', idHint: '305' }],
    [mxHost, '/__hybrid/blog-slug?path=/mx/blog/ultrasound-buying-guide', { approved: true, kind: 'article', idHint: '305' }],
    [mxHost, '/__hybrid/blog-slug?path=/blog/hospital-projects-register', { approved: false }],
    [mxHost, '/__hybrid/blog-slug?path=/blog/unlisted-article-999', { approved: false }],
    [mxHost, '/__hybrid/blog-slug?path=/blog-detail?id=305%26id=306', { approved: false }]
  ]) {
    const r = await httpRequest(gwPort, checkTarget, { Host: reqHost })
    assert.equal(r.status, 200, `${reqHost}${checkTarget}`)
    assert.equal(r.headers['x-hybrid-owner'], 'nuxt-hybrid-check', `${reqHost}${checkTarget}`)
    assert.deepEqual(JSON.parse(r.body), expectedJson, `${reqHost}${checkTarget}`)
  }
  assert.equal(JSON.parse((await httpRequest(gwPort, '/__hybrid/manifest', { Host: host })).body).enabled, true)
  assert.equal(JSON.parse((await httpRequest(gwPort, '/__hybrid/manifest', { Host: mxHost })).body).enabled, false)
  assert.equal((await httpRequest(gwPort, '/__hybrid/%62log-slug?path=/blog/medical-news', { Host: mxHost })).status, 400)
  assert.equal((await httpRequest(gwPort, '/__hybrid/blog-slug?path=/blog/medical-news', { Host: mxHost }, 'POST')).status, 405)
  assert.equal((await httpRequest(gwPort, '/__hybrid/blog-slug?path=/blog/medical-news', { Host: 'evil.example' })).status, 421)
  for (const mxBlocked of ['/cart', '/mx', '/blog/hospital-projects-register', '/blog/unlisted-article-999']) {
    assert.equal((await httpRequest(gwPort, mxBlocked, { Host: mxHost })).status, 503, `MX independent host blocks ${mxBlocked}`)
  }

  // Rollback gateway fails closed on /__hybrid/manifest and /__hybrid/blog-slug across Main AND MX independent host
  for (const reqHost of [host, mxHost]) {
    assert.equal(JSON.parse((await httpRequest(rbPort, '/__hybrid/manifest', { Host: reqHost })).body).enabled, false)
    assert.deepEqual(JSON.parse((await httpRequest(rbPort, '/__hybrid/blog-slug?path=/blog', { Host: reqHost })).body), { approved: false })
    assert.deepEqual(JSON.parse((await httpRequest(rbPort, '/__hybrid/blog-slug?path=/blog/medical-news', { Host: reqHost })).body), { approved: false })
  }
  assert.equal((await httpRequest(rbPort, '/blog', { Host: host })).headers['x-hybrid-owner'], 'legacy-main-page')
  assert.equal((await httpRequest(rbPort, '/mx/blog', { Host: host })).headers['x-hybrid-owner'], 'legacy-mx-page')
  assert.equal((await httpRequest(rbPort, '/blog', { Host: mxHost })).status, 503)

  // Feature-off gateway (blogEnabled=false) must not forward /__hybrid/blog-slug to Nuxt
  const offMainCheck = await httpRequest(offPort, '/__hybrid/blog-slug?path=/blog/medical-news', { Host: host })
  assert.equal(offMainCheck.headers['x-hybrid-owner'], 'legacy-main-page')
  assert.equal((await httpRequest(offPort, '/__hybrid/blog-slug?path=/blog/medical-news', { Host: mxHost })).status, 503)

  // Real Chrome: PC SPA + 404 Head cleanup, AND H5 20-item scroll append / dedupe / retry / refresh / category switch
  await withHostProxy(gwPort, async (proxy) => {
    const browser = await launchBrowserSession(chrome)
    try {
      // 1) PC: /blog/medical-news -> SPA /blog/ultrasound-buying-guide -> SPA 404 Head cleanup
      await browser.navigate(`http://${host}/blog/medical-news`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && !!document.querySelector('[data-testid="blog-list"]')`),
        'blog list hydration'
      )
      const baseline1 = await captureSpaBaseline(browser, proxy)
      await browser.evalInPage(`(() => { const a = document.querySelector('[data-testid="blog-card"] a'); a?.click(); return Boolean(a) })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.pathname === '/blog/ultrasound-buying-guide' && !!document.querySelector('[data-testid="blog-detail"]')`),
        'SPA transition from blog list to blog detail'
      )
      await assertSameDocumentSpa(browser, proxy, baseline1, '/blog/ultrasound-buying-guide')
      const hasBlogPosting = await browser.evalInPage(`[...document.querySelectorAll('script[type="application/ld+json"]')].some(s => s.textContent.includes('"BlogPosting"'))`)
      assert.equal(hasBlogPosting, true, 'detail SPA view must emit BlogPosting JSON-LD')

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

      // 1b) MX independent host SPA transition via /__hybrid/blog-slug must succeed in-app
      await browser.navigate(`http://${mxHost}/blog/medical-news`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && !!document.querySelector('[data-testid="blog-list"]')`),
        'MX independent host blog list hydration'
      )
      const mxBaseline = await captureSpaBaseline(browser, proxy)
      await browser.evalInPage(`(() => { const a = document.querySelector('[data-testid="blog-card"] a'); a?.click(); return Boolean(a) })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.host === ${JSON.stringify(mxHost)} && location.pathname === '/mx/blog/ultrasound-buying-guide' && !!document.querySelector('[data-testid="blog-detail"]')`),
        'MX independent host SPA transition from blog list to dynamic article slug'
      )
      await assertSameDocumentSpa(browser, proxy, mxBaseline, 'mx-host:/blog/ultrasound-buying-guide')

      // 2) H5 mobile (375x812 + mobile UA): 20/batch, duplicate-load guard, failure recovery, pull-to-refresh, category switch
      await browser.send('Emulation.setUserAgentOverride', { userAgent: h5 })
      await browser.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true })

      await browser.navigate(`http://${host}/blog`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && document.querySelectorAll('[data-testid="blog-card"]').length === 20`),
        'H5 initial 20 articles'
      )

      // Rapid double click Load More while page 2 is delayed 180ms -> must issue ONLY ONE page 2 request
      const beforePage2 = mock.calls.length
      await browser.evalInPage(`(() => { const b = document.querySelector('[data-testid="blog-h5-load-more"]'); b?.click(); b?.click(); return Boolean(b) })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelectorAll('[data-testid="blog-card"]').length === 40`),
        'H5 batch 2 appended to 40 articles'
      )
      const page2Calls = mock.calls.slice(beforePage2).filter(c => c.path === '/shop/pm/article/list' && c.body?.pageNum === 2)
      assert.equal(page2Calls.length, 1, 'duplicate-load guard must allow only 1 page 2 request')
      assert.equal(page2Calls[0].body.pageSize, 20)

      // Page 3 fails once (500): must keep all 40 existing articles intact and offer retry button
      await browser.evalInPage(`(() => { document.querySelector('[data-testid="blog-h5-load-more"]')?.click(); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`!!document.querySelector('[data-testid="blog-h5-retry-more"]') && document.querySelectorAll('[data-testid="blog-card"]').length === 40`),
        'H5 batch 3 failure preserves 40 articles and shows retry'
      )

      // Click Retry -> batch 3 succeeds (5 remaining items -> 45 total + finished)
      await browser.evalInPage(`(() => { document.querySelector('[data-testid="blog-h5-retry-more"]')?.click(); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelectorAll('[data-testid="blog-card"]').length === 45 && !!document.querySelector('[data-testid="blog-h5-finished"]')`),
        'H5 batch 3 retry recovers to 45 articles and finished state'
      )

      // Pull-to-refresh resets cleanly back to 20 refreshed articles
      mock.state.refreshGeneration = 1
      await browser.evalInPage(`(() => { document.querySelector('[data-testid="blog-h5-refresh"]')?.click(); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelectorAll('[data-testid="blog-card"]').length === 20 && (document.querySelector('[data-testid="blog-card"]')?.textContent || '').includes('[Refreshed v1]')`),
        'H5 refresh resets cleanly to 20 refreshed articles'
      )

      // Category switch on H5 resets accumulated state cleanly to Medical News (6 articles)
      await browser.evalInPage(`(() => { document.querySelector('.h5-cat-toggle')?.click(); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`[...document.querySelectorAll('.h5-cat-list a')].some(a => a.textContent.includes('Medical News'))`),
        'H5 category menu opens'
      )
      await browser.evalInPage(`(() => { const a = [...document.querySelectorAll('.h5-cat-list a')].find(x => x.textContent.includes('Medical News')); a?.click(); return Boolean(a) })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.pathname === '/blog/medical-news' && document.querySelectorAll('[data-testid="blog-card"]').length === 6 && !!document.querySelector('[data-testid="blog-h5-finished"]')`),
        'H5 category switch resets to 6 Medical News articles'
      )

      // 3) Real legacy dual-dist browser verification when HYBRID_LEGACY_MAIN_DIST & HYBRID_LEGACY_MX_DIST are supplied
      if (usingRealLegacy) {
        const legacyReadyExpr = `(() => {
          const r = document.querySelector('#app')?.__vue_app__?.config?.globalProperties?.$router;
          return !!document.querySelector('#app') && !document.querySelector('#__nuxt') && Boolean(r?.currentRoute?.value?.matched?.length);
        })()`

        await browser.send('Emulation.setUserAgentOverride', { userAgent: pc })
        await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

        for (const prefix of ['', '/mx']) {
          // Load real legacy CSR directly on an unlisted blog slug -> must stay in legacy SPA (#app, NOT #__nuxt)
          await browser.send('Page.navigate', { url: `http://${host}${prefix}/blog/unlisted-article-999` })
          await browser.waitOrThrow(
            () => browser.evalInPage(legacyReadyExpr),
            `real legacy SPA boot at ${prefix}/blog/unlisted-article-999`
          )

          // Unapproved / reserved / abnormal routes stay inside legacy SPA (zero SSR redirect)
          for (const stayLegacy of ['/blog/hospital-projects-register', '/blog-detail?id=305&id=306']) {
            await browser.evalInPage(`(() => { void document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(${JSON.stringify(stayLegacy)}); return true })()`)
            await browser.waitOrThrow(
              () => browser.evalInPage(`!document.querySelector('#__nuxt') && (location.pathname + location.search) === ${JSON.stringify(prefix + stayLegacy)}`),
              `stay in real legacy SPA for ${prefix}${stayLegacy}`
            )
          }

          // Approved dynamic article slug from real legacy SPA -> hands off via permission.ts to Nuxt Blog SSR!
          await browser.evalInPage(`(() => { void document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/blog/ultrasound-buying-guide'); return true })()`)
          await browser.waitOrThrow(
            () => browser.evalInPage(`!!document.querySelector('#__nuxt') && !!document.querySelector('[data-testid="blog-detail"]') && location.pathname === ${JSON.stringify(prefix + '/blog/ultrasound-buying-guide')}`),
            `real legacy CSR -> Nuxt SSR handoff for ${prefix}/blog/ultrasound-buying-guide`
          )

          // Fixed /blog from real legacy SPA -> hands off cleanly to Nuxt Blog SSR!
          await browser.send('Page.navigate', { url: `http://${host}${prefix}/blog/hospital-projects-register` })
          await browser.waitOrThrow(
            () => browser.evalInPage(legacyReadyExpr),
            `real legacy SPA boot at ${prefix}/blog/hospital-projects-register`
          )
          await browser.evalInPage(`(() => { void document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/blog'); return true })()`)
          await browser.waitOrThrow(
            () => browser.evalInPage(`!!document.querySelector('#__nuxt') && !!document.querySelector('[data-testid="blog-list"]') && location.pathname === ${JSON.stringify(prefix + '/blog')}`),
            `real legacy CSR -> Nuxt SSR handoff for ${prefix}/blog`
          )

          // Fixed /blog-detail?id=305 from real legacy SPA -> hands off cleanly to Nuxt Blog SSR!
          await browser.send('Page.navigate', { url: `http://${host}${prefix}/blog/hospital-projects-register` })
          await browser.waitOrThrow(
            () => browser.evalInPage(legacyReadyExpr),
            `real legacy SPA boot for detail handoff at ${prefix}/blog/hospital-projects-register`
          )
          await browser.evalInPage(`(() => { void document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/blog-detail?id=305'); return true })()`)
          await browser.waitOrThrow(
            () => browser.evalInPage(`!!document.querySelector('#__nuxt') && !!document.querySelector('[data-testid="blog-detail"]') && (location.pathname + location.search) === ${JSON.stringify(prefix + '/blog-detail?id=305')}`),
            `real legacy CSR -> Nuxt SSR handoff for ${prefix}/blog-detail?id=305`
          )
        }
      }
    } finally {
      await browser.close()
    }
  })

  // Rollback zero-loop verification with real legacy dual builds in Chrome
  if (usingRealLegacy) {
    const legacyReadyExpr = `(() => {
      const r = document.querySelector('#app')?.__vue_app__?.config?.globalProperties?.$router;
      return !!document.querySelector('#app') && !document.querySelector('#__nuxt') && Boolean(r?.currentRoute?.value?.matched?.length);
    })()`
    await withHostProxy(rbPort, async () => {
      const browser = await launchBrowserSession(chrome)
      try {
        for (const prefix of ['', '/mx']) {
          await browser.send('Page.navigate', { url: `http://${host}${prefix}/blog` })
          await browser.waitOrThrow(
            () => browser.evalInPage(legacyReadyExpr),
            `rollback real legacy SPA at ${prefix}/blog`
          )
          await browser.evalInPage(`(() => { void document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/blog/ultrasound-buying-guide'); return true })()`)
          await browser.waitOrThrow(
            () => browser.evalInPage(`!document.querySelector('#__nuxt') && location.pathname === ${JSON.stringify(prefix + '/blog/ultrasound-buying-guide')}`),
            `rollback stays in real legacy SPA without redirect loop at ${prefix}/blog/ultrasound-buying-guide`
          )
        }
      } finally {
        await browser.close()
      }
    })
  }
})
