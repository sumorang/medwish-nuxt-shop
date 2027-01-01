import { getQuery, setHeader } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { isLegacyBlogRequest, isValidBlogSlugPath } from '~/config/blog-routing.mjs'
import { loadServerBlogSlugMap } from '~/server/utils/blog-slug-inventory'

/**
 * Lightweight O(1) client SPA lookup for /blog/<slug> ownership.
 * Keeps large article/category slug inventories strictly server-side (~45 bytes).
 */
export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const config = useRuntimeConfig(event)
  if (config.public.blogEnabled !== true || config.public.hybridHandoffEnabled !== true) {
    return { approved: false }
  }

  const query = getQuery(event)
  const raw = typeof query.path === 'string' ? query.path : ''
  if (!raw || raw.length > 1024 || !raw.startsWith('/')) {
    return { approved: false }
  }

  const withoutHash = raw.split('#', 1)[0] || ''
  const logicalFull = withoutHash.startsWith('/mx/') ? withoutHash.slice(3) : withoutHash
  const logicalPath = logicalFull.split('?', 1)[0] || ''

  if (!isValidBlogSlugPath(logicalPath) || isLegacyBlogRequest(logicalFull)) {
    return { approved: false }
  }

  const slugFile = String(config.blogSlugFile || '').trim()
  if (slugFile) {
    try {
      const slugMap = loadServerBlogSlugMap({
        slugFile,
        catalogCategoryPaths: config.public.catalogCategoryPaths
      })
      const entry = slugMap.get(logicalPath)
      if (!entry) return { approved: false }
      return {
        approved: true,
        kind: entry.kind,
        ...(entry.idHint ? { idHint: entry.idHint } : {})
      }
    } catch {
      return { approved: false }
    }
  }

  if (config.blogAllowDynamicLookup === true) {
    return { approved: true, kind: 'auto' }
  }

  return { approved: false }
})
