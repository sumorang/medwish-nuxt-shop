import { catalogPaths, isLegacyImageSearch } from './catalog-routing.mjs'
import {
  isBlogDetailPath,
  isBlogListPath,
  isLegacyBlogRequest,
  parseBlogSlugInventory
} from './blog-routing.mjs'
import {
  isLegacyProductDetailRequest,
  parseProductDetailSlugInventory,
  PRODUCT_DETAIL_FIXED_PATH
} from './product-detail-routing.mjs'

// HYBRID-02: exact public document ownership. This does not change Nuxt SPA
// navigation. Main and /mx use the same explicitly approved page whitelist.
// Independent MX host is test-only, and its CSR deployment base is not approved.
export const SSR_LOGICAL_PATHS = Object.freeze([
  '/', '/index', '/privacy-policy', '/terms-and-conditions', '/shipping-policy',
  '/return-and-refund-policy', '/transaction-rules', '/pntellectual-property-policy',
  '/logistics-terms', '/certifications', '/level-rules', '/about-medwish', '/contact-us',
])

export const MAIN_HOSTS = Object.freeze(['www.medwish.com', 'medwish.com', 'staging.medwish.com'])
export const TEST_MX_HOST = 'mx.medwish.test'
const end = '(?:[?]|$)'
const prefixEnd = '(?:/|[?]|$)'
const literal = p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const rules = []
const add = (pattern, owner, ignoreCase = false) => rules.push(Object.freeze({ pattern, owner, ignoreCase }))

// Existing handlers are deliberately distinct. /prod-api is NOT assumed to
// share /dev-api's rewrite contract. Supplier service /gys is not the shop SPA.
add('^/dev-api/', 'dev-api')
add(`^/dev-api${end}`, 'reserved')
add(`^/prod-api${prefixEnd}`, 'prod-api-existing')
add(`^/system${prefixEnd}`, 'admin-existing')
add(`^/gys${prefixEnd}`, 'supplier-existing')
add(`^/api/health${end}`, 'nitro-health')
add(`^/__hybrid/manifest${end}`, 'hybrid-manifest')
add(`^/api${prefixEnd}`, 'reserved')
add('^/(?:mx/)?(?:site-only|ssr-test|ssr-error-test|__nuxt_error|__nuxt_island)(?:/|[?]|$)', 'missing')
add(`^/mx/(?:dev-api|prod-api|system|gys|api|_nuxt)${prefixEnd}`, 'missing')
add(`^/mx${end}`, 'redirect-mx')
add('^/_nuxt/', 'nuxt-asset')
add(`^/_nuxt${end}`, 'missing')
add(`^/robots[.]txt${end}`, 'nuxt-robots')
add(`^/sitemap[.]xml${end}`, 'reserved')

const publicFiles = '(?:index[.]html|sw[.]js|favicon[.]ico|icon[.]png|manifest[.]json|favicon(?:备用|%E5%A4%87%E7%94%A8)[.]ico|icon(?:备用|%E5%A4%87%E7%94%A8)[.]png)'
for (const [prefix, site] of [['/mx', 'mx'], ['', 'main']]) {
  add(`^${prefix}/(?:assets|icons|screenshots)/`, `legacy-${site}-asset`)
  add(`^${prefix}/${publicFiles}${end}`, `legacy-${site}-asset`)
}
for (const prefix of ['', '/mx']) {
  for (const path of SSR_LOGICAL_PATHS) add(`^${literal(prefix + path)}${end}`, 'nuxt-page')
}
// Unknown static-looking files must not be answered by a CSR index.html.
// Confirm this extension policy against the production asset/URL inventory.
add('^[^?]*[.](?:js|mjs|css|map|json|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|pdf)(?:[?]|$)', 'missing', true)
add(`^/mx${prefixEnd}`, 'legacy-mx-page')

export const HYBRID_RULES = Object.freeze(rules)
export const DEFAULT_OWNER = 'legacy-main-page'
export const PRESERVED_OWNERS = Object.freeze(['dev-api', 'prod-api-existing', 'admin-existing', 'supplier-existing'])
const compiled = rules.map(({ pattern, owner, ignoreCase }) => [new RegExp(pattern, ignoreCase ? 'i' : ''), owner])
export function hybridPaths(options = {}) { return [...SSR_LOGICAL_PATHS, ...catalogPaths(options)] }
export function hybridRules(options = {}) {
  const extra = catalogPaths(options).flatMap(p => ['', '/mx'].map(prefix => ({ pattern: '^' + literal(prefix + p) + end, owner: 'nuxt-page', ignoreCase: false })))
  // All extras are validated against the fixed/reserved roots. Insert before
  // the final generic MX catch-all, after the original ownership rules.
  return [...HYBRID_RULES.slice(0, -1), ...extra, HYBRID_RULES.at(-1)]
}
function resolveProductDetailSlugMap(options = {}) {
  if (options.productDetailEnabled !== true) return null
  if (options.productDetailSlugMap instanceof Map) return options.productDetailSlugMap
  if (options.productDetailSlugPaths) {
    return parseProductDetailSlugInventory(options.productDetailSlugPaths, {
      catalogCategoryPaths: options.catalogCategoryPaths ?? []
    })
  }
  return new Map()
}

function resolveBlogSlugMap(options = {}) {
  if (options.blogEnabled !== true) return null
  if (options.blogSlugMap instanceof Map) return options.blogSlugMap
  if (options.blogSlugPaths) {
    return parseBlogSlugInventory(options.blogSlugPaths, {
      catalogCategoryPaths: options.catalogCategoryPaths ?? []
    })
  }
  return new Map()
}

export function rawRouteOwner(target, options = {}) {
  if (options.productDetailEnabled === true && /^\/__hybrid\/product-slug(?:[?]|$)/.test(target)) {
    return 'nuxt-hybrid-check'
  }
  if (options.blogEnabled === true && /^\/__hybrid\/blog-slug(?:[?]|$)/.test(target)) {
    return 'nuxt-hybrid-check'
  }
  const owner = compiled.find(([re]) => re.test(target))?.[1] ?? DEFAULT_OWNER
  if (!owner.startsWith('legacy-') || !owner.endsWith('-page')) return owner
  const path = target.split('?', 1)[0]
  const logical = path.startsWith('/mx/') ? path.slice(3) : path
  if (catalogPaths(options).includes(logical)) return 'nuxt-page'
  if (options.blogEnabled === true) {
    if (isBlogListPath(logical) || isBlogDetailPath(logical)) return 'nuxt-page'
    const blogSlugMap = resolveBlogSlugMap(options)
    if (blogSlugMap?.has(logical)) return 'nuxt-page'
  }
  if (options.productDetailEnabled === true) {
    if (logical === PRODUCT_DETAIL_FIXED_PATH) return 'nuxt-page'
    const slugMap = resolveProductDetailSlugMap(options)
    if (slugMap?.has(logical)) return 'nuxt-page'
  }
  return owner
}

// Raw URI routing must not cause percent-encoded spellings or normalized paths
// to cross an ownership boundary. The Nginx lab compares $request_uri and $uri.
// This is a conservative local admission rule, not a new production URL contract.
export const UNSAFE_PATH_PATTERNS = Object.freeze([
  '^[^?]*(?:%2[fF]|%5[cC]|%25|%0[0-9A-Fa-f]|%1[0-9A-Fa-f]|%7[fF]|//)',
  '^[^?]*/(?:[.]|%2[eE])(?:[.]|%2[eE])?(?:/|[?]|$)',
])
const unsafePatterns = UNSAFE_PATH_PATTERNS.map(p => new RegExp(p))
const local = (status, reason, extra = {}) => ({ owner: 'local', status, reason, ...extra })

export function hostSite(host, testMxHost = false) {
  const normalized = String(host ?? '').toLowerCase().replace(/:[0-9]+$/, '')
  if (MAIN_HOSTS.includes(normalized)) return 'main'
  if (testMxHost && normalized === TEST_MX_HOST) return 'mx'
  return null
}

export function classifyHybridRequest({ host, target, method = 'GET', ssrEnabled = true, testMxHost = false, ...catalog }) {
  const siteByHost = hostSite(host, testMxHost)
  if (!siteByHost) return local(421, 'unknown host')
  if (typeof target !== 'string' || !target.startsWith('/') || target.includes('#')) return local(400, 'invalid target')
  const queryIndex = target.indexOf('?')
  const path = queryIndex < 0 ? target : target.slice(0, queryIndex)
  const query = queryIndex < 0 ? '' : target.slice(queryIndex)
  let decoded
  try { decoded = decodeURIComponent(path) } catch { return local(400, 'malformed encoding') }
  if (unsafePatterns.some(re => re.test(target)) || /[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.split('/').some(p => p === '.' || p === '..')) return local(400, 'ambiguous path')
  let owner = rawRouteOwner(target, catalog)
  if (owner !== rawRouteOwner(decoded, catalog)) return local(400, 'encoded ownership boundary')
  const site = siteByHost === 'mx' || path === '/mx' || path.startsWith('/mx/') ? 'mx' : 'main'
  if (!PRESERVED_OWNERS.includes(owner) && method !== 'GET' && method !== 'HEAD') return local(405, 'document/resource method not allowed')
  if (owner === 'missing') return local(404, 'unowned or private resource')
  if (owner === 'reserved') return local(503, 'existing contract not yet configured')
  if (owner === 'redirect-mx') return siteByHost === 'mx' ? local(503, 'independent MX CSR base not confirmed') : local(308, 'MX root', { location: `/mx/${query}` })
  if (owner === 'nuxt-page' && isLegacyImageSearch((target.startsWith('/mx/') ? target.slice(3) : target))) owner = `legacy-${site}-page`
  if (owner === 'nuxt-page' && catalog.blogEnabled === true) {
    const logicalTarget = target.startsWith('/mx/') ? target.slice(3) : target
    const logicalPath = path.startsWith('/mx/') ? path.slice(3) : path
    const blogSlugMap = resolveBlogSlugMap(catalog)
    if ((isBlogListPath(logicalPath) || isBlogDetailPath(logicalPath) || blogSlugMap?.has(logicalPath)) && isLegacyBlogRequest(logicalTarget)) {
      owner = `legacy-${site}-page`
    }
  }
  if (owner === 'nuxt-page' && catalog.productDetailEnabled === true) {
    const logicalTarget = target.startsWith('/mx/') ? target.slice(3) : target
    const logicalPath = path.startsWith('/mx/') ? path.slice(3) : path
    const slugMap = resolveProductDetailSlugMap(catalog)
    if ((logicalPath === PRODUCT_DETAIL_FIXED_PATH || slugMap?.has(logicalPath)) && isLegacyProductDetailRequest(logicalTarget)) {
      owner = `legacy-${site}-page`
    }
  }
  if (owner === 'nuxt-page' && !ssrEnabled) owner = `legacy-${site}-page`
  if (siteByHost === 'mx' && owner.startsWith('legacy-')) return local(503, 'independent MX CSR base not confirmed')
  const upstreamTarget = owner === 'dev-api' ? target.slice('/dev-api'.length) : target
  return { owner, target: upstreamTarget, site }
}
