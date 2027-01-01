import type { RouterConfig } from 'nuxt/schema'
import { useRuntimeConfig } from '#app'
import { resolveBlogRouteRecords } from '~/config/blog-router'
import { resolveCatalogRouteRecords } from '~/config/catalog-router'
import { resolveProductDetailRouteRecords } from '~/config/product-detail-router'

// Nuxt invokes routes() before creating each SSR or browser router. Use the
// runtime config from this app, keeping production opt-in routes removed when disabled.
export default {
  routes: (routes) => {
    const { public: config } = useRuntimeConfig()
    const hybrid = config.hybridHandoffEnabled === true
    const withCatalog = resolveCatalogRouteRecords(routes, {
      catalogEnabled: config.catalogEnabled === true && hybrid,
      catalogCategoryPaths: config.catalogCategoryPaths
    })
    const withBlog = resolveBlogRouteRecords(withCatalog, {
      blogEnabled: config.blogEnabled === true && hybrid
    })
    return resolveProductDetailRouteRecords(withBlog, {
      productDetailEnabled: config.productDetailEnabled === true && hybrid
    })
  }
} satisfies RouterConfig
