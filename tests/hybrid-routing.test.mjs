import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { SSR_LOGICAL_PATHS, HYBRID_RULES, DEFAULT_OWNER, classifyHybridRequest } from '../config/hybrid-routing.mjs'
import { createHybridGateway } from '../scripts/hybrid-local-gateway.mjs'
import { renderHybridNginx } from '../scripts/render-hybrid-nginx.mjs'
import { extractSiteState, startNitroServer } from './helpers/http.mjs'

const mainHost = 'www.medwish.com'
const mxHost = 'mx.medwish.test'
// Independent, explicitly approved phase-one scope. Do not generate it from
// the route implementation under test or add only a same-length assertion.
const approved = ['/', '/index', '/about-medwish', '/contact-us', '/certifications', '/level-rules', '/logistics-terms', '/privacy-policy', '/pntellectual-property-policy', '/return-and-refund-policy', '/shipping-policy', '/terms-and-conditions', '/transaction-rules']
const retained = ['/registration-promotion', '/returns', '/product', '/product-detail', '/fda-product', '/ce-product', '/product-solution', '/search', '/medical-imaging/ultrasound-system', '/blog', '/news', '/blog-detail', '/news-detail', '/blog/doctor-s-guide-beds', '/blog/hospital-projects-register', '/blog/hospital-projects-register-form', '/brand', '/solution', '/hospital-solution-stg-9a', '/city-partner', '/financing-services', '/financing-application', '/faq-issue', '/login', '/register', '/forgot', '/profiles-add', '/my', '/cart', '/cartshare', '/order', '/settlement', '/confirm', '/pay', '/after-sale', '/track', '/social-callback', '/redirect/test', '/401', '/unknown-dynamic-slug', '/contact-us/index', '/contact-us/', '/CONTACT-US', '/index/', '/%E5%8C%BB%E7%96%97']
const classify = (target, opts = {}) => classifyHybridRequest({ host: mainHost, target, ...opts })

test('HYBRID-02 exact ownership matches real pages, preserves old routes, and rejects boundary abuse', async () => {
  assert.deepEqual([...SSR_LOGICAL_PATHS].sort(), [...approved].sort())
  const nav = await readFile(new URL('../utils/shop-navigation.ts', import.meta.url), 'utf8')
  const list = nav.match(/MIGRATED_SHOP_LOGICAL_PATHS:[^=]+?=\s*Object\.freeze\(\[([\s\S]*?)\]\)/)?.[1]
  assert.ok(list)
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map(x => x[1]).sort(), [...approved].sort())
  const pages = await readdir(new URL('../pages/', import.meta.url))
  for (const p of approved) {
    assert.ok(pages.includes(`${p === '/' ? 'index' : p.slice(1)}.vue`))
    for (const prefix of ['', '/mx']) {
      const target = `${prefix}${p}?a=1&a=2&hash=%23`
      assert.equal(classify(target).owner, 'nuxt-page', target)
      assert.equal(classify(target).target, target)
      assert.equal(classify(target, { host: mxHost, testMxHost: true }).owner, 'nuxt-page')
      assert.equal(classify(target, { ssrEnabled: false }).owner, prefix ? 'legacy-mx-page' : 'legacy-main-page')
    }
  }
  for (const p of retained) {
    assert.equal(classify(`${p}?from=lab`).owner, 'legacy-main-page', p)
    assert.equal(classify(`/mx${p}?from=lab`).owner, 'legacy-mx-page', p)
  }
  assert.deepEqual(classify('/mx?a=1&a=2'), { owner: 'local', status: 308, reason: 'MX root', location: '/mx/?a=1&a=2' })
  assert.equal(classify('/', { host: mxHost }).status, 421)
  assert.equal(classify('/', { host: 'spoof.example' }).status, 421)
  assert.equal(classify('/cart', { host: mxHost, testMxHost: true }).status, 503)
  assert.equal(classify('/mx/cart', { host: mxHost, testMxHost: true }).status, 503)
  assert.equal(classify('/mx', { host: mxHost, testMxHost: true }).status, 503)
  for (const p of ['//contact-us', '/%63ontact-us', '/%73ystem/index', '/mx/%2e%2e/contact-us', '/mx%2fcart', '/assets/%00.png', '/%ZZ', '/assets/../test.js', '/foo/%252e']) assert.equal(classify(p).status, 400, p)
  for (const p of ['/missing.js', '/missing.WebP', '/site-only', '/mx/ssr-test', '/ssr-error-test/', '/__nuxt_error', '/mx/__nuxt_island/x', '/mx/_nuxt/test.js', '/mx/dev-api/test']) assert.equal(classify(p).status, 404, p)
  assert.equal(classify('/dev-api').status, 503)
  assert.equal(classify('/api/unknown').status, 503)
  assert.equal(classify('/sitemap.xml').status, 503)
  assert.equal(classify('/contact-us', { method: 'POST' }).status, 405)
  assert.equal(classify('/pay', { method: 'POST' }).status, 405)
  assert.equal(classify('/dev-api/shop/list?a=1&a=2', { method: 'POST' }).target, '/shop/list?a=1&a=2')
  for (const [p, owner] of [['/prod-api/list','prod-api-existing'], ['/system/index','admin-existing'], ['/gys/login','supplier-existing'], ['/_nuxt/test.js','nuxt-asset'], ['/robots.txt','nuxt-robots'], ['/api/health','nitro-health'], ['/assets/one.js','legacy-main-asset'], ['/mx/assets/one.js','legacy-mx-asset'], ['/sw.js','legacy-main-asset'], ['/mx/index.html','legacy-mx-asset'], ['/favicon.ico','legacy-main-asset']]) {
    const d = classify(p)
    assert.equal(d.owner, owner, p)
    assert.equal(d.target, p)
  }
})

test('HYBRID-02 generated Nginx laboratory profile is deterministic and uses the same ordered route rules', async () => {
  const conf = renderHybridNginx()
  assert.equal(conf, (await readFile(new URL('../nginx/hybrid-local.conf', import.meta.url), 'utf8')).replace(/\r\n/g, '\n'))
  const patterns = [...conf.matchAll(/^\s*"~(\*?)(.*?)" ([a-z-]+);$/gm)].map(m => ({ pattern: m[2], owner: m[3], insensitive: Boolean(m[1]) }))
  for (const rule of HYBRID_RULES) assert.ok(patterns.some(p => p.pattern === rule.pattern && p.owner === rule.owner && p.insensitive === rule.ignoreCase), rule.pattern)
  const rules = HYBRID_RULES.map(r => [new RegExp(r.pattern, r.ignoreCase ? 'i' : ''), r.owner])
  const owns = p => rules.find(([r]) => r.test(p))?.[1] ?? DEFAULT_OWNER
  for (const p of approved) for (const target of [p, `/mx${p}`, `${p}?dup=1&dup=2`, `/mx${p}?dup=1&dup=2`]) assert.equal(owns(target), 'nuxt-page')
  for (const p of retained) { assert.equal(owns(p), 'legacy-main-page'); assert.equal(owns(`/mx${p}`), 'legacy-mx-page') }
  assert.ok(conf.includes('proxy_next_upstream off;') && conf.includes('proxy_intercept_errors off;'))
  assert.match(conf, /proxy_pass http:\/\/\$hybrid_upstream\$hybrid_target;/)
  assert.match(conf, /proxy_set_header X-Forwarded-Host "";/)
  assert.match(conf, /\$hybrid_raw_owner != \$hybrid_normal_owner/)
  assert.match(conf, /listen 127\.0\.0\.1:14200 default_server;/)
  assert.match(conf, /absolute_redirect off;/)
  assert.doesNotMatch(conf, /listen (?:80|443)\b/)
  assert.doesNotMatch(conf, /mx\[\.\]medwish\[\.\]test/)
  assert.match(renderHybridNginx({ testMxHost: true }), /mx\[\.\]medwish\[\.\]test/)
  assert.match(renderHybridNginx({ ssrEnabled: false }), /nuxt-page \$hybrid_rollback_owner;/)
  assert.throws(() => renderHybridNginx({ ports: { gateway: 80 } }), /non-privileged/)
  assert.throws(() => renderHybridNginx({ ports: { gateway: 14201 } }), /Distinct/)
})

async function listen(server) {
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port
}
async function shutdown(server) {
  if (!server.listening) return
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
}
function request(port, target, { host = mainHost, method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: target, method, headers: { host, ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) } }, res => {
      const chunks = []
      res.on('data', b => chunks.push(b))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8'), bytes: Buffer.concat(chunks) }))
    })
    req.setTimeout(15000, () => req.destroy(new Error('test request timed out')))
    req.on('error', reject); req.end(body)
  })
}
async function roots(t) {
  const base = await mkdtemp(path.join(tmpdir(), 'medwish-hybrid02-'))
  t.after(async () => {
    const rel = path.relative(await realpath(tmpdir()), await realpath(base))
    if (rel.startsWith('medwish-hybrid02-') && !rel.includes(path.sep)) await rm(base, { recursive: true, force: true })
  })
  const result = {}
  for (const site of ['main', 'mx']) {
    const dir = path.join(base, site)
    await mkdir(path.join(dir, 'assets'), { recursive: true })
    await writeFile(path.join(dir, 'index.html'), `<html><head><script type="module" src="${site === 'mx' ? '/mx' : ''}/assets/app.js"></script></head><body>CSR ${site}</body></html>`)
    await writeFile(path.join(dir, 'assets', 'app.js'), `window.__legacySite = '${site}'`)
    await writeFile(path.join(dir, 'sw.js'), `/* ${site} sw */`)
    result[`${site}Dist`] = dir
  }
  return result
}

test('HYBRID-02 live loopback gateway: resources, exact API forwarding, isolation, no replay and explicit rollback', async t => {
  const dirs = await roots(t); const servers = []; const seen = []
  t.after(async () => { for (const s of servers.reverse()) await shutdown(s) })
  const mock = async name => {
    const s = http.createServer((req, res) => {
      const chunks = []; req.on('data', b => chunks.push(b)); req.on('end', () => {
        seen.push({ name, url: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() })
        res.statusCode = req.url.includes('force500') ? 500 : req.url.includes('missing.js') || req.url.includes('force404') ? 404 : 200
        res.setHeader('x-robots-tag', 'index'); res.setHeader('cache-control', 'public'); res.end(name)
      })
    }); servers.push(s); return { server: s, origin: `http://127.0.0.1:${await listen(s)}` }
  }
  const nuxt = await mock('nuxt'), dev = await mock('dev'), prod = await mock('prod'), admin = await mock('admin'), supplier = await mock('supplier')
  const config = { ...dirs, nuxtOrigin: nuxt.origin, devApiOrigin: dev.origin, prodApiOrigin: prod.origin, adminOrigin: admin.origin, supplierOrigin: supplier.origin, testMxHost: true }
  await assert.rejects(() => createHybridGateway({ ...config, nuxtOrigin: 'http://example.com:14201' }), /loopback/)
  const gateway = await createHybridGateway(config); servers.push(gateway); const port = await listen(gateway)
  for (const [p, owner, body] of [['/about-medwish?a=1&a=2','nuxt-page','nuxt'], ['/mx/about-medwish','nuxt-page','nuxt'], ['/cart','legacy-main-page','CSR main'], ['/mx/cart','legacy-mx-page','CSR mx'], ['/blog/hospital-projects-register','legacy-main-page','CSR main'], ['/assets/app.js','legacy-main-asset',"'main'"], ['/mx/assets/app.js','legacy-mx-asset',"'mx'"], ['/sw.js','legacy-main-asset','main sw'], ['/gys/login','supplier-existing','supplier'], ['/system/index','admin-existing','admin']]) {
    const r = await request(port, p); assert.equal(r.status, 200, p); assert.equal(r.headers['x-hybrid-owner'], owner); assert.ok(r.body.includes(body)); assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow'); assert.equal(r.headers['cache-control'], 'no-store')
  }
  const begin = seen.length
  const body = '{"synthetic":true}'
  for (const [p, name, target] of [['/dev-api/qa?a=1&a=2','dev','/qa?a=1&a=2'], ['/prod-api/qa?a=1&a=2','prod','/prod-api/qa?a=1&a=2']]) {
    const r = await request(port, p, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-forwarded-host': 'evil.example', forwarded: 'host=evil.example', 'x-forwarded-for': '8.8.8.8' } })
    assert.equal(r.status, 200); const e = seen.at(-1); assert.equal(e.name, name); assert.equal(e.url, target); assert.equal(e.body, body); assert.equal(e.method, 'POST'); assert.equal(e.headers.host, mainHost); assert.equal(e.headers['x-forwarded-host'], undefined); assert.equal(e.headers.forwarded, undefined); assert.equal(e.headers['x-forwarded-for'], '127.0.0.1')
  }
  assert.equal(seen.length, begin + 2, 'each write forwarded exactly once')
  for (const [p, status] of [['/assets/missing.js',404], ['/mx/assets/missing.js',404], ['/_nuxt/missing.js',404], ['/contact-us?force404=1',404], ['/contact-us?force500=1',500], ['/missing.css',404], ['/ssr-test',404], ['/api/unknown',503], ['/%63ontact-us',400], ['/mx?x=1&x=2',308]]) {
    const r = await request(port, p); assert.equal(r.status, status, p); assert.doesNotMatch(r.body, /CSR (?:main|mx)/)
    if (status === 308) assert.equal(r.headers.location, '/mx/?x=1&x=2')
  }
  assert.equal((await request(port, '/', { host: 'evil.example' })).status, 421)
  assert.equal((await request(port, '/contact-us', { method: 'POST', body })).status, 405)
  await shutdown(nuxt.server)
  assert.equal((await request(port, '/contact-us')).status, 502)
  const rollback = await createHybridGateway({ ...config, ssrEnabled: false }); servers.push(rollback); const rp = await listen(rollback)
  assert.match((await request(rp, '/contact-us')).body, /CSR main/)
  assert.match((await request(rp, '/mx/contact-us')).body, /CSR mx/)
  assert.equal((await request(rp, '/_nuxt/app.js')).status, 502, 'assets remain Nuxt-owned on rollback')
  assert.equal((await request(rp, '/prod-api/test')).headers['x-hybrid-owner'], 'prod-api-existing')
})

const mainDist = process.env.HYBRID_LEGACY_MAIN_DIST
const mxDist = process.env.HYBRID_LEGACY_MX_DIST
test(`HYBRID-02 actual Nitro + ${mainDist && mxDist ? 'real legacy Main/MX build artifacts' : 'explicit synthetic legacy fixtures'}`, async t => {
  assert.equal(Boolean(mainDist), Boolean(mxDist), 'both legacy build paths must be supplied together')
  const dirs = mainDist && mxDist ? { mainDist, mxDist } : await roots(t)
  const nitro = await startNitroServer({ NUXT_PUBLIC_SITE_ENV: 'prod', NUXT_MX_HOSTS: mxHost, NUXT_API_INTERNAL_BASE: 'http://127.0.0.1:1' })
  t.after(() => nitro.stop())
  const gateway = await createHybridGateway({ ...dirs, nuxtOrigin: `http://127.0.0.1:${nitro.port}`, testMxHost: true })
  t.after(() => shutdown(gateway)); const port = await listen(gateway)
  let checked = 0
  for (const [host, prefix, site] of [[mainHost, '', 'main'], [mainHost, '/mx', 'mx'], [mxHost, '', 'mx']]) {
    for (const p of approved) {
      const r = await request(port, `${prefix}${p}`, { host, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } })
      assert.equal(r.status, 200, `${host}${prefix}${p}`); assert.equal(r.headers['x-hybrid-owner'], 'nuxt-page')
      assert.match(r.body, /id="__NUXT_DATA__"/); assert.match(r.body, /class="[^\"]*layout-box/)
      const s = extractSiteState(r.body); assert.equal(s?.siteCode, site, `${host}${prefix}${p}`)
      const canonical = `https://www.medwish.com${site === 'mx' ? '/mx' : ''}${p === '/index' ? '/' : p}`
      assert.ok(r.body.includes(`href="${canonical}"`), canonical)
      assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow')
      checked++
    }
  }
  for (const [prefix, dist] of [['', dirs.mainDist], ['/mx', dirs.mxDist]]) {
    const index = await readFile(path.join(dist, 'index.html'), 'utf8')
    const asset = index.match(/<script[^>]+src="(\/[^\"]+\.js)"/)?.[1]
    // Some old index versions also contain external bootstrap scripts. Match
    // the actual local Vite module entry instead of the first arbitrary src.
    const entry = [...index.matchAll(/<script[^>]+src="(\/[^\"]+\.js)"/g)].map(m => m[1]).find(p => p.startsWith(`${prefix}/assets/`))
    assert.ok(entry ?? asset, 'legacy HTML has a local module entry')
    assert.ok(entry?.startsWith(`${prefix}/assets/`), `correct legacy base ${prefix || '/'}`)
    for (const p of ['/product?x=1&x=2', '/cart', '/blog/hospital-projects-register', '/registration-promotion']) {
      const r = await request(port, `${prefix}${p}`); assert.equal(r.status, 200); assert.equal(r.body, index); assert.doesNotMatch(r.body, /id="__NUXT_DATA__"/); checked++
    }
    const res = await request(port, entry); assert.equal(res.status, 200); assert.match(res.headers['content-type'], /javascript/)
    assert.deepEqual(res.bytes, await readFile(path.join(dist, entry.slice(prefix.length + 1))))
    assert.equal((await request(port, `${prefix}/assets/nonexistent-hybrid-test.js`)).status, 404)
    checked += 2
  }
  t.diagnostic(`${checked} actual gateway/Nitro/legacy HTTP assertions; legacy builds: ${mainDist ? 'real artifacts' : 'synthetic fixtures'}`)
})
