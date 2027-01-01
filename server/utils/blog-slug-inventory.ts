import { readFileSync, statSync } from 'node:fs'
import { parseBlogSlugInventory, type BlogSlugInventoryEntry } from '~/config/blog-routing.mjs'

interface CachedBlogInventory {
  key: string
  mtimeMs: number
  map: Map<string, BlogSlugInventoryEntry>
}

let cached: CachedBlogInventory | null = null

/**
 * Server-private, mtime-cached O(1) blog/news slug inventory loader.
 * Never exposed to runtimeConfig.public or serialized into client HTML payload.
 */
export function loadServerBlogSlugMap(options: {
  slugFile?: string
  catalogCategoryPaths?: string | readonly string[]
}): Map<string, BlogSlugInventoryEntry> {
  const filePath = String(options.slugFile || '').trim()
  if (!filePath) return new Map()

  const catalogKey = typeof options.catalogCategoryPaths === 'string'
    ? options.catalogCategoryPaths
    : JSON.stringify(options.catalogCategoryPaths ?? [])
  const cacheKey = `${filePath}|${catalogKey}`

  const info = statSync(filePath)
  if (cached && cached.key === cacheKey && cached.mtimeMs === info.mtimeMs) {
    return cached.map
  }

  const raw = readFileSync(filePath, 'utf8')
  const map = parseBlogSlugInventory(raw, {
    catalogCategoryPaths: options.catalogCategoryPaths ?? []
  })
  cached = { key: cacheKey, mtimeMs: info.mtimeMs, map }
  return map
}

export function resetServerBlogSlugCache(): void {
  cached = null
}
