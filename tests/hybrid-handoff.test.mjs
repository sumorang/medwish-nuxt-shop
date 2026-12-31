import assert from 'node:assert/strict'
import test from 'node:test'
import http from 'node:http'
import { once } from 'node:events'
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import vm from 'node:vm'
import { createHandoffManifest, loadHandoffManifest, legacyTarget, makeLegacyDocument, ssrDocumentFor, safeReturnTarget, readLegacyToken, splitLogical, MANIFEST_PATH } from '../config/hybrid-handoff.mjs'
import { SSR_LOGICAL_PATHS } from '../config/hybrid-routing.mjs'
import { createHybridGateway } from '../scripts/hybrid-local-gateway.mjs'
import { renderHybridNginx } from '../scripts/render-hybrid-nginx.mjs'
import { httpRequest, startNitroServer } from './helpers/http.mjs'

const manifest = createHandoffManifest(SSR_LOGICAL_PATHS, true)
const disabled = createHandoffManifest(SSR_LOGICAL_PATHS, false)
const host = 'www.medwish.com'
async function listen(server) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port }
async function stop(server) { await new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }

test('HYBRID-03 document ownership, exact raw suffix and one-way safe return', () => {
  const input = '/product-detail?id=7&id=8#hello%20there'
  for (const base of ['', '/mx']) {
    assert.equal(makeLegacyDocument(input, { base, manifest }), base + input)
    assert.equal(makeLegacyDocument('/medical-imaging/ultrasound-system', { base, manifest, allowDynamic: true }), base + '/medical-imaging/ultrasound-system')
    assert.equal(makeLegacyDocument('/unknown-slug', { base, manifest }), null)
    const protectedTarget = '/cart?a=1&a=2#q'
    const url = new URL(makeLegacyDocument(protectedTarget, { base, manifest, returnTo: '/about-medwish?q=1#x' }), 'https://www.medwish.com')
    assert.equal(url.pathname, base + '/__legacy-handoff')
    assert.equal(url.searchParams.get('target'), protectedTarget)
    assert.equal(url.searchParams.get('returnTo'), '/about-medwish?q=1#x')
    assert.equal(ssrDocumentFor('/contact-us?a=1&a=2#hello%20there', base, manifest), base + '/contact-us?a=1&a=2#hello%20there')
    assert.equal(ssrDocumentFor('/contact-us', base, manifest, true), null)
    assert.equal(ssrDocumentFor('/contact-us', base, disabled), null)
    assert.equal(makeLegacyDocument('/cart', { base, manifest: disabled }), null)
    assert.equal(makeLegacyDocument('/contact-us', { base, manifest, allowDynamic: true }), null)
  }
  assert.equal(safeReturnTarget('/contact-us?a=2#q', manifest), '/contact-us?a=2#q')
  assert.equal(safeReturnTarget('/cart', manifest), '/cart')
  assert.equal(safeReturnTarget('/cart', disabled), null)
  for (const input of ['//evil.example', 'https://evil.example/a', '/%63art', '/x/../cart', '/x\\cart', '/system/index', '/gys/login', '/pay', '/mx/cart', '/cart?%74oken=secret', '/cart?password=x']) {
    assert.equal(legacyTarget(input, manifest, true), null, input)
    assert.equal(safeReturnTarget(input, manifest), null, input)
  }
  assert.equal(splitLogical('/contact-us?a=1&a=2#hi%20you')?.suffix, '?a=1&a=2#hi%20you')
  assert.equal(makeLegacyDocument('/cart', { base: 'https://evil.example', manifest }), null)
})

test('HYBRID-03 manifest opt-in, no-store, rollback and unknown/independent host restrictions', async t => {
  for (const options of [{ handoffEnabled: true }, {}, { handoffEnabled: true, ssrEnabled: false }]) {
    const gateway = await createHybridGateway({ ...options, testMxHost: true })
    const port = await listen(gateway)
    t.after(() => stop(gateway))
    const r = await httpRequest(port, MANIFEST_PATH, { host })
    assert.equal(r.status, 200)
    assert.equal(r.headers['cache-control'], 'no-store')
    assert.deepEqual(JSON.parse(r.body), options.handoffEnabled && options.ssrEnabled !== false ? manifest : disabled)
    assert.equal(JSON.parse((await httpRequest(port, MANIFEST_PATH, { host: 'mx.medwish.test' })).body).enabled, false)
    assert.equal((await httpRequest(port, MANIFEST_PATH, { host: 'evil.example' })).status, 421)
    assert.equal((await httpRequest(port, MANIFEST_PATH, { host }, 'POST')).status, 405)
  }
  let request
  assert.deepEqual(await loadHandoffManifest(async (p, opts) => { request = [p, opts]; return Response.json(manifest) }), manifest)
  assert.equal(request[0], MANIFEST_PATH)
  assert.equal(request[1].cache, 'no-store')
  assert.equal(request[1].redirect, 'error')
  for (const bad of [disabled, { ...manifest, version: 2 }, { ...manifest, paths: ['/'] }, { ...manifest, paths: [...manifest.paths, '//evil'] }]) assert.equal(await loadHandoffManifest(async () => Response.json(bad)), null)
  assert.equal(await loadHandoffManifest(async () => { throw Error('offline') }), null)
  assert.match(renderHybridNginx({ handoffEnabled: true }), /"enabled":true/)
  assert.doesNotMatch(renderHybridNginx({ handoffEnabled: true, ssrEnabled: false }), /"enabled":true/)
})

// Reconstruct whole-file hunks: the worker replacement and the shared new module.
async function patchNewFile(name) {
  const patch = (await readFile(new URL('../integrations/legacy/hybrid-03-2d94c81.patch', import.meta.url), 'utf8')).replace(/\r\n/g, '\n')
  const section = patch.split(`diff --git a/${name} b/${name}\n`)[1]?.split('\ndiff --git ')[0]
  assert.ok(section, name)
  const lines = section.split('\n'), start = lines.findIndex(x => x.startsWith('@@ '))
  assert.ok(start >= 0)
  assert.equal(lines.filter(x => x.startsWith('@@ ')).length, 1, 'test expects one whole-file hunk')
  return lines.slice(start + 1).filter(x => x.startsWith('+') || x.startsWith(' ')).map(x => x.slice(1)).join('\n') + '\n'
}

test('HYBRID-03 legacy patch contract and worker: navigation network-only, offline 503, only allowed static assets cached', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hybrid-04a-patch-'))
  try {
    await mkdir(join(dir, 'src/utils'), {recursive:true})
    await writeFile(join(dir, 'src/utils/hybrid-handoff.mjs'), await patchNewFile('src/utils/hybrid-handoff.mjs'))
    execFileSync('git', ['apply', fileURLToPath(new URL('../integrations/legacy/hybrid-04a-after-hybrid03.patch', import.meta.url))], {cwd:dir})
    assert.equal((await readFile(join(dir,'src/utils/hybrid-handoff.mjs'),'utf8')).replace(/\r\n/g,'\n'), (await readFile(new URL('../config/hybrid-handoff.mjs', import.meta.url), 'utf8')).replace(/\r\n/g, '\n'))
  } finally { await rm(dir,{recursive:true,force:true}) }
  const events = {}, calls = [], cache = new Map()
  let offline = false, cacheControl = 'public', type = 'image/png'
  const self = { location: { origin: 'https://www.medwish.com' }, addEventListener: (name, cb) => { events[name] = cb }, skipWaiting: async () => {}, clients: { claim: async () => {} } }
  vm.runInNewContext(await patchNewFile('public/sw.js'), { self, URL, Response, fetch: async req => { calls.push(['fetch',req.url]); if (offline) throw Error('offline'); return new Response('network', { headers: { 'cache-control': cacheControl, 'content-type': type } }) }, caches: { open: async name => { calls.push(['open',name]); return { put: async (r,res) => { cache.set(r.url,res); calls.push(['put',r.url]) }, match: async r => cache.get(r.url)?.clone() } } } })
  async function dispatch(path, mode = 'cors', method = 'GET', headers = {}) {
    let result; events.fetch({ request: { url: new URL(path,self.location.origin).href, mode, method, headers: new Headers(headers) }, respondWith: x => { result=x } }); return await result
  }
  for (const p of ['/', '/cart', '/mx/contact-us']) { assert.equal(await (await dispatch(p,'navigate')).text(),'network') }
  assert.equal(calls.filter(x=>x[0]==='open').length,0)
  offline=true; assert.equal((await dispatch('/cart','navigate')).status,503); offline=false
  for (const p of ['/dev-api/list','/_nuxt/x.js','/__hybrid/manifest','/assets/x.js?token=x','https://evil.example/assets/x.js']) assert.equal(await dispatch(p),undefined)
  assert.equal(await dispatch('/assets/x.js','cors','POST'),undefined)
  assert.equal(await dispatch('/assets/x.js','cors','GET',{authorization:'probe'}),undefined)
  for (const p of ['/assets/a.png','/mx/assets/b.png']) { assert.equal((await dispatch(p)).status,200); assert.ok(cache.has('https://www.medwish.com'+p)) }
  cacheControl='no-store'; await dispatch('/assets/private.png'); assert.equal(cache.has('https://www.medwish.com/assets/private.png'),false)
  cacheControl='public'; type='text/html'; await dispatch('/assets/html.js'); assert.equal(cache.has('https://www.medwish.com/assets/html.js'),false)
  offline=true; assert.equal((await dispatch('/assets/a.png')).status,200); assert.equal((await dispatch('/assets/missing.png')).status,503)
  assert.ok(calls.filter(x=>x[0]==='open').every(x=>x[1]==='medwish-pwa-cache-hybrid-v1'))
})

test('HYBRID-03 canonical token reads are live and storage failures fail closed', () => {
  const store = new Map([['shop_Admin-Token','example-token'],['other','old']]); const storage = { getItem: k => store.get(k) }
  assert.equal(readLegacyToken(storage),'example-token')
  store.set('shop_Admin-Token','new-token'); assert.equal(readLegacyToken(storage),'new-token')
  store.delete('shop_Admin-Token'); assert.equal(readLegacyToken(storage),'')
  for (const v of ['null','undefined','\r\nvalue',' bad','x'.repeat(8193)]) { store.set('shop_Admin-Token',v); assert.equal(readLegacyToken(storage),'') }
  assert.equal(readLegacyToken({getItem(){throw Error('denied')}}),'')
})

test('HYBRID-03 real Nitro public SSR never forwards incoming credentials or serializes them', async t => {
  const seen=[]
  const mock=http.createServer((req,res)=>{ seen.push({url:req.url,headers:req.headers}); res.setHeader('content-type','application/json'); res.end(JSON.stringify({code:200,data:[]})) })
  const mockPort=await listen(mock); t.after(()=>stop(mock))
  const nitro=await startNitroServer({NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED:'true',NUXT_API_INTERNAL_BASE:`http://127.0.0.1:${mockPort}`,NUXT_PUBLIC_SITE_ENV:'prod'})
  t.after(()=>nitro.stop())
  for(const path of ['/','/mx/']) {
    const r=await httpRequest(nitro.port,path,{host,cookie:'shop_Admin-Token=probe-cookie',authorization:'probe-auth'})
    assert.equal(r.status,200); assert.doesNotMatch(r.body,/probe-cookie|probe-auth/)
  }
  assert.ok(seen.length>=8,JSON.stringify(seen.map(x=>x.url)))
  for(const r of seen){assert.equal(r.headers.cookie,undefined,r.url);assert.equal(r.headers.authorization,undefined,r.url)}
})
