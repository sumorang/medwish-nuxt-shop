import type { RouteRecordRaw } from 'vue-router'

export interface BlogRouterOptions {
  blogEnabled?: boolean
}

const BLOG_TEMPLATE_PATHS = new Set(['/blog', '/mx/blog', '/blog-detail', '/mx/blog-detail'])

/**
 * Resolve runtime Vue Router records for HYBRID-05 blog/news pages.
 *
 * - When disabled (production default): removes /blog, /mx/blog, /blog-detail,
 *   and /mx/blog-detail templates completely so unmigrated /blog returns 404.
 * - When enabled: registers fixed /blog, /news, /blog-detail, /news-detail
 *   (Main + /mx) AND guarded repeatable-param /blog/:blogSlug([a-z0-9-]+)+
 *   routes (zero :pathMatch / (.*) wildcard). Actual slug approval is enforced
 *   in O(1) by the server slug inventory (SSR) and /__hybrid/blog-slug (SPA).
 */
export function resolveBlogRouteRecords(
  routes: readonly RouteRecordRaw[],
  options: BlogRouterOptions
): RouteRecordRaw[] {
  const mainListSeed = routes.find(route => route.path === '/blog')
  const mxListSeed = routes.find(route => route.path === '/mx/blog')
  const mainDetailSeed = routes.find(route => route.path === '/blog-detail')
  const mxDetailSeed = routes.find(route => route.path === '/mx/blog-detail')

  const retained = routes.filter(route => !BLOG_TEMPLATE_PATHS.has(route.path))
  if (options.blogEnabled !== true) return retained

  if (!mainListSeed || !mxListSeed || !mainDetailSeed || !mxDetailSeed) {
    throw new Error('Missing generated blog/news route templates')
  }

  const fixedRoutes: RouteRecordRaw[] = [
    { ...mainListSeed, path: '/blog', name: 'blog', strict: true, sensitive: true },
    { ...mainListSeed, path: '/news', name: 'news', strict: true, sensitive: true },
    { ...mxListSeed, path: '/mx/blog', name: 'mx-blog', meta: { ...mxListSeed.meta, site: 'mx' }, strict: true, sensitive: true },
    { ...mxListSeed, path: '/mx/news', name: 'mx-news', meta: { ...mxListSeed.meta, site: 'mx' }, strict: true, sensitive: true },
    { ...mainDetailSeed, path: '/blog-detail', name: 'blog-detail', strict: true, sensitive: true },
    { ...mainDetailSeed, path: '/news-detail', name: 'news-detail', strict: true, sensitive: true },
    { ...mxDetailSeed, path: '/mx/blog-detail', name: 'mx-blog-detail', meta: { ...mxDetailSeed.meta, site: 'mx' }, strict: true, sensitive: true },
    { ...mxDetailSeed, path: '/mx/news-detail', name: 'mx-news-detail', meta: { ...mxDetailSeed.meta, site: 'mx' }, strict: true, sensitive: true }
  ]

  const slugRoutes: RouteRecordRaw[] = [
    {
      ...mxListSeed,
      path: '/mx/blog/:blogSlug([a-z0-9-]+)+',
      name: 'mx-blog-slug',
      meta: { ...mxListSeed.meta, site: 'mx', blogSlugRoute: true },
      strict: true,
      sensitive: true
    },
    {
      ...mainListSeed,
      path: '/blog/:blogSlug([a-z0-9-]+)+',
      name: 'blog-slug',
      meta: { ...mainListSeed.meta, blogSlugRoute: true },
      strict: true,
      sensitive: true
    }
  ]

  return [...retained, ...fixedRoutes, ...slugRoutes]
}
