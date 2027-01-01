import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { classifyHybridRequest, SSR_LOGICAL_PATHS } from '../config/hybrid-routing.mjs'
import { createHandoffManifest, safeReturnTarget } from '../config/hybrid-handoff.mjs'
import {
  buildLegacyProductActionPath,
  extractRawProductId,
  isLegacyProductDetailRequest,
  parseProductDetailSlugInventory,
  productDetailOwns
} from '../config/product-detail-routing.mjs'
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
const productSlugs = {
  '/medical-imaging/ultrasound-system/probe-71': '71',
  '/medical-imaging/ultrasound-system/monitor-73': ''
}

test('HYBRID-04B local nuxt dev enables product detail while production remains opt-in and server-private', async () => {
  const require = createRequire(import.meta.url)
  const nuxtRequire = createRequire(require.resolve('nuxt/package.json'))
  const { loadNuxtConfig } = await import(pathToFileURL(nuxtRequire.resolve('@nuxt/kit')).href)
  const keys = [
    'NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED',
    'NUXT_PUBLIC_PRODUCT_DETAIL_ENABLED',
    'NUXT_PRODUCT_DETAIL_ALLOW_DYNAMIC_LOOKUP',
    'NUXT_PRODUCT_DETAIL_SLUG_FILE'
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
    assert.equal(devCfg.runtimeConfig.public.productDetailEnabled, true)
    assert.equal(devCfg.runtimeConfig.productDetailAllowDynamicLookup, true)
    assert.equal(devCfg.runtimeConfig.productDetailSlugFile, '')
    assert.equal('productDetailSlugFile' in devCfg.runtimeConfig.public, false, 'slug inventory must stay server-private')

    const prodCfg = await loadNuxtConfig({ cwd: process.cwd(), envName: 'production', dotenv: false, globalRc: false, overrides: { dev: false } })
    assert.equal(prodCfg.runtimeConfig.public.productDetailEnabled, false)
    assert.equal(prodCfg.runtimeConfig.productDetailAllowDynamicLookup, false)

    setFlags(['true', 'true', 'false', '/tmp/product-slugs.json'])
    const enabledProd = await loadNuxtConfig({ cwd: process.cwd(), envName: 'production', dotenv: false, globalRc: false, overrides: { dev: false } })
    assert.equal(enabledProd.runtimeConfig.public.productDetailEnabled, true)
    assert.equal(enabledProd.runtimeConfig.productDetailSlugFile, '/tmp/product-slugs.json')
    assert.equal(enabledProd.runtimeConfig.productDetailAllowDynamicLookup, false)
  } finally {
    setFlags(previous)
  }
})

test('HYBRID-04B scalable slug inventory, exact ownership, legacy action handoff, rollback and Nginx exact hash map', () => {
  // Stress-test scalable O(1) parsing with 2,500 entries (exceeds Windows 32KB env limit if serialized).
  const bulk = Object.fromEntries(Array.from({ length: 2500 }, (_, i) => [`/medical-imaging/item-${i}`, String(1000 + i)]))
  const bulkMap = parseProductDetailSlugInventory(bulk, { catalogCategoryPaths: categoryPaths })
  assert.equal(bulkMap.size, 2500)
  assert.equal(bulkMap.get('/medical-imaging/item-2499'), '3499')

  const slugMap = parseProductDetailSlugInventory(productSlugs, { catalogCategoryPaths: categoryPaths })
  const opts = {
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: true,
    productDetailSlugMap: slugMap
  }
  const classify = (target, extra = {}) => classifyHybridRequest({ host, target, ...opts, ...extra })

  for (const prefix of ['', '/mx']) {
    for (const p of [
      '/product-detail?id=71',
      '/product-detail?id=71&utm_source=google',
      '/medical-imaging/ultrasound-system/probe-71',
      '/medical-imaging/ultrasound-system/probe-71?utm_campaign=q1'
    ]) {
      assert.equal(classify(prefix + p).owner, 'nuxt-page', prefix + p)
      assert.equal(classify(prefix + p, { productDetailEnabled: false }).owner, prefix ? 'legacy-mx-page' : 'legacy-main-page')
      assert.equal(classify(prefix + p, { ssrEnabled: false }).owner, prefix ? 'legacy-mx-page' : 'legacy-main-page')
    }
    // Transaction / points / malformed / duplicate ID / unapproved slug stay on legacy CSR (zero loop).
    for (const p of [
      '/product-detail',
      '/product-detail?id=71&id=72',
      '/product-detail?id=71&legacyAction=quote',
      '/product-detail?id=71&legacyAction=cart',
      '/product-detail?id=71&action=quotation',
      '/product-detail?id=71&pointexchangeFlag=1',
      '/medical-imaging/ultrasound-system/probe-71?legacyAction=config',
      '/medical-imaging/ultrasound-system/unlisted-999'
    ]) {
      assert.equal(classify(prefix + p).owner, prefix ? 'legacy-mx-page' : 'legacy-main-page', prefix + p)
    }
  }

  assert.equal(classify('/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71').owner, 'nuxt-hybrid-check')
  assert.equal(productDetailOwns('/product-detail?id=71', { productDetailEnabled: true, slugMap }), true)
  assert.equal(productDetailOwns('/product-detail?id=71&legacyAction=quote', { productDetailEnabled: true, slugMap }), false)
  assert.equal(isLegacyProductDetailRequest('/product-detail?id=71&action=quotation'), true)
  assert.equal(buildLegacyProductActionPath('71', 'quote', '/mx'), '/mx/product-detail?id=71&legacyAction=quote')

  for (const bad of [
    ['/medical-imaging/ultrasound-system'], // collides with catalog category
    ['/cart'],
    ['/product-detail'],
    ['/mx/probe-71'],
    ['/Probe-71'],
    ['/a/../b'],
    ['/a.js'],
    ['/probe-71', '/probe-71']
  ]) {
    assert.throws(() => parseProductDetailSlugInventory(bad, { catalogCategoryPaths: categoryPaths }), String(bad))
  }

  assert.throws(() => renderHybridNginx({ productDetailEnabled: true }), /requires handoff/)
  const nginxConf = renderHybridNginx({
    handoffEnabled: true,
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: true,
    productDetailSlugPaths: productSlugs
  })
  assert.match(nginxConf, /map_hash_bucket_size 128;/)
  assert.match(nginxConf, /map \$uri \$hybrid_product_slug_owner/)
  assert.match(nginxConf, /"\/medical-imaging\/ultrasound-system\/probe-71" nuxt-page;/)
  assert.match(nginxConf, /"\/mx\/medical-imaging\/ultrasound-system\/probe-71" nuxt-page;/)
  assert.match(nginxConf, /location = \/__hybrid\/product-slug/)
  assert.match(nginxConf, /legacyAction=/)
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
  vars.hybrid_owner = evalNginxMap(maps, 'hybrid_owner', vars)
  vars.hybrid_preserved = evalNginxMap(maps, 'hybrid_preserved', vars)
  vars.hybrid_read_method = evalNginxMap(maps, 'hybrid_read_method', vars)
  vars.hybrid_forbidden_method = evalNginxMap(maps, 'hybrid_forbidden_method', vars)
  vars.hybrid_mx_unsupported = evalNginxMap(maps, 'hybrid_mx_unsupported', vars)
  if (vars.hybrid_host_site === 'reject') return { status: 421 }
  if (vars.hybrid_unsafe === '1') return { status: 400 }
  if (vars.hybrid_raw_owner !== vars.hybrid_normal_owner) return { status: 400 }
  if (vars.hybrid_product_encoded_path === '1') return { status: 400 }
  if (vars.hybrid_forbidden_method === '1') return { status: 405 }
  if (vars.hybrid_mx_unsupported === '1') return { status: 503 }
  if (vars.hybrid_owner === 'missing') return { status: 404 }
  if (vars.hybrid_owner === 'reserved') return { status: 503 }
  if (vars.hybrid_owner === 'redirect-mx') return { status: 308 }
  return { owner: vars.hybrid_owner }
}

test('HYBRID-04B-R1 Node gateway and rendered Nginx maps enforce identical query and path ownership', () => {
  const slugMap = parseProductDetailSlugInventory(productSlugs, { catalogCategoryPaths: categoryPaths })
  const opts = {
    testMxHost: true,
    handoffEnabled: true,
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: true,
    productDetailSlugPaths: productSlugs,
    productDetailSlugMap: slugMap
  }
  const normalConf = renderHybridNginx(opts)
  const rollbackConf = renderHybridNginx({ ...opts, ssrEnabled: false })
  const disabledConf = renderHybridNginx({ ...opts, productDetailEnabled: false })

  const manifestLoc = normalConf.split('location = /__hybrid/manifest {')[1]?.split('\n        }')[0] || ''
  assert.match(manifestLoc, /if \(\$hybrid_host_site = mx\)/, 'manifest must keep MX independent host disabled')
  const activeProductSlugLoc = normalConf.split('location = /__hybrid/product-slug {')[1]?.split('\n        }')[0] || ''
  assert.doesNotMatch(activeProductSlugLoc, /\$hybrid_host_site = mx/, 'active /__hybrid/product-slug must allow MX independent host')
  assert.match(activeProductSlugLoc, /proxy_pass http:\/\/nuxt\$request_uri;/, 'active /__hybrid/product-slug must proxy to Nuxt')
  const rollbackProductSlugLoc = rollbackConf.split('location = /__hybrid/product-slug {')[1]?.split('\n        }')[0] || ''
  assert.match(rollbackProductSlugLoc, /return 200 '\{"approved":false\}';/, 'rollback Nginx must fail closed on /__hybrid/product-slug')
  assert.doesNotMatch(rollbackProductSlugLoc, /proxy_pass/, 'rollback Nginx must not proxy /__hybrid/product-slug')
  assert.doesNotMatch(disabledConf, /location = \/__hybrid\/product-slug/, 'disabled product detail must not emit /__hybrid/product-slug location')

  const normalMaps = parseNginxMaps(normalConf)
  const rollbackMaps = parseNginxMaps(rollbackConf)
  const disabledMaps = parseNginxMaps(disabledConf)

  const cases = [
    // Normal params -> nuxt-page
    ['/product-detail?id=71', 'nuxt-page'],
    ['/product-detail?id=SKU_71-A', 'nuxt-page'],
    ['/product-detail?id=71&utm_source=google&utm_campaign=spring%20sale', 'nuxt-page'],
    ['/product-detail?foo=1&id=71&subid=72&ideal=1', 'nuxt-page'],
    ['/product-detail?id=71&action=other', 'nuxt-page'],
    ['/product-detail?id=71&action=quotation2', 'nuxt-page'],
    ['/product-detail?id=71&legacyAction=', 'nuxt-page'],
    ['/medical-imaging/ultrasound-system/probe-71', 'nuxt-page'],
    ['/medical-imaging/ultrasound-system/probe-71?utm_campaign=spring%20sale', 'nuxt-page'],

    // Duplicate IDs (adjacent, separated, empty, valueless) -> legacy
    ['/product-detail?id=71&id=72', 'legacy'],
    ['/product-detail?id=71&foo=1&id=72', 'legacy'],
    ['/product-detail?id=71&id=', 'legacy'],
    ['/product-detail?id=&id=71', 'legacy'],
    ['/product-detail?id=71&id', 'legacy'],
    ['/product-detail?id&id=71', 'legacy'],
    ['/medical-imaging/ultrasound-system/probe-71?id=71&id=72', 'legacy'],

    // Encoded query params & keys -> legacy (zero divergence between Node and Nginx raw $args)
    ['/product-detail?id=71&action=%71uotation', 'legacy'],
    ['/product-detail?id=71&action=quot%61tion', 'legacy'],
    ['/product-detail?id=%37%31', 'legacy'],
    ['/product-detail?%69d=71', 'legacy'],
    ['/product-detail?id=71&%61ction=quotation', 'legacy'],
    ['/product-detail?id=71&legacy%41ction=quote', 'legacy'],
    ['/product-detail?id=71&pointexchange%46lag=1', 'legacy'],
    ['/medical-imaging/ultrasound-system/probe-71?%61ction=quotation', 'legacy'],

    // Encoded path crossing ownership boundary -> 400 in BOTH
    ['/%70roduct-detail?id=71', '400'],
    ['/medical-imaging/ultrasound-system/%70robe-71', '400'],

    // Missing / invalid IDs -> legacy
    ['/product-detail', 'legacy'],
    ['/product-detail?id=', 'legacy'],
    ['/product-detail?id=71%20', 'legacy'],
    ['/product-detail?id=71/2', 'legacy'],
    [`/product-detail?id=${'a'.repeat(81)}`, 'legacy'],
    ['/product-detail?id=71?extra=1', 'legacy'],

    // Transaction markers & points redemption -> legacy
    ['/product-detail?id=71&legacyAction=login', 'legacy'],
    ['/product-detail?id=71&legacyAction=quote', 'legacy'],
    ['/product-detail?id=71&legacyAction=collect', 'legacy'],
    ['/product-detail?id=71&legacyAction=config', 'legacy'],
    ['/product-detail?id=71&legacyAction=cart', 'legacy'],
    ['/product-detail?id=71&legacyAction=buy', 'legacy'],
    ['/product-detail?id=71&legacyAction=view', 'legacy'],
    ['/product-detail?id=71&legacyAction=%20', 'legacy'],
    ['/product-detail?id=71&action=quotation', 'legacy'],
    ['/product-detail?id=71&action=other&action=quotation', 'legacy'],
    ['/product-detail?id=71&pointexchangeFlag=1', 'legacy'],
    ['/medical-imaging/ultrasound-system/probe-71?legacyAction=config', 'legacy'],
    ['/medical-imaging/ultrasound-system/probe-71?pointexchangeFlag=1', 'legacy'],
    ['/medical-imaging/ultrasound-system/unlisted-999', 'legacy']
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

      // Rollback parity: every nuxt-page rolls back to its site legacy owner
      if (kind === 'nuxt-page') {
        const rbNode = classifyHybridRequest({ host, target, ...opts, ssrEnabled: false })
        const rbNginx = evaluateRenderedNginxRequest(rollbackMaps, target)
        assert.equal(rbNode.owner, legacyOwner, `Rollback Node mismatch for ${target}`)
        assert.equal(rbNginx.owner, legacyOwner, `Rollback Nginx mismatch for ${target}`)
      }
    }
  }

  // HYBRID-05-R2: /__hybrid/product-slug parity across Main, MX subpath query, MX independent host,
  // illegal URLs, rollback, and productDetailEnabled=false negative cases in both Node and Nginx.
  for (const [reqHost, target] of [
    [host, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71'],
    [host, '/__hybrid/product-slug?path=/mx/medical-imaging/ultrasound-system/probe-71'],
    [mxHost, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71'],
    [mxHost, '/__hybrid/product-slug?path=/mx/medical-imaging/ultrasound-system/probe-71']
  ]) {
    const nodeOn = classifyHybridRequest({ host: reqHost, target, ...opts })
    const nginxOn = evaluateRenderedNginxRequest(normalMaps, target, { httpHost: reqHost })
    assert.equal(nodeOn.owner, 'nuxt-hybrid-check', `Node enabled ${reqHost}${target}`)
    assert.equal(nginxOn.owner, 'nuxt-hybrid-check', `Nginx enabled ${reqHost}${target}`)

    const nodeOff = classifyHybridRequest({ host: reqHost, target, ...opts, productDetailEnabled: false })
    const nginxOff = evaluateRenderedNginxRequest(disabledMaps, target, { httpHost: reqHost })
    const expectedOff = reqHost === mxHost ? '503' : 'legacy-main-page'
    assert.equal(nodeOff.status ? String(nodeOff.status) : nodeOff.owner, expectedOff, `Node disabled ${reqHost}${target}`)
    assert.equal(nginxOff.status ? String(nginxOff.status) : nginxOff.owner, expectedOff, `Nginx disabled ${reqHost}${target}`)

    const nodePost = classifyHybridRequest({ host: reqHost, target, method: 'POST', ...opts })
    const nginxPost = evaluateRenderedNginxRequest(normalMaps, target, { httpHost: reqHost, method: 'POST' })
    assert.equal(nodePost.status, 405, `Node POST ${reqHost}${target}`)
    assert.equal(nginxPost.status, 405, `Nginx POST ${reqHost}${target}`)
  }
  for (const reqHost of [host, mxHost]) {
    const encodedCheck = '/__hybrid/%70roduct-slug?path=/medical-imaging/ultrasound-system/probe-71'
    assert.equal(classifyHybridRequest({ host: reqHost, target: encodedCheck, ...opts }).status, 400)
    assert.equal(evaluateRenderedNginxRequest(normalMaps, encodedCheck, { httpHost: reqHost }).status, 400)
  }
  assert.equal(classifyHybridRequest({ host: 'evil.example', target: '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', ...opts }).status, 421)
  assert.equal(evaluateRenderedNginxRequest(normalMaps, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { httpHost: 'evil.example' }).status, 421)
  for (const mxLegacy of ['/cart', '/mx', '/product-detail?id=71&legacyAction=quote', '/medical-imaging/ultrasound-system/unlisted-999']) {
    assert.equal(classifyHybridRequest({ host: mxHost, target: mxLegacy, ...opts }).status, 503, `Node MX legacy ${mxLegacy}`)
    assert.equal(evaluateRenderedNginxRequest(normalMaps, mxLegacy, { httpHost: mxHost }).status, 503, `Nginx MX legacy ${mxLegacy}`)
  }

  assert.equal(extractRawProductId('/product-detail?id=71&utm_campaign=spring%20sale'), '71')
  assert.equal(extractRawProductId('/product-detail?id=%37%31'), '')
  assert.equal(extractRawProductId('/product-detail?id=71&id=72'), '')
  assert.equal(extractRawProductId('/product-detail?id=71&action=%71uotation'), '')
})

test('HYBRID-04B-R1 additive legacy patch contract: login/quote/collect/config/cart/buy handoff with zero auto-writes', async () => {
  const gitattributes = await readFile(new URL('../integrations/legacy/.gitattributes', import.meta.url), 'utf8')
  assert.match(gitattributes, /hybrid-04b-after-hybrid04a\.patch -text -diff/)

  const rawPatch = await readFile(new URL('../integrations/legacy/hybrid-04b-after-hybrid04a.patch', import.meta.url), 'utf8')
  assert.equal(rawPatch.includes('\r\n'), false, 'hybrid-04b patch must remain pure LF')
  assert.match(rawPatch, /diff --git a\/src\/utils\/hybrid-product-action\.ts b\/src\/utils\/hybrid-product-action\.ts/)
  assert.match(rawPatch, /diff --git a\/src\/views\/shop\/adapt\/product\/detail\.vue b\/src\/views\/shop\/adapt\/product\/detail\.vue/)

  // Verify the detail.vue patch hunk calls login/quotation and NEVER auto-invokes write mutations
  const detailDiff = rawPatch.split('diff --git a/src/views/shop/adapt/product/detail.vue')[1] || ''
  const addedLines = detailDiff.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).join('\n')
  assert.match(addedLines, /saveHybridReturn\(/)
  assert.match(addedLines, /dialogStore\.fnDialogLogin\(\{ hybridHandoff: true \}\)/)
  assert.match(addedLines, /router\.replace\('\/login'\)/)
  assert.match(addedLines, /fnQuotation\(productDetailObj\.value\)/)
  assert.doesNotMatch(addedLines, /fnAddShopCart\s*\(|fnSettlement\s*\(|fnCollectFlagChange\s*\(/, 'legacy patch must NEVER auto-execute write mutations')

  // Extract and compile src/utils/hybrid-product-action.ts verbatim from the patch
  const helperSection = rawPatch
    .split('diff --git a/src/utils/hybrid-product-action.ts b/src/utils/hybrid-product-action.ts\n')[1]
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
    stdin: { contents: helperSource, loader: 'ts', resolveDir: process.cwd() },
    bundle: false,
    write: false,
    format: 'esm',
    platform: 'node'
  })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'))

  for (const a of ['login', 'quote', 'collect', 'config', 'cart', 'buy', 'view']) {
    assert.equal(mod.resolveLegacyProductAction({ legacyAction: a }), a)
  }
  assert.equal(mod.resolveLegacyProductAction({ action: 'quotation' }), 'quote')
  assert.equal(mod.resolveLegacyProductAction({ action: ['other', 'quotation'] }), 'quote')
  assert.equal(mod.resolveLegacyProductAction({ legacyAction: 'unknown' }), null)
  assert.equal(mod.resolveLegacyProductAction({}), null)

  for (const a of ['login', 'collect', 'cart', 'buy']) assert.equal(mod.actionRequiresAuth(a), true, a)
  for (const a of ['quote', 'config', 'view', null]) assert.equal(mod.actionRequiresAuth(a), false, String(a))

  const manifest = createHandoffManifest(SSR_LOGICAL_PATHS, true)
  const loginRet = mod.buildPostLoginProductReturn('71', 'login')
  assert.equal(loginRet.fullPath, '/product-detail?id=71&legacyAction=view')
  assert.equal(safeReturnTarget(loginRet.fullPath, manifest), loginRet.fullPath)
  assert.equal(isLegacyProductDetailRequest(loginRet.fullPath), true, 'post-login return must stay on legacy CSR without SSR redirect loop')

  for (const a of ['collect', 'cart', 'buy']) {
    const ret = mod.buildPostLoginProductReturn('71', a)
    assert.equal(ret.fullPath, `/product-detail?id=71&legacyAction=${a}`)
    assert.equal(safeReturnTarget(ret.fullPath, manifest), ret.fullPath)
    assert.equal(isLegacyProductDetailRequest(ret.fullPath), true)
    assert.ok(mod.actionFocusSelectors(a).length > 0)
  }
  assert.deepEqual(mod.actionFocusSelectors('config'), ['.space-between-two-box'])
  assert.deepEqual(mod.actionFocusSelectors('login'), [])
  assert.deepEqual(mod.actionFocusSelectors('quote'), [])
  assert.equal(mod.buildPostLoginProductReturn('', 'login'), null)
  assert.equal(mod.buildPostLoginProductReturn('../evil', 'login'), null)
})

test('HYBRID-04B HTML sanitizer strips XSS, event handlers, iframes, svgs, and unsafe schemes (real compiled TS)', async () => {
  const { build } = await import('esbuild')
  const compiled = await build({
    entryPoints: ['utils/html-sanitize.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm'
  })
  const { sanitizeProductHtml, extractPlainTextExcerpt } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
  )

  const malicious = [
    '<h1>Heading</h1>',
    '<p onclick="alert(1)" style="background:url(javascript:alert(1))">Safe <strong>content</strong></p>',
    '<script>window.__xss=1</script>',
    '<img src="https://cdn.medwish.com/a.jpg" onerror="alert(2)" alt="Probe">',
    '<img src="javascript:alert(3)">',
    '<img src="data:image/svg+xml,<svg onload=alert(4)>">',
    '<a href="javascript:alert(5)">bad1</a>',
    '<a href="&#106;&#97;vascript:alert(6)">bad2</a>',
    '<a href="java&#x09;script:alert(7)">bad3</a>',
    '<a href="https://www.medwish.com/docs/a.pdf" onmouseover="alert(8)">Manual</a>',
    '<iframe src="https://evil.example/frame"></iframe>',
    '<svg onload="alert(9)"><script>alert(10)</script></svg>',
    '<object data="data:text/html,<script>alert(11)</script>">drop me</object>',
    '<table><tr><td colspan="2" onclick="evil()">Spec</td></tr></table>'
  ].join('')

  const cleaned = sanitizeProductHtml(malicious)
  assert.match(cleaned, /<h2>Heading<\/h2>/)
  assert.doesNotMatch(cleaned, /<h1\b/i)
  assert.match(cleaned, /<p>Safe <strong>content<\/strong><\/p>/)
  assert.match(cleaned, /<img src="https:\/\/cdn\.medwish\.com\/a\.jpg" alt="Probe" loading="lazy" decoding="async">/)
  assert.match(cleaned, /<a href="https:\/\/www\.medwish\.com\/docs\/a\.pdf" target="_blank" rel="noopener noreferrer">Manual<\/a>/)
  assert.match(cleaned, /<td colspan="2">Spec<\/td>/)
  assert.doesNotMatch(cleaned, /<script|<iframe|<svg|<object|onerror|onclick|onmouseover|javascript:|style=|data:text\/html|data:image\/svg|window\.__xss|drop me/i)

  const plain = sanitizeProductHtml('Temp < 40C & humidity > 10%')
  assert.equal(plain, 'Temp &lt; 40C &amp; humidity &gt; 10%')
  assert.equal(extractPlainTextExcerpt('<p>Hello <b>Medwish</b><script>bad()</script></p>', 50), 'Hello Medwish')
})

test('HYBRID-04B product detail API contract, SEO fallback, private block, and real-only JSON-LD (real compiled TS)', async () => {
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
    entryPoints: ['api/shop/product-detail.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    plugins: [stubPlugin]
  })
  const jsonLdBuilt = await build({
    entryPoints: ['composables/useProductDetailJsonLd.ts'],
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
      if (url === '/shop/pm/product/getDetailByModel') return { code: 200, data: { id: '71' } }
      if (url === '/shop/pm/product/getDetail') {
        if (opts.query.id === '72') return { code: 200, data: { id: '72', productName: 'SECRET-MEMBER-ITEM', isPrivate: '1', productPrice: 9900 } }
        if (opts.query.id === '74') return { code: 200, data: { id: '74', productName: 'Quote Only Ventilator', productModel: 'V-74', isPrivate: '0' } }
        return {
          code: 200,
          data: {
            id: '71',
            productName: 'Ultrasound Probe',
            productModel: 'P-71',
            brand: 'MedWish Pro',
            productPrice: 150000,
            activityPrice: 120000,
            savePrice: 30000,
            mainImgUrl: 'https://cdn.medwish.com/p71.jpg',
            certCe: 'Y',
            certFda: 'Y',
            warrantyPeriod: '18',
            leastNum: 2,
            productDescribe: '<p>High precision</p><script>evil()</script>',
            productQuantityPriceVoList: [{ id: 't1', quantity: 5, discountUnitPrice: 110000 }],
            productAttrTpInfoList: [{ attrKey: 'Frequency', attrValue: '3.5 MHz' }]
          }
        }
      }
      if (url.startsWith('/shop/pm/product/seo/')) {
        if (url.endsWith('/74')) throw new Error('seo timeout')
        return {
          code: 200,
          data: {
            pageTittle: 'Ultrasound Probe P-71 Medical Device',
            metaDescription: 'Real product SEO description',
            keyWords: 'ultrasound, probe',
            faq: JSON.stringify([{ attrKey: 'Warranty?', attrValue: '18 months.' }])
          }
        }
      }
      throw new Error('unexpected ' + url)
    },
    post: async () => ({ code: 200, rows: [] })
  }

  // Slug with idHint skips getDetailByModel and runs getDetail + seo in parallel
  const withHint = await apiLib.fetchProductDetail(mockApi, {
    modelSlug: 'probe-71',
    idHint: '71',
    siteId: 0,
    signal: new AbortController().signal,
    timeout: 2000
  })
  assert.equal(withHint.status, 'ok')
  assert.equal(calls.some(c => c.url === '/shop/pm/product/getDetailByModel'), false)
  assert.ok(calls.every(c => c.opts.withToken === false && c.opts.fetchOptions.retry === 0))
  assert.equal(withHint.product.seoTitle, 'Ultrasound Probe P-71 Medical Device')
  assert.doesNotMatch(withHint.product.descriptionHtml, /<script|evil/i)
  assert.deepEqual(withHint.product.faq, [{ name: 'Warranty?', text: '18 months.' }])

  // Private product blocked on anonymous SSR
  const priv = await apiLib.fetchProductDetail(mockApi, { id: '72', siteId: 0, signal: new AbortController().signal, timeout: 2000 })
  assert.equal(priv.status, 'restricted')
  assert.equal(priv.product, null)

  // SEO failure still yields valid HTTP-200 product without fabricated Offer when price is null
  const quoteOnly = await apiLib.fetchProductDetail(mockApi, { id: '74', siteId: 1, signal: new AbortController().signal, timeout: 2000 })
  assert.equal(quoteOnly.status, 'ok')
  assert.deepEqual(quoteOnly.product.deliveryWays, ['DDU'])

  const schemaWithPrice = jsonLdLib.buildProductDetailJsonLd({
    product: withHint.product,
    canonicalUrl: 'https://www.medwish.com/medical-imaging/ultrasound-system/probe-71',
    siteCode: 'main',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'P-71', path: '' }],
    currency: 'USD',
    currencyRates: { USD: 1, MXN: 20 },
    exchangeRateLoaded: false
  })
  const prodNode = schemaWithPrice['@graph'].find(n => n['@type'] === 'Product')
  assert.equal(prodNode.offers.price, '1200.00')
  assert.equal(prodNode.offers.priceCurrency, 'USD')
  assert.equal('aggregateRating' in prodNode, false, 'must never fabricate aggregateRating')
  assert.equal('availability' in prodNode.offers, false, 'must never fabricate availability')

  // MXN without reliable loaded exchange rate MUST omit Offer (never emit USD or fallback rate 20)
  const schemaMxnUnloaded = jsonLdLib.buildProductDetailJsonLd({
    product: withHint.product,
    canonicalUrl: 'https://www.medwish.com/mx/medical-imaging/ultrasound-system/probe-71',
    siteCode: 'mx',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'P-71', path: '' }],
    currency: 'MXN',
    currencyRates: { USD: 1, MXN: 20 },
    exchangeRateLoaded: false
  })
  const mxnUnloadedNode = schemaMxnUnloaded['@graph'].find(n => n['@type'] === 'Product')
  assert.equal('offers' in mxnUnloadedNode, false, 'unloaded MXN exchange rate must omit Offer')

  // MXN with reliable loaded exchange rate (18.5) emits matching MXN Offer (1200 * 18.5 = 22200.00)
  const schemaMxnLoaded = jsonLdLib.buildProductDetailJsonLd({
    product: withHint.product,
    canonicalUrl: 'https://www.medwish.com/mx/medical-imaging/ultrasound-system/probe-71',
    siteCode: 'mx',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'P-71', path: '' }],
    currency: 'MXN',
    currencyRates: { USD: 1, MXN: 18.5 },
    exchangeRateLoaded: true
  })
  const mxnLoadedNode = schemaMxnLoaded['@graph'].find(n => n['@type'] === 'Product')
  assert.equal(mxnLoadedNode.offers.priceCurrency, 'MXN')
  assert.equal(mxnLoadedNode.offers.price, '22200.00')

  // Invalid / zero MXN rate even when exchangeRateLoaded=true must still omit Offer
  const schemaMxnBadRate = jsonLdLib.buildProductDetailJsonLd({
    product: withHint.product,
    canonicalUrl: 'https://www.medwish.com/mx/product-detail?id=71',
    siteCode: 'mx',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'P-71', path: '' }],
    currency: 'MXN',
    currencyRates: { USD: 1, MXN: 0 },
    exchangeRateLoaded: true
  })
  assert.equal('offers' in schemaMxnBadRate['@graph'].find(n => n['@type'] === 'Product'), false)

  const schemaQuoteOnly = jsonLdLib.buildProductDetailJsonLd({
    product: quoteOnly.product,
    canonicalUrl: 'https://www.medwish.com/mx/product-detail?id=74',
    siteCode: 'mx',
    breadcrumbs: [{ name: 'Home', path: '/' }, { name: 'V-74', path: '' }],
    currency: 'USD',
    currencyRates: { USD: 1, MXN: 18.5 },
    exchangeRateLoaded: true
  })
  const quoteNode = schemaQuoteOnly['@graph'].find(n => n['@type'] === 'Product')
  assert.equal('offers' in quoteNode, false, 'missing price must omit Offer')
  assert.equal('aggregateRating' in quoteNode, false)
})

test('HYBRID-04B runtime router registers fixed + guarded slug routes only when enabled', async () => {
  const { build } = await import('esbuild')
  const compiled = await build({
    entryPoints: ['config/product-detail-router.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm'
  })
  const { resolveProductDetailRouteRecords } = await import(
    'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64')
  )
  const { createRouter, createMemoryHistory } = await import('vue-router')
  const comp = {}
  const base = [
    { path: '/', name: 'index', component: comp },
    { path: '/mx', name: 'mx-index', component: comp, meta: { site: 'mx' }, alias: '/mx/index' },
    { path: '/about-medwish', name: 'about-medwish', component: comp },
    { path: '/product-detail', name: 'product-detail', component: comp },
    { path: '/mx/product-detail', name: 'mx-product-detail', component: comp, meta: { site: 'mx' } }
  ]

  const offRoutes = resolveProductDetailRouteRecords(base, { productDetailEnabled: false })
  const offRouter = createRouter({ history: createMemoryHistory(), routes: offRoutes })
  assert.equal(offRouter.resolve('/product-detail').matched.length, 0)
  assert.equal(offRouter.resolve('/mx/product-detail').matched.length, 0)
  assert.equal(offRouter.resolve('/medical-imaging/ultrasound-system/probe-71').matched.length, 0)

  const onRoutes = resolveProductDetailRouteRecords(base, { productDetailEnabled: true })
  const onRouter = createRouter({ history: createMemoryHistory(), routes: onRoutes })
  assert.equal(onRouter.resolve('/product-detail').name, 'product-detail')
  assert.equal(onRouter.resolve('/mx/product-detail').name, 'mx-product-detail')
  assert.equal(onRouter.resolve('/about-medwish').name, 'about-medwish', 'static routes keep higher precedence')
  assert.equal(onRouter.resolve('/medical-imaging/ultrasound-system/probe-71').name, 'product-detail-slug')
  const mxSlug = onRouter.resolve('/mx/medical-imaging/ultrasound-system/probe-71')
  assert.equal(mxSlug.name, 'mx-product-detail-slug')
  assert.equal(mxSlug.meta.site, 'mx')
  assert.equal(onRouter.resolve('/PRODUCT-UPPERCASE').matched.length, 0)
  assert.ok(onRouter.getRoutes().every(r => !r.path.includes(':pathMatch') && !r.path.includes('(.*)')))
  assert.equal(base.length, 5, 'never mutate shared generated route records')
})

const categoryTree = [
  { id: 10, label: 'Medical Imaging', langCode: 'medical-imaging', children: [{ id: 11, label: 'Ultrasound System', langCode: 'ultrasound-system' }] }
]
const envelope = data => ({ code: 200, data })

async function startDetailMock() {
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
      if (url.pathname.endsWith('/ProductTypeTree')) result = envelope(categoryTree)
      else if (url.pathname.endsWith('/articleCategory/listTree')) result = envelope([])
      else if (url.pathname.endsWith('/rates/getLatest')) result = envelope({ exchangeRate: 18.5 })
      else if (url.pathname === '/shop/pm/product/getDetailByModel') {
        const model = url.searchParams.get('model')
        if (model === 'probe-71') result = envelope({ id: '71' })
        else if (model === 'monitor-73') result = envelope({ id: '73' })
        else result = envelope(null)
      } else if (url.pathname === '/shop/pm/product/getDetail') {
        const id = url.searchParams.get('id')
        const isMx = url.searchParams.get('exNation') === '1'
        if (id === '500') { res.writeHead(500).end(); return }
        if (id === '404') result = envelope(null)
        else if (id === '72') {
          result = envelope({
            id: '72',
            productName: 'PRIVATE-SECRET-DEVICE',
            productModel: 'PRIV-72',
            isPrivate: '1',
            productPrice: 88888
          })
        } else if (id === '71' || id === '73') {
          result = envelope({
            id,
            productName: isMx ? `MX Ultrasound Probe ${id}` : `Public Ultrasound Probe ${id}`,
            productModel: `P-${id}`,
            brand: 'MedWish Clinical',
            langCode: id === '71' ? 'probe-71' : 'monitor-73',
            productTypes: '11',
            isPrivate: '0',
            productPrice: 150000,
            activityPrice: 125000,
            savePrice: 25000,
            mainImgUrl: 'https://cdn.medwish.com/probe-71.jpg',
            productMediumInfoList: [
              { id: 'm1', fileUrl: 'https://cdn.medwish.com/probe-71.jpg', fileType: 'image' },
              { id: 'm2', fileUrl: 'https://cdn.medwish.com/probe-71-side.jpg', fileType: 'image' }
            ],
            productQuantityPriceVoList: [
              { id: 'q1', quantity: 5, discountUnitPrice: 118000 },
              { id: 'q2', quantity: 10, discountUnitPrice: 110000 }
            ],
            warrantyPeriod: '18',
            certCe: 'Y',
            certFda: 'Y',
            leastNum: 2,
            leadTime: '7-10',
            productDescribe: '<p>Clinical grade probe.</p><script>window.__xssPwn=1</script><iframe src="https://evil.example"></iframe><img src="x" onerror="alert(1)">',
            productAttrTpInfoList: [{ attrKey: 'Frequency', attrValue: '3.5 MHz' }],
            productSelectionKeyVOList: [{ selectionKey: 'Probe Type', productSelectionVoList: [{ id: 's1', selectionValue: 'Convex' }] }],
            colorPages: JSON.stringify([{ fileName: 'Brochure PDF', fileUrl: 'https://cdn.medwish.com/p71.pdf' }])
          })
        } else {
          result = envelope(null)
        }
      } else if (url.pathname.startsWith('/shop/pm/product/seo/')) {
        if (url.pathname.endsWith('/73')) { res.writeHead(500).end(); return }
        result = envelope({
          pageTittle: 'Ultrasound Probe P-71 Specification',
          metaDescription: 'Public clinical ultrasound probe description.',
          keyWords: 'ultrasound probe, medical imaging',
          faq: JSON.stringify([{ attrKey: 'Is CE included?', attrValue: 'Yes, CE & FDA certified.' }])
        })
      } else if (url.pathname === '/shop/pm/hospitalSolution/product/recommendations') {
        result = {
          code: 200,
          rows: [
            {
              id: '88',
              productName: 'Hospital Cart',
              productModel: 'C-88',
              mainImgUrl: 'https://cdn.medwish.com/cart-88.jpg',
              productPrice: 45000,
              solutionId: '6',
              solutionName: 'Imaging Suite',
              isPrivate: '0'
            }
          ]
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

test('HYBRID-04B production Nitro six-cell SSR, file-based slug inventory, XSS, privacy, 404/503 and concurrency', { timeout: 60000 }, async (t) => {
  const mock = await startDetailMock()
  const tempDir = await mkdtemp(join(tmpdir(), 'medwish-pdp-slugs-'))
  const slugFile = join(tempDir, 'product-slugs.json')
  await writeFile(slugFile, JSON.stringify(productSlugs), 'utf8')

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
    NUXT_PUBLIC_CATALOG_ENABLED: 'true',
    NUXT_PUBLIC_CATALOG_CATEGORY_PATHS: JSON.stringify(categoryPaths),
    NUXT_PUBLIC_PRODUCT_DETAIL_ENABLED: 'true',
    NUXT_PRODUCT_DETAIL_SLUG_FILE: slugFile
  })

  const get = (p, hostname = host, ua = pc, cred = 'A', extraCookie = '') =>
    httpRequest(server.port, p, {
      Host: hostname,
      'User-Agent': ua,
      Cookie: [`shop_Admin-Token=secret-cookie-${cred}`, extraCookie].filter(Boolean).join('; '),
      Authorization: `secret-auth-${cred}`
    })

  const parseProductJsonLd = (html) => {
    const matches = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    for (const m of matches) {
      try {
        const parsed = JSON.parse(m[1])
        const graph = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : []
        const prod = graph.find(n => n?.['@type'] === 'Product')
        if (prod) return prod
      } catch { /* ignore non-product scripts */ }
    }
    return null
  }

  // Six cells (Main, /mx, mx.medwish.test x PC/H5) for both fixed ID and file-backed slug URLs
  for (const [hostname, prefix, site] of [[host, '', 'main'], [host, '/mx', 'mx'], ['mx.medwish.test', '', 'mx']]) {
    for (const ua of [pc, h5]) {
      for (const mode of ['fixed', 'slug']) {
        const path = mode === 'fixed'
          ? `${prefix}/product-detail?id=71&utm_source=google`
          : `${prefix}/medical-imaging/ultrasound-system/probe-71?utm_source=google`
        const start = mock.calls.length
        const res = await get(path, hostname, ua)
        assert.equal(res.status, 200, `${hostname}${path}: ${res.body.slice(0, 400)}`)
        assert.equal(res.headers['cache-control'], 'private, no-store')
        const body = visible(res.body)
        assert.match(body, /data-testid="product-detail"/)
        assert.match(body, new RegExp(`data-site-code="${site}"`))
        assert.match(body, new RegExp(site === 'mx' ? 'MX Ultrasound Probe 71' : 'Public Ultrasound Probe 71'))
        assert.match(body, /Clinical grade probe\./)
        assert.match(body, /3\.5 MHz/)
        assert.match(body, /Is CE included\?/)
        assert.doesNotMatch(body, /window\.__xssPwn|<iframe|onerror=/i)
        assert.doesNotMatch(res.body, /aggregateRating|Verified Purchase|secret-cookie|secret-auth|monitor-73/)
        assert.match(res.body, /"@type":"Product"/)
        assert.match(res.body, /"@type":"BreadcrumbList"/)
        assert.match(res.body, /"@type":"FAQPage"/)
        const prodSchema = parseProductJsonLd(res.body)
        assert.ok(prodSchema, 'Product JSON-LD node must exist')
        if (site === 'main') {
          assert.equal(prodSchema.offers?.priceCurrency, 'USD')
          assert.equal(prodSchema.offers?.price, '1250.00')
        } else {
          assert.equal('offers' in prodSchema, false, 'MX SSR without loaded exchange rate must omit inaccurate Offer')
        }
        const expectedCanonical = mode === 'fixed'
          ? `https://www.medwish.com${site === 'mx' ? '/mx' : ''}/product-detail?id=71`
          : `https://www.medwish.com${site === 'mx' ? '/mx' : ''}/medical-imaging/ultrasound-system/probe-71`
        assert.ok(res.body.includes(`rel="canonical" href="${expectedCanonical}"`), expectedCanonical)

        const slice = mock.calls.slice(start)
        assert.ok(slice.every(c => !c.authorization && !c.cookie))
        assert.equal(slice.filter(c => c.path === '/shop/pm/product/getDetail').length, 1)
        assert.equal(slice.filter(c => c.path === '/shop/pm/product/getDetail')[0].query.exNation, site === 'mx' ? '1' : '0')
        assert.equal(slice.filter(c => c.path === '/shop/pm/hospitalSolution/product/recommendations').length, 0, 'recommendations must not block SSR')
      }
    }
  }

  // Currency cookie overrides: Main+MXN omits Offer during SSR; MX+USD emits USD Offer matching display
  const mainMxnCookieRes = await get('/product-detail?id=71', host, pc, 'C1', 'mw_currency_main=MXN')
  assert.equal(mainMxnCookieRes.status, 200)
  assert.equal('offers' in parseProductJsonLd(mainMxnCookieRes.body), false, 'Main SSR with MXN cookie must omit Offer when rate is not loaded')

  const mxUsdCookieRes = await get('/mx/product-detail?id=71', host, pc, 'C2', 'mw_currency_mx=USD')
  assert.equal(mxUsdCookieRes.status, 200)
  assert.equal(parseProductJsonLd(mxUsdCookieRes.body)?.offers?.priceCurrency, 'USD')
  assert.equal(parseProductJsonLd(mxUsdCookieRes.body)?.offers?.price, '1250.00')

  // Slug without idHint resolves via getDetailByModel and survives SEO 500
  const slugNoHint = await get('/medical-imaging/ultrasound-system/monitor-73')
  assert.equal(slugNoHint.status, 200)
  assert.match(visible(slugNoHint.body), /Public Ultrasound Probe 73/)

  // 8 concurrent interleaved Main/MX requests with unique credentials
  const concurrent = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      get(i % 2 ? '/mx/medical-imaging/ultrasound-system/probe-71' : '/medical-imaging/ultrasound-system/probe-71', host, pc, String(i))
    )
  )
  for (let i = 0; i < concurrent.length; i += 1) {
    assert.equal(concurrent[i].status, 200)
    assert.match(visible(concurrent[i].body), i % 2 ? /MX Ultrasound Probe 71/ : /Public Ultrasound Probe 71/)
    assert.doesNotMatch(concurrent[i].body, /secret-cookie|secret-auth|PRIVATE-SECRET-DEVICE/)
  }

  // Private product blocked on anonymous SSR (404 + noindex + zero leakage + login handoff link)
  const privRes = await get('/product-detail?id=72')
  assert.equal(privRes.status, 404)
  assert.match(privRes.body, /noindex, nofollow/)
  assert.doesNotMatch(privRes.body, /PRIVATE-SECRET-DEVICE|PRIV-72|88888/)
  assert.ok(privRes.body.includes('href="/product-detail?id=72&amp;legacyAction=login"'), 'restricted page must link to legacyAction=login')

  const mxPrivRes = await get('/mx/product-detail?id=72')
  assert.equal(mxPrivRes.status, 404)
  assert.ok(mxPrivRes.body.includes('href="/mx/product-detail?id=72&amp;legacyAction=login"'), 'MX restricted page must keep /mx prefix')

  // Missing product (404 + noindex)
  const missingRes = await get('/product-detail?id=404')
  assert.equal(missingRes.status, 404)
  assert.match(missingRes.body, /noindex, nofollow/)
  assert.doesNotMatch(missingRes.body, /rel="canonical"/)

  // Backend 500 (503 + Retry-After + noindex + no canonical)
  const errRes = await get('/product-detail?id=500')
  assert.equal(errRes.status, 503)
  assert.equal(errRes.headers['retry-after'], '30')
  assert.match(errRes.body, /noindex, nofollow/)
  assert.doesNotMatch(errRes.body, /rel="canonical"/)

  // Unlisted slug, legacyAction, pointexchangeFlag, duplicate/missing IDs => 404 with ZERO detail API calls
  const beforeUnmatched = mock.calls.filter(c => c.path.includes('/product/getDetail')).length
  for (const p of [
    '/unlisted-slug-path',
    '/medical-imaging/ultrasound-system/not-approved-99',
    '/product-detail',
    '/product-detail?id=71&id=72',
    '/product-detail?id=71&action=%71uotation',
    '/product-detail?id=%37%31',
    '/product-detail?id=71&legacyAction=quote',
    '/product-detail?id=71&action=quotation',
    '/product-detail?id=71&pointexchangeFlag=1'
  ]) {
    const r = await get(p)
    assert.equal(r.status, 404, p)
  }
  assert.equal(mock.calls.filter(c => c.path.includes('/product/getDetail')).length, beforeUnmatched, 'unmatched/legacy URLs must not query product detail API')

  // O(1) client slug check endpoint
  const slugOk = await get('/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71')
  assert.deepEqual(JSON.parse(slugOk.body), { approved: true, idHint: '71' })
  const slugNo = await get('/__hybrid/product-slug?path=/unlisted-slug')
  assert.deepEqual(JSON.parse(slugNo.body), { approved: false })
  const slugLegacy = await get('/__hybrid/product-slug?path=/product-detail?id=71%26legacyAction=quote')
  assert.deepEqual(JSON.parse(slugLegacy.body), { approved: false })

  // Home page after detail has zero leaked product Head/JSON-LD
  const homeRes = await get('/')
  assert.equal(homeRes.status, 200)
  assert.doesNotMatch(homeRes.body, /Ultrasound Probe P-71 Specification|"@type":"Product"/)
  assert.ok(mock.calls.every(c => !c.authorization && !c.cookie))
})

test('HYBRID-04B production defaults keep /product-detail and product slugs returning 404 on direct Nitro', async (t) => {
  const server = await startNitroServer({ NUXT_MX_HOSTS: 'mx.medwish.test' })
  t.after(() => server.stop())
  for (const p of ['/product-detail?id=71', '/mx/product-detail?id=71', '/medical-imaging/ultrasound-system/probe-71']) {
    const r = await httpRequest(server.port, p, { Host: host })
    assert.equal(r.status, 404, p)
  }
  for (const reqHost of [host, mxHost]) {
    for (const checkPath of ['/__hybrid/product-slug?path=/product-detail?id=71', '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71']) {
      const r = await httpRequest(server.port, checkPath, { Host: reqHost })
      assert.equal(r.status, 200, `${reqHost}${checkPath}`)
      assert.deepEqual(JSON.parse(r.body), { approved: false }, `${reqHost}${checkPath} must fail closed when product detail SSR is off`)
    }
  }
})

test('HYBRID-04B live gateway handoff (zero loop) + real Chrome hydration, tabs, recommendations & SPA 404 Head cleanup', { timeout: 90000 }, async (t) => {
  const chrome = findChrome()
  assert.ok(chrome, 'real Chrome/Edge required')
  const mock = await startDetailMock()
  const baseDir = await mkdtemp(join(tmpdir(), 'medwish-pdp-gw-'))
  const slugFile = join(baseDir, 'product-slugs.json')
  await writeFile(slugFile, JSON.stringify(productSlugs), 'utf8')
  const distDirs = {}
  for (const site of ['main', 'mx']) {
    const d = join(baseDir, site)
    await mkdir(join(d, 'assets'), { recursive: true })
    await writeFile(join(d, 'index.html'), `<html><body>LEGACY_CSR_${site.toUpperCase()}</body></html>`)
    distDirs[`${site}Dist`] = d
  }

  let nitro
  let gateway
  let rollbackGateway
  let disabledPdpGateway
  t.after(async () => {
    if (gateway?.listening) await new Promise(r => { gateway.close(r); gateway.closeAllConnections() })
    if (rollbackGateway?.listening) await new Promise(r => { rollbackGateway.close(r); rollbackGateway.closeAllConnections() })
    if (disabledPdpGateway?.listening) await new Promise(r => { disabledPdpGateway.close(r); disabledPdpGateway.closeAllConnections() })
    await nitro?.stop()
    await mock.stop()
    await rm(baseDir, { recursive: true, force: true })
  })

  nitro = await startNitroServer({
    NUXT_MX_HOSTS: 'mx.medwish.test',
    NUXT_API_INTERNAL_BASE: `http://127.0.0.1:${mock.port}`,
    NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED: 'true',
    NUXT_PUBLIC_CATALOG_ENABLED: 'true',
    NUXT_PUBLIC_CATALOG_CATEGORY_PATHS: JSON.stringify(categoryPaths),
    NUXT_PUBLIC_PRODUCT_DETAIL_ENABLED: 'true',
    NUXT_PRODUCT_DETAIL_SLUG_FILE: slugFile
  })
  gateway = await createHybridGateway({
    ...distDirs,
    nuxtOrigin: `http://127.0.0.1:${nitro.port}`,
    devApiOrigin: `http://127.0.0.1:${mock.port}`,
    testMxHost: true,
    handoffEnabled: true,
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: true,
    productDetailSlugFile: slugFile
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
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: true,
    productDetailSlugFile: slugFile
  })
  rollbackGateway.listen(0, '127.0.0.1')
  await once(rollbackGateway, 'listening')
  const rbPort = rollbackGateway.address().port

  disabledPdpGateway = await createHybridGateway({
    ...distDirs,
    nuxtOrigin: `http://127.0.0.1:${nitro.port}`,
    devApiOrigin: `http://127.0.0.1:${mock.port}`,
    testMxHost: true,
    handoffEnabled: true,
    catalogEnabled: true,
    catalogCategoryPaths: categoryPaths,
    productDetailEnabled: false
  })
  disabledPdpGateway.listen(0, '127.0.0.1')
  await once(disabledPdpGateway, 'listening')
  const offPort = disabledPdpGateway.address().port

  // Gateway routes public product detail to Nuxt and transaction markers straight to legacy CSR
  const ssrDoc = await httpRequest(gwPort, '/medical-imaging/ultrasound-system/probe-71', { Host: host, 'User-Agent': pc })
  assert.equal(ssrDoc.status, 200)
  assert.equal(ssrDoc.headers['x-hybrid-owner'], 'nuxt-page')
  assert.match(visible(ssrDoc.body), /Public Ultrasound Probe 71/)

  for (const prefix of ['', '/mx']) {
    const expectedOwner = prefix ? 'legacy-mx-page' : 'legacy-main-page'
    const expectedMarker = prefix ? /LEGACY_CSR_MX/ : /LEGACY_CSR_MAIN/
    for (const legacyUrl of [
      '/product-detail?id=71&id=72',
      '/product-detail?id=71&action=%71uotation',
      '/product-detail?id=%37%31',
      '/product-detail?id=71&legacyAction=login',
      '/product-detail?id=71&legacyAction=quote',
      '/product-detail?id=71&legacyAction=collect',
      '/product-detail?id=71&legacyAction=config',
      '/product-detail?id=71&legacyAction=cart',
      '/product-detail?id=71&legacyAction=buy',
      '/product-detail?id=71&action=quotation',
      '/product-detail?id=71&pointexchangeFlag=1',
      '/medical-imaging/ultrasound-system/unlisted-sku'
    ]) {
      const r = await httpRequest(gwPort, prefix + legacyUrl, { Host: host })
      assert.equal(r.status, 200, prefix + legacyUrl)
      assert.equal(r.headers['x-hybrid-owner'], expectedOwner, prefix + legacyUrl)
      assert.match(r.body, expectedMarker)
    }
  }

  // HYBRID-05-R2: /__hybrid/product-slug works on Main, MX subpath query, AND MX independent host,
  // while MX independent host keeps manifest disabled (no legacy CSR handoff), rejects illegal/legacy routes,
  // and fails closed on rollback or feature-off.
  for (const [reqHost, checkTarget, expectedJson] of [
    [host, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { approved: true, idHint: '71' }],
    [host, '/__hybrid/product-slug?path=/mx/medical-imaging/ultrasound-system/probe-71', { approved: true, idHint: '71' }],
    [mxHost, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { approved: true, idHint: '71' }],
    [mxHost, '/__hybrid/product-slug?path=/mx/medical-imaging/ultrasound-system/probe-71', { approved: true, idHint: '71' }],
    [mxHost, '/__hybrid/product-slug?path=/product-detail?id=71', { approved: true }],
    [mxHost, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/unlisted-sku', { approved: false }],
    [mxHost, '/__hybrid/product-slug?path=/product-detail?id=71%26legacyAction=quote', { approved: false }],
    [mxHost, '/__hybrid/product-slug?path=/product-detail?id=71%26id=72', { approved: false }]
  ]) {
    const r = await httpRequest(gwPort, checkTarget, { Host: reqHost })
    assert.equal(r.status, 200, `${reqHost}${checkTarget}`)
    assert.equal(r.headers['x-hybrid-owner'], 'nuxt-hybrid-check', `${reqHost}${checkTarget}`)
    assert.deepEqual(JSON.parse(r.body), expectedJson, `${reqHost}${checkTarget}`)
  }
  assert.equal(JSON.parse((await httpRequest(gwPort, '/__hybrid/manifest', { Host: host })).body).enabled, true)
  assert.equal(JSON.parse((await httpRequest(gwPort, '/__hybrid/manifest', { Host: mxHost })).body).enabled, false)
  assert.equal((await httpRequest(gwPort, '/__hybrid/%70roduct-slug?path=/medical-imaging/ultrasound-system/probe-71', { Host: mxHost })).status, 400)
  assert.equal((await httpRequest(gwPort, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { Host: mxHost }, 'POST')).status, 405)
  assert.equal((await httpRequest(gwPort, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { Host: 'evil.example' })).status, 421)
  for (const mxBlocked of ['/cart', '/mx', '/product-detail?id=71&legacyAction=quote', '/medical-imaging/ultrasound-system/unlisted-sku']) {
    assert.equal((await httpRequest(gwPort, mxBlocked, { Host: mxHost })).status, 503, `MX independent host blocks ${mxBlocked}`)
  }

  for (const reqHost of [host, mxHost]) {
    assert.equal(JSON.parse((await httpRequest(rbPort, '/__hybrid/manifest', { Host: reqHost })).body).enabled, false)
    assert.deepEqual(JSON.parse((await httpRequest(rbPort, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { Host: reqHost })).body), { approved: false })
  }
  assert.equal((await httpRequest(rbPort, '/medical-imaging/ultrasound-system/probe-71', { Host: mxHost })).status, 503)

  const offMainCheck = await httpRequest(offPort, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { Host: host })
  assert.equal(offMainCheck.headers['x-hybrid-owner'], 'legacy-main-page')
  assert.equal((await httpRequest(offPort, '/__hybrid/product-slug?path=/medical-imaging/ultrasound-system/probe-71', { Host: mxHost })).status, 503)

  // Real Chrome browser checks through the live hybrid gateway: hydration, recommendations,
  // tab switching, SPA 404 Head cleanup, and MX client exchange-rate JSON-LD Offer sync
  await withHostProxy(gwPort, async (proxy) => {
    const browser = await launchBrowserSession(chrome)
    try {
      await browser.navigate(`http://${host}/medical-imaging/ultrasound-system/probe-71`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && !!document.querySelector('[data-testid="product-detail"]')`),
        'product detail hydration'
      )
      // Verify quote CTA points to legacyAction=quote (zero loop)
      const quoteHref = await browser.evalInPage(`document.querySelector('[data-testid="pdp-cta-quote"]')?.getAttribute('href')`)
      assert.equal(quoteHref, '/product-detail?id=71&legacyAction=quote')

      // Switch to Specifications tab
      await browser.evalInPage(`(() => { const btn = [...document.querySelectorAll('.tab-btn')].find(b => b.textContent.includes('Specifications')); btn?.click(); return Boolean(btn) })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('[data-testid="pdp-specs"]')?.classList.contains('active')`),
        'specifications tab activation'
      )

      // SPA transition to unmatched 404 must restore exact original 404 Head contract with zero stale Product JSON-LD
      const baseline = await captureSpaBaseline(browser, proxy)
      await browser.evalInPage(`(() => { void document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.push('/non-exist-page-test'); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.pathname === '/non-exist-page-test' && document.title.startsWith('404 - Page Not Found')`),
        'SPA 404 transition from product detail'
      )
      await assertSameDocumentSpa(browser, proxy, baseline, '/non-exist-page-test')
      const headSnap = normalizeBrowserSnapshot(await getSettledHeadSnapshot(browser))
      assertHeadContract(headSnap, buildExpectedHead({ host, path: '/non-exist-page-test', siteCode: 'main', routeKind: '404', statusCode: 404 }), 'product-detail -> 404')
      const hasStaleProductSchema = await browser.evalInPage(`[...document.querySelectorAll('script[type="application/ld+json"]')].some(s => s.textContent.includes('"Product"'))`)
      assert.equal(hasStaleProductSchema, false, '404 must not retain stale Product JSON-LD')

      // MX hydration via gateway: once real exchange rate (18.5) loads client-side,
      // JSON-LD Offer populates in MXN matching visible Mex$23,125.00
      await browser.navigate(`http://${host}/mx/product-detail?id=71`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`(() => {
          const priceText = document.querySelector('[data-testid="pdp-price"]')?.textContent || '';
          const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
          const prod = scripts.map(s => { try { return JSON.parse(s.textContent) } catch { return null } })
            .flatMap(d => Array.isArray(d?.['@graph']) ? d['@graph'] : [])
            .find(n => n?.['@type'] === 'Product');
          return priceText.includes('23,125.00') && prod?.offers?.priceCurrency === 'MXN' && prod?.offers?.price === '23125.00';
        })()`),
        'MX client exchange-rate JSON-LD Offer synchronization'
      )
      // MX independent host SPA transition to dynamic product slug via /__hybrid/product-slug
      await browser.navigate(`http://${mxHost}/product-detail?id=71`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false && !!document.querySelector('[data-testid="product-detail"]')`),
        'MX independent host product detail hydration'
      )
      const mxPdpBaseline = await captureSpaBaseline(browser, proxy)
      await browser.evalInPage(`(() => { void document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.push('/medical-imaging/ultrasound-system/probe-71'); return true })()`)
      await browser.waitOrThrow(
        () => browser.evalInPage(`location.host === ${JSON.stringify(mxHost)} && location.pathname === '/medical-imaging/ultrasound-system/probe-71' && !!document.querySelector('[data-testid="product-detail"]') && !document.querySelector('[data-testid="error-site-context"]')`),
        'MX independent host SPA transition to dynamic product slug'
      )
      await assertSameDocumentSpa(browser, proxy, mxPdpBaseline, 'mx-host:/medical-imaging/ultrasound-system/probe-71')
    } finally {
      await browser.close()
    }
  })
})
