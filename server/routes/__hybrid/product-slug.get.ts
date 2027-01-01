import { getQuery, setHeader } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { catalogPaths } from '~/config/catalog-routing.mjs'
import {
  isLegacyProductDetailRequest,
  isValidProductSlugPath,
  PRODUCT_DETAIL_FIXED_PATH
} from '~/config/product-detail-routing.mjs'
import { loadServerProductSlugMap } from '~/server/utils/product-slug-inventory'

/**
 * Lightweight O(1) product slug lookup for client-side SPA navigation.
 * Returns ~30 bytes ({ approved, idHint }) with no-store; never exposes the slug list.
 */
export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')

  const config = useRuntimeConfig(event)
  const enabled = config.public.productDetailEnabled === true && config.public.hybridHandoffEnabled === true
  if (!enabled) return { approved: false }

  const query = getQuery(event)
  const rawInput = typeof query.path === 'string' ? query.path : ''
  if (!rawInput.startsWith('/') || rawInput.length > 1024) return { approved: false }

  const cleanInput = rawInput.split('#', 1)[0] ?? ''
  const [rawPath = '', rawSearch = ''] = cleanInput.split('?')
  const logicalPath = rawPath.startsWith('/mx/') ? rawPath.slice(3) : rawPath
  const logicalWithQuery = rawSearch ? `${logicalPath}?${rawSearch}` : logicalPath

  if (isLegacyProductDetailRequest(logicalWithQuery)) return { approved: false }
  if (logicalPath === PRODUCT_DETAIL_FIXED_PATH) return { approved: true }
  if (!isValidProductSlugPath(logicalPath)) {
    return { approved: false }
  }

  const catalogSet = new Set(
    catalogPaths({
      catalogEnabled: config.public.catalogEnabled === true,
      catalogCategoryPaths: config.public.catalogCategoryPaths
    })
  )
  if (catalogSet.has(logicalPath)) return { approved: false }

  const slugFile = String(config.productDetailSlugFile || '').trim()
  if (slugFile) {
    try {
      const slugMap = loadServerProductSlugMap({
        slugFile,
        catalogCategoryPaths: config.public.catalogCategoryPaths
      })
      if (!slugMap.has(logicalPath)) return { approved: false }
      const idHint = slugMap.get(logicalPath) || ''
      return idHint ? { approved: true, idHint } : { approved: true }
    } catch {
      return { approved: false }
    }
  }

  if (config.productDetailAllowDynamicLookup === true) {
    return { approved: true }
  }

  return { approved: false }
})
