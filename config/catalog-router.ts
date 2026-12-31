import type { RouteRecordRaw } from 'vue-router'
import type { CatalogRoutingOptions } from './catalog-routing.mjs'
import { catalogPaths } from './catalog-routing.mjs'

/**
 * The generated product.vue and MX clone are templates, not unconditional
 * ownership. Expand the reviewed inventory into literal route records before
 * createRouter. Unknown paths remain truly unmatched (Nuxt's original 404).
 */
export function resolveCatalogRouteRecords(routes: readonly RouteRecordRaw[], options: CatalogRoutingOptions): RouteRecordRaw[] {
  const seeds = [routes.find(route => route.path === '/product'), routes.find(route => route.path === '/mx/product')]
  const retained = routes.filter(route => route.path !== '/product' && route.path !== '/mx/product')
  if (options.catalogEnabled !== true) return retained
  const paths = catalogPaths(options)
  const usedPaths = new Set(retained.flatMap(route => [route.path, ...(Array.isArray(route.alias) ? route.alias : route.alias ? [route.alias] : [])]))
  const usedNames = new Set(retained.map(route => route.name).filter(Boolean))
  const added: RouteRecordRaw[] = []
  for (const [i, prefix] of ['', '/mx'].entries()) {
    const seed = seeds[i]
    if (!seed) throw new Error('Missing generated catalogue route template for ' + (prefix || 'main'))
    for (const logical of paths) {
      const path = prefix + logical
      const name = logical === '/product' ? seed.name : (prefix ? 'mx-' : '') + 'catalog:' + logical.slice(1)
      if (usedPaths.has(path) || (name != null && usedNames.has(name))) throw new Error('Catalogue route collision: ' + path)
      usedPaths.add(path)
      if (name != null) usedNames.add(name)
      added.push({ ...seed, path, name, strict: true, sensitive: true })
    }
  }
  return [...retained, ...added]
}
