import type { RouterConfig } from 'nuxt/schema'
import { useRuntimeConfig } from '#app'
import { resolveCatalogRouteRecords } from '~/config/catalog-router'

// Nuxt invokes routes() before creating each SSR or browser router. Use the
// runtime inventory from this app, not a build-time list or a wildcard page.
export default {
  routes: (routes) => {
    const { public: config } = useRuntimeConfig()
    return resolveCatalogRouteRecords(routes, {
      catalogEnabled: config.catalogEnabled === true && config.hybridHandoffEnabled === true,
      catalogCategoryPaths: config.catalogCategoryPaths
    })
  }
} satisfies RouterConfig
