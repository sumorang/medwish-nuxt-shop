import type { RouteRecordRaw } from 'vue-router'
import { PRODUCT_DETAIL_FIXED_PATH } from './product-detail-routing.mjs'

export interface ProductDetailRouterOptions {
  productDetailEnabled?: boolean
}

/**
 * Resolve runtime Vue Router records for HYBRID-04B product detail pages.
 *
 * - When disabled (production default): removes /product-detail and
 *   /mx/product-detail templates completely, keeping HYBRID-04A behavior identical.
 * - When enabled: keeps fixed /product-detail + /mx/product-detail AND appends
 *   guarded repeatable-param slug routes (no :pathMatch / (.*) wildcard and no
 *   10,000-entry static route array). Actual slug approval is enforced in O(1)
 *   by the server slug inventory (SSR) and /__hybrid/product-slug (SPA).
 */
export function resolveProductDetailRouteRecords(
  routes: readonly RouteRecordRaw[],
  options: ProductDetailRouterOptions
): RouteRecordRaw[] {
  const mainSeed = routes.find(route => route.path === PRODUCT_DETAIL_FIXED_PATH)
  const mxSeed = routes.find(route => route.path === `/mx${PRODUCT_DETAIL_FIXED_PATH}`)
  const retained = routes.filter(
    route => route.path !== PRODUCT_DETAIL_FIXED_PATH && route.path !== `/mx${PRODUCT_DETAIL_FIXED_PATH}`
  )

  if (options.productDetailEnabled !== true) return retained
  if (!mainSeed || !mxSeed) {
    throw new Error('Missing generated product-detail route templates')
  }

  const fixedMain: RouteRecordRaw = {
    ...mainSeed,
    strict: true,
    sensitive: true
  }
  const fixedMx: RouteRecordRaw = {
    ...mxSeed,
    strict: true,
    sensitive: true
  }
  // Repeatable lowercase slug param has lower precedence than all static routes
  // (/, /about-medwish, /product, /medical-imaging, /ssr-test, etc.) and avoids
  // registering thousands of literal SKU routes in the browser router.
  const slugMain: RouteRecordRaw = {
    ...mainSeed,
    path: '/:productSlug([a-z0-9-]+)+',
    name: 'product-detail-slug',
    meta: { ...mainSeed.meta, productSlugRoute: true },
    strict: true,
    sensitive: true
  }
  const slugMx: RouteRecordRaw = {
    ...mxSeed,
    path: '/mx/:productSlug([a-z0-9-]+)+',
    name: 'mx-product-detail-slug',
    meta: { ...mxSeed.meta, site: 'mx', productSlugRoute: true },
    strict: true,
    sensitive: true
  }

  return [...retained, fixedMain, fixedMx, slugMx, slugMain]
}
