/** HYBRID-04A: opt-in exact ownership, never a generic slug takeover. */
export const CATALOG_LIST_PATHS = Object.freeze(['/product','/ce-product','/fda-product'])
// All fixed legacy route roots at 2d94c81 plus the new gateway/private resource roots.
const reserved = new Set('mx redirect social-callback login login-other register profiles-add forgot index registration-promotion returns set-meal purchase purchase-freeshipping purchase-bundledeals purchase-discount search matching brand solution hospital-solution hospital-solution-stg-9 hospital-solution-stg-9a product-solution my my-info my-info-edit cart share cartshare order track settlement confirm pay address address-edit after-sale after-sale-detail coupon grade daily-check-in withdraw-cash withdraw-list pointexchange pointsdetails invite-for-rewards faq-issue suggestions settings level-rules financing-services financing-services-form financing-application city-partner about-medwish contact-us return-and-refund-policy privacy-policy transaction-rules certifications shipping-policy terms-and-conditions pntellectual-property-policy logistics-terms 401 blog news blog-detail news-detail hospital-projects-register hospital-projects-register-form product fda-product ce-product product-detail ar start api dev-api prod-api system gys assets icons screenshots _nuxt site-only ssr-test ssr-error-test robots sitemap admin user user-center profile withdraw invite orderconfirm payres'.split(' '))
export function parseCatalogCategoryPaths(raw = []) {
  const values = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
  if (!Array.isArray(values) || values.length > 6000) throw new Error('catalogCategoryPaths must be an array of at most 6000 paths')
  const seen = new Set()
  for (const p of values) {
    if (typeof p !== 'string' || p.length > 512 || !/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,7}$/.test(p) || reserved.has(p.split('/')[1]) || seen.has(p)) throw new Error('Invalid, reserved or duplicate category path: ' + String(p))
    seen.add(p)
  }
  return [...seen]
}
export function catalogPaths({catalogEnabled = false, catalogCategoryPaths = []} = {}) {
  const categories = parseCatalogCategoryPaths(catalogCategoryPaths)
  return catalogEnabled === true ? [...CATALOG_LIST_PATHS, ...categories] : []
}
// Only the original image search query marker is special. The raw literal is
// shared with Nginx and legacy's document handoff; no regex over unknown slugs.
export const IMAGE_SEARCH_QUERY_PATTERN = '^/product[?](?:[^#]*&)?picSearchVal=picSearch(?:&|#|$)'
const imageSearch = new RegExp(IMAGE_SEARCH_QUERY_PATTERN)
export function isLegacyImageSearch(input) { return imageSearch.test(input) }
export function catalogOwns(input, options = {}) {
  const path = input.split(/[?#]/, 1)[0]
  return catalogPaths(options).includes(path) && !isLegacyImageSearch(input)
}
