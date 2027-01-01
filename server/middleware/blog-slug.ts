import { getRequestURL } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  isBlogDetailPath,
  isBlogListPath,
  isLegacyBlogRequest,
  isValidBlogSlugPath
} from '~/config/blog-routing.mjs'
import { loadServerBlogSlugMap } from '~/server/utils/blog-slug-inventory'
import type { BlogSlugContextMatch } from '~/types/blog'

/**
 * Server-side O(1) blog/news slug matcher (runs per-request after site middleware).
 *
 * - Production/staging: strictly fail-closed against NUXT_BLOG_SLUG_FILE.
 *   Unlisted or reserved (/blog/hospital-projects-register*) paths are never
 *   approved and return Nuxt's original 404 without issuing backend API calls.
 * - Local dev (blogAllowDynamicLookup=true when slug file is unset):
 *   allows valid non-reserved /blog/<slug> paths to resolve live.
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const enabled = config.public.blogEnabled === true && config.public.hybridHandoffEnabled === true
  if (!enabled) {
    event.context.blogSlug = {
      approved: false,
      slugPath: '',
      kind: 'auto',
      idHint: '',
      mode: 'disabled'
    } satisfies BlogSlugContextMatch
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
    isBlogListPath(logicalPath)
    || isBlogDetailPath(logicalPath)
    || !isValidBlogSlugPath(logicalPath)
    || isLegacyBlogRequest(logicalWithQuery)
  ) {
    event.context.blogSlug = {
      approved: false,
      slugPath: logicalPath,
      kind: 'auto',
      idHint: '',
      mode: 'inventory'
    } satisfies BlogSlugContextMatch
    return
  }

  const slugFile = String(config.blogSlugFile || '').trim()
  if (slugFile) {
    try {
      const slugMap = loadServerBlogSlugMap({
        slugFile,
        catalogCategoryPaths: config.public.catalogCategoryPaths
      })
      const entry = slugMap.get(logicalPath)
      event.context.blogSlug = {
        approved: Boolean(entry),
        slugPath: logicalPath,
        kind: entry?.kind ?? 'auto',
        idHint: entry?.idHint ?? '',
        mode: 'inventory'
      } satisfies BlogSlugContextMatch
      return
    } catch {
      event.context.blogSlug = {
        approved: false,
        slugPath: logicalPath,
        kind: 'auto',
        idHint: '',
        mode: 'inventory'
      } satisfies BlogSlugContextMatch
      return
    }
  }

  if (config.blogAllowDynamicLookup === true) {
    event.context.blogSlug = {
      approved: true,
      slugPath: logicalPath,
      kind: 'auto',
      idHint: '',
      mode: 'dev-dynamic'
    } satisfies BlogSlugContextMatch
    return
  }

  event.context.blogSlug = {
    approved: false,
    slugPath: logicalPath,
    kind: 'auto',
    idHint: '',
    mode: 'inventory'
  } satisfies BlogSlugContextMatch
})
