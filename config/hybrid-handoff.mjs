// Same-origin handoff protocol, shared verbatim with the isolated legacy patch.
// Only the gateway decides whether the paired builds are enabled.
export const MANIFEST_PATH = '/__hybrid/manifest'
export const HANDOFF_PATH = '/__legacy-handoff'
export const HANDOFF_VERSION = 1
const exact = new Set(['/registration-promotion','/returns','/set-meal','/purchase','/purchase-freeshipping','/purchase-bundledeals','/purchase-discount','/search','/matching','/brand','/solution','/hospital-solution','/hospital-solution-stg-9','/hospital-solution-stg-9a','/product-solution','/my','/my-info','/my-info-edit','/cart','/cartshare','/order','/track','/settlement','/address','/address-edit','/after-sale','/after-sale-detail','/coupon','/grade','/daily-check-in','/withdraw-cash','/withdraw-list','/pointexchange','/pointsdetails','/invite-for-rewards','/faq-issue','/suggestions','/settings','/financing-services','/financing-services-form','/financing-application','/city-partner','/blog','/news','/blog-detail','/news-detail','/hospital-projects-register','/blog/hospital-projects-register','/hospital-projects-register-form','/blog/hospital-projects-register-form','/product','/fda-product','/ce-product','/product-detail','/ar','/start','/register','/profiles-add','/login','/forgot'])
// Protected routes are dealt with by the original legacy guard/login UI.
const guest = new Set(['/product','/product-detail','/fda-product','/ce-product','/product-solution','/solution','/hospital-solution','/hospital-solution-stg-9','/hospital-solution-stg-9a','/blog','/news','/blog-detail','/news-detail','/blog/hospital-projects-register','/hospital-projects-register','/city-partner','/ar','/start','/purchase','/purchase-freeshipping','/purchase-bundledeals','/purchase-discount','/search','/register','/profiles-add','/forgot','/login'])
const restrictedRoots = new Set(['api','dev-api','prod-api','system','gys','mx','admin','site-only','ssr-test','ssr-error-test','robots','sitemap','pay','confirm','redirect','social-callback','login-other','live'])

export function splitLogical(input) {
  if (typeof input !== 'string' || input.length > 4096 || !input.startsWith('/') || /[\\\x00-\x20\x7f]/.test(input)) return null
  const path = input.split(/[?#]/, 1)[0]
  if (!/^\/(?:[a-zA-Z0-9-]+(?:\/[a-zA-Z0-9-]+)*)?$/.test(path)) return null
  const suffix = input.slice(path.length)
  if (suffix.startsWith('?') && [...new URLSearchParams(suffix.split('#', 1)[0]).keys()].some(k => /^(?:token|access_token|refresh_token|authorization|password|shop_admin-token)$/i.test(k))) return null
  return { path, suffix }
}

export function createHandoffManifest(paths, enabled) {
  return { version: HANDOFF_VERSION, enabled: enabled === true, paths: [...paths] }
}

export async function loadHandoffManifest(fetcher = fetch) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 1500)
  try {
    const r = await fetcher(MANIFEST_PATH, { cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: controller.signal })
    if (!r.ok) return null
    const m = await r.json()
    if (m?.version !== HANDOFF_VERSION || m.enabled !== true || !Array.isArray(m.paths) || !m.paths.includes('/') || !m.paths.includes('/index') || !m.paths.every(p => splitLogical(p)?.path === p)) return null
    return m
  } catch { return null } finally { clearTimeout(timer) }
}

// The image file lives in the old SPA; its result document must stay there.
const imageSearch = input => /^\/product[?](?:[^#]*&)?picSearchVal=picSearch(?:&|#|$)/.test(input)

export function legacyTarget(input, manifest, allowDynamic = false) {
  const target = splitLogical(input)
  if (!target || !manifest?.enabled || (manifest.paths.includes(target.path) && !imageSearch(input))) return null
  const root = target.path.split('/')[1]
  if (!root || restrictedRoots.has(root.toLowerCase())) return null
  if (exact.has(target.path)) return { ...target, input, guest: guest.has(target.path) }
  // Only generated category/product/known article slug targets can use the catch-all.
  if (allowDynamic && /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(target.path.slice(1))) return { ...target, input, guest: true }
  return null
}

export function makeLegacyDocument(input, { base, manifest, allowDynamic = false, returnTo = '/' }) {
  if (base !== '' && base !== '/mx') return null
  const target = legacyTarget(input, manifest, allowDynamic)
  if (!target) return null
  // PC login and anonymous protected paths require a mounted legacy shell before the original dialog opens.
  if (target.path === '/login' || !target.guest) {
    const ret = splitLogical(returnTo)
    const safeReturn = ret && manifest.paths.includes(ret.path) ? returnTo : '/index'
    const query = new URLSearchParams({ target: input, returnTo: safeReturn })
    return `${base}${HANDOFF_PATH}?${query}`
  }
  return `${base}${input}`
}

export function ssrDocumentFor(input, base, manifest, initial = false) {
  const target = splitLogical(input)
  if (initial || !target || !manifest?.enabled || !manifest.paths.includes(target.path) || imageSearch(input) || (base !== '' && base !== '/mx')) return null
  return `${base}${input}`
}

export function safeReturnTarget(input, manifest) {
  const target = splitLogical(input)
  if (!target || !manifest?.enabled) return null
  if (manifest.paths.includes(target.path)) return input
  return legacyTarget(input, manifest)?.input ?? null
}

/** VueUse useStorage(null) uses the `any` serializer (the raw string). */
export function readLegacyToken(storage) {
  try {
    const v = storage?.getItem('shop_Admin-Token')
    return typeof v === 'string' && v.length <= 8192 && v.trim() === v && v !== 'null' && v !== 'undefined' && !/[\x00-\x1f\x7f]/.test(v) ? v : ''
  } catch { return '' }
}
