import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseProductDetailSlugInventory } from '~/config/product-detail-routing.mjs'

interface CachedInventory {
  filePath: string
  catalogKey: string
  mtimeMs: number
  slugMap: Map<string, string>
}

let cached: CachedInventory | null = null

/**
 * Load the server-side product detail slug inventory from a JSON file on disk
 * with automatic mtime-based reload and O(1) Map lookup.
 * Never serialized into runtimeConfig.public or __NUXT_DATA__.
 */
export function loadServerProductSlugMap(options: {
  slugFile?: string
  catalogCategoryPaths?: string | readonly string[]
}): Map<string, string> {
  const rawFile = String(options.slugFile || '').trim()
  if (!rawFile) return new Map()

  const filePath = resolve(rawFile)
  const catalogKey = typeof options.catalogCategoryPaths === 'string'
    ? options.catalogCategoryPaths
    : JSON.stringify(options.catalogCategoryPaths ?? [])

  const stat = statSync(filePath)
  if (
    cached
    && cached.filePath === filePath
    && cached.catalogKey === catalogKey
    && cached.mtimeMs === stat.mtimeMs
  ) {
    return cached.slugMap
  }

  const content = readFileSync(filePath, 'utf8')
  const slugMap = parseProductDetailSlugInventory(content, {
    catalogCategoryPaths: options.catalogCategoryPaths ?? []
  })
  cached = { filePath, catalogKey, mtimeMs: stat.mtimeMs, slugMap }
  return slugMap
}

export function resetServerProductSlugCache(): void {
  cached = null
}
