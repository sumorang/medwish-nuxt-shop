import { getQuery, setHeader } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { splitLogical } from '~/config/hybrid-handoff.mjs'
import {
  isBlogDetailPath,
  isBlogListPath,
  isLegacyBlogRequest,
  isValidBlogSlugPath
} from '~/config/blog-routing.mjs'
import { loadServerBlogSlugMap } from '~/server/utils/blog-slug-inventory'

/**
 * Lightweight O(1) ownership check for fixed blog routes (/blog, /news,
 * /blog-detail, /news-detail) and approved /blog/<slug> paths.
 * Used by BOTH Nuxt SPA navigation and legacy CSR -> SSR handoff so the full
 * slug inventory never enters /__hybrid/manifest or the browser payload.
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
  if (!splitLogical(logicalFull)) {
    return { approved: false }
  }

  const logicalPath = logicalFull.split('?', 1)[0] || ''
  if (isLegacyBlogRequest(logicalFull)) {
    return { approved: false }
  }

  if (isBlogListPath(logicalPath)) {
    return { approved: true, kind: 'list' }
  }

  if (isBlogDetailPath(logicalPath)) {
    return { approved: true, kind: 'detail' }
  }

  if (!isValidBlogSlugPath(logicalPath)) {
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
