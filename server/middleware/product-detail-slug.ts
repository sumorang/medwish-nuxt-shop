import { getRequestURL } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { catalogPaths } from '~/config/catalog-routing.mjs'
import {
  isLegacyProductDetailRequest,
  isValidProductSlugPath,
  PRODUCT_DETAIL_FIXED_PATH
} from '~/config/product-detail-routing.mjs'
import { loadServerProductSlugMap } from '~/server/utils/product-slug-inventory'
import type { ProductSlugContextMatch } from '~/types/product-detail'

/**
 * Server-side O(1) product slug matcher (runs per-request after site middleware).
 *
 * - Production/staging: strictly fail-closed against NUXT_PRODUCT_DETAIL_SLUG_FILE.
 *   Unlisted paths are never marked approved and return Nuxt's original 404 without
 *   issuing backend API calls.
 * - Local dev (productDetailAllowDynamicLookup=true when slug file is unset):
 *   allows valid non-reserved, non-migrated, non-catalog slugs to resolve live.
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const enabled = config.public.productDetailEnabled === true && config.public.hybridHandoffEnabled === true
  if (!enabled) {
    event.context.productDetailSlug = {
      approved: false,
      slugPath: '',
      idHint: '',
      mode: 'disabled'
    } satisfies ProductSlugContextMatch
    return
  }

  const method = event.method.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') return

  const rawReqUrl = String(event.node.req.url || '')
  const rawWithoutHash = rawReqUrl.split('#', 1)[0] || ''
  const qIndex = rawWithoutHash.indexOf('?')
  const rawPathname = qIndex < 0 ? rawWithoutHash : rawWithoutHash.slice(0, qIndex)
  const rawSearch = qIndex < 0 ? '' : rawWithoutHash.slice(qIndex)
  const url = rawPathname ? null : getRequestURL(event)
  const pathname = rawPathname || url?.pathname || ''
  const search = rawPathname ? rawSearch : (url?.search || '')
  const logicalPath = pathname.startsWith('/mx/') ? pathname.slice(3) : pathname
  const logicalWithQuery = logicalPath + search

  if (
    logicalPath === PRODUCT_DETAIL_FIXED_PATH
    || !isValidProductSlugPath(logicalPath)
    || isLegacyProductDetailRequest(logicalWithQuery)
  ) {
    event.context.productDetailSlug = {
      approved: false,
      slugPath: logicalPath,
      idHint: '',
      mode: 'inventory'
    } satisfies ProductSlugContextMatch
    return
  }

  const catalogSet = new Set(
    catalogPaths({
      catalogEnabled: config.public.catalogEnabled === true,
      catalogCategoryPaths: config.public.catalogCategoryPaths
    })
  )
  if (catalogSet.has(logicalPath)) {
    event.context.productDetailSlug = {
      approved: false,
      slugPath: logicalPath,
      idHint: '',
      mode: 'inventory'
    } satisfies ProductSlugContextMatch
    return
  }

  const slugFile = String(config.productDetailSlugFile || '').trim()
  if (slugFile) {
    try {
      const slugMap = loadServerProductSlugMap({
        slugFile,
        catalogCategoryPaths: config.public.catalogCategoryPaths
      })
      const approved = slugMap.has(logicalPath)
      event.context.productDetailSlug = {
        approved,
        slugPath: logicalPath,
        idHint: approved ? (slugMap.get(logicalPath) ?? '') : '',
        mode: 'inventory'
      } satisfies ProductSlugContextMatch
      return
    } catch {
      // Fail closed if inventory file is unreadable or invalid
      event.context.productDetailSlug = {
        approved: false,
        slugPath: logicalPath,
        idHint: '',
        mode: 'inventory'
      } satisfies ProductSlugContextMatch
      return
    }
  }

  if (config.productDetailAllowDynamicLookup === true) {
    event.context.productDetailSlug = {
      approved: true,
      slugPath: logicalPath,
      idHint: '',
      mode: 'dev-dynamic'
    } satisfies ProductSlugContextMatch
    return
  }

  event.context.productDetailSlug = {
    approved: false,
    slugPath: logicalPath,
    idHint: '',
    mode: 'inventory'
  } satisfies ProductSlugContextMatch
})
