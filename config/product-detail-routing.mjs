import { parseCatalogCategoryPaths } from './catalog-routing.mjs'

/**
 * HYBRID-04B: opt-in scalable product detail routing.
 *
 * Fixed /product-detail?id=... and reviewed multi-segment product slugs loaded
 * from a server-side inventory (never stuffed into public env vars or HTML
 * payload). Transaction / points / invalid-id queries stay on legacy CSR.
 */
export const PRODUCT_DETAIL_FIXED_PATH = '/product-detail'
export const LEGACY_ACTION_PARAM = 'legacyAction'
export const PRODUCT_DETAIL_MAX_SLUGS = 100_000

const RESERVED_ROOTS = new Set(
  'mx redirect social-callback login login-other register profiles-add forgot index registration-promotion returns set-meal purchase purchase-freeshipping purchase-bundledeals purchase-discount search matching brand solution hospital-solution hospital-solution-stg-9 hospital-solution-stg-9a product-solution my my-info my-info-edit cart share cartshare order track settlement confirm pay address address-edit after-sale after-sale-detail coupon grade daily-check-in withdraw-cash withdraw-list pointexchange pointsdetails invite-for-rewards faq-issue suggestions settings level-rules financing-services financing-services-form financing-application city-partner about-medwish contact-us return-and-refund-policy privacy-policy transaction-rules certifications shipping-policy terms-and-conditions pntellectual-property-policy logistics-terms 401 blog news blog-detail news-detail hospital-projects-register hospital-projects-register-form product fda-product ce-product product-detail ar start api dev-api prod-api system gys assets icons screenshots _nuxt __hybrid __nuxt_error __nuxt_island site-only ssr-test ssr-error-test robots sitemap admin user user-center profile withdraw invite orderconfirm payres'.split(' ')
)

const VALID_PRODUCT_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/
const VALID_PRODUCT_SLUG_RE = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,7}$/

/**
 * Shared raw $args patterns used verbatim by BOTH Node gateway and Nginx maps.
 * Kept strictly within the PCRE / JS-RegExp intersection so both gateways make
 * identical routing decisions on raw undecoded query strings.
 */
export const PRODUCT_DETAIL_VALID_ID_ARG_PATTERN = '(?:^|&)id=[a-zA-Z0-9_-]{1,80}(?:&|$)'
export const PRODUCT_DETAIL_LEGACY_ARG_PATTERNS = Object.freeze([
  '(?:^|&)legacyAction=[^&]+',
  '(?:^|&)action=(?:quotation(?:&|$)|[^&]*%)',
  '(?:^|&)pointexchangeFlag=[^&]+',
  '(?:^|&)[^&=]*%[^&=]*(?:=|&|$)',
  '(?:^|&)id(?:=[^&]*)?&(?:.*&)?id(?:=|&|$)'
])
/** Backwards-compatible summary pattern for explicit legacy markers. */
export const PRODUCT_DETAIL_LEGACY_QUERY_PATTERN =
  '(?:^|&)(?:legacyAction=[^&]+|action=(?:quotation(?:&|$)|[^&]*%)|pointexchangeFlag=[^&]+)'

const PRODUCT_DETAIL_VALID_ID_ARG_REGEX = new RegExp(PRODUCT_DETAIL_VALID_ID_ARG_PATTERN)
const PRODUCT_DETAIL_VALID_ID_CAPTURE_REGEX = /(?:^|&)id=([a-zA-Z0-9_-]{1,80})(?:&|$)/
const PRODUCT_DETAIL_LEGACY_ARG_REGEXES = PRODUCT_DETAIL_LEGACY_ARG_PATTERNS.map(p => new RegExp(p))

export function isValidProductId(value) {
  return typeof value === 'string' && VALID_PRODUCT_ID_RE.test(value)
}

export function isValidProductSlugPath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.length > 512) return false
  if (!VALID_PRODUCT_SLUG_RE.test(path)) return false
  const root = path.split('/')[1]
  return Boolean(root && !RESERVED_ROOTS.has(root))
}

export function parseProductDetailQuery(input) {
  const withoutHash = String(input || '').split('#', 1)[0]
  const qIndex = withoutHash.indexOf('?')
  const path = qIndex < 0 ? withoutHash : withoutHash.slice(0, qIndex)
  const rawQuery = qIndex < 0 ? '' : withoutHash.slice(qIndex + 1)
  const params = new URLSearchParams(rawQuery)
  return { path, rawQuery, params }
}

export function isLegacyProductDetailQuery(rawQuery) {
  const q = typeof rawQuery === 'string' ? rawQuery : ''
  return PRODUCT_DETAIL_LEGACY_ARG_REGEXES.some(re => re.test(q))
}

export function extractRawProductId(input) {
  const { rawQuery } = parseProductDetailQuery(input)
  if (isLegacyProductDetailQuery(rawQuery)) return ''
  const match = rawQuery.match(PRODUCT_DETAIL_VALID_ID_CAPTURE_REGEX)
  return match ? match[1] : ''
}

/**
 * Determine whether a product detail URL belongs to legacy CSR rather than SSR
 * using raw undecoded query semantics identical to Nginx `map $args`:
 * - explicit legacyAction=<any> handoff marker (quote/cart/buy/config/login/collect/view)
 * - HYBRID-04A/Home quotation marker action=quotation or percent-encoded action=
 * - points redemption pointexchangeFlag=<any>
 * - any percent-encoded query key (e.g. %69d=71, %61ction=quotation, legacy%41ction=quote)
 * - duplicate id= parameter (adjacent id=71&id=72 or separated id=71&a=1&id=72)
 * - on /product-detail: missing, percent-encoded (id=%37%31), or invalid raw id
 */
export function isLegacyProductDetailRequest(input) {
  const { path, rawQuery } = parseProductDetailQuery(input)
  const logical = path.startsWith('/mx/') ? path.slice(3) : path
  if (isLegacyProductDetailQuery(rawQuery)) return true
  if (logical === PRODUCT_DETAIL_FIXED_PATH) {
    return !PRODUCT_DETAIL_VALID_ID_ARG_REGEX.test(rawQuery)
  }
  return false
}

/**
 * Parse a product detail slug inventory from either:
 * - JSON array of logical paths: ["/medical-imaging/ultrasound-system/probe-71"]
 * - JSON object mapping logical path -> productId: { "/medical-imaging/probe-71": "71" }
 * Rejects invalid paths, reserved roots, duplicates, and collisions with catalog category paths.
 */
export function parseProductDetailSlugInventory(raw = [], options = {}) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
  const catalogSet = new Set(parseCatalogCategoryPaths(options.catalogCategoryPaths ?? []))
  const map = new Map()

  const addEntry = (slugPath, idHint = '') => {
    if (!isValidProductSlugPath(slugPath)) {
      throw new Error('Invalid or reserved product detail slug path: ' + String(slugPath))
    }
    if (catalogSet.has(slugPath)) {
      throw new Error('Product detail slug collides with catalog category path: ' + slugPath)
    }
    if (map.has(slugPath)) {
      throw new Error('Duplicate product detail slug path: ' + slugPath)
    }
    const cleanHint = idHint === '' || idHint === null || idHint === undefined ? '' : String(idHint).trim()
    if (cleanHint && !isValidProductId(cleanHint)) {
      throw new Error('Invalid product ID hint for slug ' + slugPath + ': ' + cleanHint)
    }
    if (map.size >= PRODUCT_DETAIL_MAX_SLUGS) {
      throw new Error(`Product detail slug inventory exceeds maximum of ${PRODUCT_DETAIL_MAX_SLUGS} entries`)
    }
    map.set(slugPath, cleanHint)
  }

  if (Array.isArray(parsed)) {
    for (const item of parsed) addEntry(item, '')
  } else if (parsed && typeof parsed === 'object') {
    for (const [slugPath, idHint] of Object.entries(parsed)) addEntry(slugPath, idHint)
  } else {
    throw new Error('Product detail slug inventory must be a JSON array or path-to-id object')
  }

  return map
}

export function productDetailOwns(input, options = {}) {
  if (options.productDetailEnabled !== true) return false
  const { path } = parseProductDetailQuery(input)
  const logical = path.startsWith('/mx/') ? path.slice(3) : path
  if (isLegacyProductDetailRequest(input)) return false
  if (logical === PRODUCT_DETAIL_FIXED_PATH) return true
  if (options.slugMap instanceof Map) {
    return options.slugMap.has(logical)
  }
  if (options.productDetailSlugPaths) {
    const map = parseProductDetailSlugInventory(options.productDetailSlugPaths, {
      catalogCategoryPaths: options.catalogCategoryPaths ?? []
    })
    return map.has(logical)
  }
  return false
}

export function buildLegacyProductActionPath(id, action, basePath = '') {
  const cleanId = isValidProductId(id) ? id : ''
  const cleanAction = /^[a-zA-Z0-9_-]{1,32}$/.test(String(action || '')) ? String(action) : 'quote'
  const prefix = basePath === '/mx' ? '/mx' : ''
  if (!cleanId) return `${prefix}/contact-us`
  const params = new URLSearchParams({ id: cleanId, [LEGACY_ACTION_PARAM]: cleanAction })
  return `${prefix}${PRODUCT_DETAIL_FIXED_PATH}?${params.toString()}`
}
