// Loopback-only HYBRID-02 development and QA gateway. Do not deploy this as
// the production reverse proxy. It cannot connect to a remote Java server.
import http from 'node:http'
import fs from 'node:fs'
import { realpath, stat, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { classifyHybridRequest, hostSite, hybridPaths } from '../config/hybrid-routing.mjs'
import { createHandoffManifest } from '../config/hybrid-handoff.mjs'
import { parseBlogSlugInventory } from '../config/blog-routing.mjs'
import { parseProductDetailSlugInventory } from '../config/product-detail-routing.mjs'

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.pdf': 'application/pdf',
}
const hopByHop = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'proxy-connection'])

function loopbackOrigin(value, label) {
  if (value == null || value === '') return null
  const url = new URL(value)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error(`${label} must be a loopback HTTP origin with explicit port`)
  }
  return url
}

function forwardedHeaders(headers, isRequest) {
  const connectionTokens = new Set(String(headers.connection ?? '').split(',').map(x => x.trim().toLowerCase()))
  const out = {}
  for (const [name, value] of Object.entries(headers)) {
    const key = name.toLowerCase()
    if (hopByHop.has(key) || connectionTokens.has(key) || value === undefined || key === 'x-hybrid-owner') continue
    if (isRequest && (key === 'forwarded' || key.startsWith('x-forwarded-') || key === 'x-real-ip')) continue
    if (!isRequest && (key === 'x-robots-tag' || key === 'cache-control')) continue
    out[key] = value
  }
  return out
}

function fail(res, status, message) {
  if (res.headersSent) return res.destroy()
  res.statusCode = status
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.end(message)
}

async function openLegacyRoot(dir, label) {
  if (!dir) return null
  const root = await realpath(dir)
  const index = await realpath(path.join(root, 'index.html'))
  if (!inside(root, index) || !(await stat(index)).isFile()) throw new Error(`${label} has no safe index.html`)
  return { root, index }
}

function inside(root, target) {
  const rel = path.relative(root, target)
  return rel !== '' && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`)
}

async function serveLegacy(req, res, decision, root) {
  if (!root) return fail(res, 503, 'Legacy build not configured')
  let file = root.index
  if (decision.owner.endsWith('-asset')) {
    const pathname = decodeURIComponent(decision.target.split('?')[0])
    const relative = decision.site === 'mx' ? pathname.slice('/mx/'.length) : pathname.slice(1)
    // No directory listings, traversal, UNC/drive paths or history fallback for assets.
    if (!relative || relative.includes(':') || relative.includes('\\') || relative.split('/').some(p => !p || p === '.' || p === '..')) return fail(res, 404, 'Resource not found')
    const candidate = path.resolve(root.root, relative)
    if (!inside(root.root, candidate)) return fail(res, 404, 'Resource not found')
    try { file = await realpath(candidate) } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return fail(res, 404, 'Resource not found')
      throw e
    }
    if (!inside(root.root, file)) return fail(res, 404, 'Resource not found')
  }
  const info = await stat(file)
  if (!info.isFile()) return fail(res, 404, 'Resource not found')
  res.setHeader('content-type', types[path.extname(file).toLowerCase()] || 'application/octet-stream')
  res.setHeader('content-length', info.size)
  // The lab intentionally disables cache so cutover/rollback observations are clear.
  if (req.method === 'HEAD') return res.end()
  const stream = fs.createReadStream(file)
  stream.on('error', () => fail(res, 500, 'Unable to read resource'))
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

function proxy(req, res, decision, origin) {
  if (!origin) return fail(res, 503, 'Existing upstream not configured')
  // One request, no retry/fallback, no DNS resolver and no external HTTP target.
  const headers = forwardedHeaders(req.headers, true)
  headers.host = String(req.headers.host).toLowerCase().replace(/:[0-9]+$/, '')
  headers['x-forwarded-proto'] = 'http'
  headers['x-forwarded-for'] = req.socket.remoteAddress || '127.0.0.1'
  const upstream = http.request({ hostname: origin.hostname, port: origin.port, method: req.method, path: decision.target, headers }, incoming => {
    res.statusCode = incoming.statusCode ?? 502
    for (const [name, value] of Object.entries(forwardedHeaders(incoming.headers, false))) res.setHeader(name, value)
    incoming.on('error', () => res.destroy())
    incoming.pipe(res)
  })
  upstream.setTimeout(65_000, () => upstream.destroy(new Error('local upstream timeout')))
  upstream.on('error', () => fail(res, 502, 'Local upstream unavailable'))
  req.on('aborted', () => upstream.destroy())
  res.on('close', () => { if (!res.writableEnded) upstream.destroy() })
  req.pipe(upstream)
}

export async function createHybridGateway(config = {}) {
  const origins = {
    nuxt: loopbackOrigin(config.nuxtOrigin, 'nuxtOrigin'),
    'dev-api': loopbackOrigin(config.devApiOrigin, 'devApiOrigin'),
    'prod-api-existing': loopbackOrigin(config.prodApiOrigin, 'prodApiOrigin'),
    'admin-existing': loopbackOrigin(config.adminOrigin, 'adminOrigin'),
    'supplier-existing': loopbackOrigin(config.supplierOrigin, 'supplierOrigin'),
  }
  const roots = { main: await openLegacyRoot(config.mainDist, 'mainDist'), mx: await openLegacyRoot(config.mxDist, 'mxDist') }
  // This is an explicit operator switch, not error-driven fallback. Restart the
  // process with ssrEnabled:false to roll back documents; Nuxt assets stay owned.
  const enabled = config.ssrEnabled !== false
  const catalog = { catalogEnabled: config.catalogEnabled === true, catalogCategoryPaths: config.catalogCategoryPaths ?? [] }
  const productDetailEnabled = config.productDetailEnabled === true
  const blogEnabled = config.blogEnabled === true
  if (catalog.catalogEnabled && config.handoffEnabled !== true) throw new Error('Catalog requires handoffEnabled')
  if (productDetailEnabled && config.handoffEnabled !== true) throw new Error('Product detail requires handoffEnabled')
  if (blogEnabled && config.handoffEnabled !== true) throw new Error('Blog requires handoffEnabled')
  const paths = hybridPaths(catalog) // validate once at startup
  let productDetailSlugMap = new Map()
  if (productDetailEnabled) {
    const rawInventory = config.productDetailSlugFile
      ? await readFile(config.productDetailSlugFile, 'utf8')
      : (config.productDetailSlugPaths ?? [])
    productDetailSlugMap = parseProductDetailSlugInventory(rawInventory, {
      catalogCategoryPaths: catalog.catalogCategoryPaths
    })
  }
  let blogSlugMap = new Map()
  if (blogEnabled) {
    const rawBlogInventory = config.blogSlugFile
      ? await readFile(config.blogSlugFile, 'utf8')
      : (config.blogSlugPaths ?? [])
    blogSlugMap = parseBlogSlugInventory(rawBlogInventory, {
      catalogCategoryPaths: catalog.catalogCategoryPaths
    })
  }
  const routingOptions = { ...catalog, productDetailEnabled, productDetailSlugMap, blogEnabled, blogSlugMap }
  return http.createServer(async (req, res) => {
    res.setHeader('x-robots-tag', 'noindex, nofollow')
    res.setHeader('cache-control', 'no-store')
    try {
      const d = classifyHybridRequest({ host: req.headers.host, target: req.url, method: req.method, ssrEnabled: enabled, testMxHost: config.testMxHost === true, ...routingOptions })
      res.setHeader('x-hybrid-owner', d.owner)
      if (d.owner === 'local') {
        if (d.location) res.setHeader('location', d.location)
        return fail(res, d.status, d.reason)
      }
      if (d.owner === 'hybrid-manifest') {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        return res.end(JSON.stringify(createHandoffManifest(paths, enabled && config.handoffEnabled === true && hostSite(req.headers.host, config.testMxHost === true) !== 'mx')))
      }
      if (d.owner === 'nuxt-hybrid-check' && (!enabled || config.handoffEnabled !== true || hostSite(req.headers.host, config.testMxHost === true) === 'mx')) {
        res.setHeader('content-type', 'application/json; charset=utf-8')
        return res.end('{"approved":false}')
      }
      if (d.owner.startsWith('legacy-')) return await serveLegacy(req, res, d, roots[d.site])
      const origin = d.owner.startsWith('nuxt-') || d.owner === 'nitro-health' ? origins.nuxt : origins[d.owner]
      proxy(req, res, d, origin)
    } catch { fail(res, 500, 'Local gateway error') }
  })
}

async function main() {
  const file = process.argv[2]
  if (!file) throw new Error('Usage: node scripts/hybrid-local-gateway.mjs <local-config.json>')
  const config = JSON.parse(await readFile(file, 'utf8'))
  const port = config.port ?? 14200
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Gateway port must be non-privileged')
  const server = await createHybridGateway(config)
  server.listen(port, '127.0.0.1', () => console.log(`Hybrid local gateway listening on 127.0.0.1:${port}; no production use`))
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { server.close(); server.closeAllConnections() })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
