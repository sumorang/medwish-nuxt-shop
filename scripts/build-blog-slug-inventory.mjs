// Reusable HYBRID-05-R1 server-side blog slug inventory builder.
// Reads legacy medwish-shop/src/api/blog.json (read-only, 187 historical mappings)
// and optional reviewed category/article sources to emit a validated server-private
// NUXT_BLOG_SLUG_FILE JSON without widening wildcard routing.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  isValidBlogId,
  isValidBlogSlugPath,
  parseBlogSlugInventory
} from '../config/blog-routing.mjs'

const STRICT_SEGMENT_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Matches legacy medwish-shop/src/utils/index.ts `fnGetSlug`.
 */
export function normalizeLegacyBlogSlug(raw) {
  if (!raw) return ''
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[/\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Classify and migrate legacy `src/api/blog.json` mappings into a validated
 * server-side `NUXT_BLOG_SLUG_FILE` inventory (`path -> { kind: 'article', id }`).
 *
 * Special URL compatibility strategies (without widening wildcard routes):
 * 1. Embedded query string in key (e.g. `foo?sl=fr`): strip query to obtain
 *    the strict path `/blog/foo`; query parameters remain allowed on SSR and
 *    are stripped from canonical automatically.
 * 2. Punctuation/dot or uppercase/ampersand in key (e.g. `vs.` or `Units...&...`):
 *    emit the legacy `fnGetSlug`-normalized strict slug into SSR inventory so
 *    normalized URLs resolve directly by article ID; keep raw unnormalized
 *    paths outside Nuxt's strict route grammar (handled by legacy CSR or
 *    explicit pre-release 301 redirect rules).
 */
export function buildBlogSlugInventoryFromLegacy(legacyBlogMap, options = {}) {
  if (!legacyBlogMap || typeof legacyBlogMap !== 'object' || Array.isArray(legacyBlogMap)) {
    throw new Error('Legacy blog.json must be a plain slug -> articleId object')
  }

  const catalogCategoryPaths = options.catalogCategoryPaths ?? []
  const extraEntries = options.extraEntries ?? {}
  const inventory = {}
  const directEntries = []
  const specialEntries = []
  const skippedEntries = []

  for (const [rawKey, rawId] of Object.entries(legacyBlogMap)) {
    const id = String(rawId ?? '').trim()
    if (!isValidBlogId(id)) {
      skippedEntries.push({ rawKey, rawId, reason: 'invalid-article-id' })
      continue
    }

    const qIndex = rawKey.indexOf('?')
    const rawPathPart = qIndex >= 0 ? rawKey.slice(0, qIndex) : rawKey
    const embeddedQuery = qIndex >= 0 ? rawKey.slice(qIndex) : ''

    if (qIndex < 0 && STRICT_SEGMENT_RE.test(rawPathPart)) {
      const targetPath = `/blog/${rawPathPart}`
      if (!isValidBlogSlugPath(targetPath)) {
        skippedEntries.push({ rawKey, id, reason: 'reserved-or-invalid-path' })
        continue
      }
      if (targetPath in inventory) {
        skippedEntries.push({ rawKey, id, reason: 'duplicate-target-path', targetPath })
        continue
      }
      inventory[targetPath] = { kind: 'article', id }
      directEntries.push({ rawKey, targetPath, id })
      continue
    }

    // Special legacy key classification
    let reason = 'non-canonical-characters'
    let strategy = 'emit-fnGetSlug-normalized-ssr-and-keep-raw-legacy'
    let normalizedSegment = ''

    if (qIndex >= 0 && STRICT_SEGMENT_RE.test(rawPathPart)) {
      reason = 'embedded-query-in-key'
      strategy = 'strip-query-to-strict-path-ssr-and-clean-canonical'
      normalizedSegment = rawPathPart
    } else {
      if (rawPathPart.includes('.')) reason = 'contains-dot-punctuation'
      else if (/[A-Z]/.test(rawPathPart) || rawPathPart.includes('&')) reason = 'contains-uppercase-or-ampersand'
      normalizedSegment = normalizeLegacyBlogSlug(rawPathPart)
    }

    const targetPath = normalizedSegment ? `/blog/${normalizedSegment}` : ''
    if (!targetPath || !isValidBlogSlugPath(targetPath)) {
      skippedEntries.push({ rawKey, id, reason: `unmappable:${reason}` })
      continue
    }
    if (targetPath in inventory) {
      skippedEntries.push({ rawKey, id, reason: `collision:${reason}`, targetPath })
      continue
    }

    inventory[targetPath] = { kind: 'article', id }
    specialEntries.push({
      rawKey,
      id,
      reason,
      embeddedQuery,
      targetPath,
      rawPathOwnedBy: qIndex >= 0 && STRICT_SEGMENT_RE.test(rawPathPart) ? 'nuxt-ssr' : 'legacy-csr',
      strategy
    })
  }

  for (const [slugPath, meta] of Object.entries(extraEntries)) {
    if (slugPath in inventory) {
      throw new Error(`Extra blog slug collides with legacy inventory entry: ${slugPath}`)
    }
    inventory[slugPath] = meta
  }

  // Validate final inventory strictly through the production parser
  const validatedMap = parseBlogSlugInventory(inventory, { catalogCategoryPaths })

  return {
    inventory,
    validatedSize: validatedMap.size,
    report: {
      totalLegacyEntries: Object.keys(legacyBlogMap).length,
      directCount: directEntries.length,
      specialCount: specialEntries.length,
      skippedCount: skippedEntries.length,
      specialEntries,
      skippedEntries
    }
  }
}

function parseCliArgs(argv) {
  const out = { legacyBlogJson: '', outFile: '', catalogPaths: [], showReport: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--legacy-blog-json') out.legacyBlogJson = argv[++i] || ''
    else if (arg === '--out') out.outFile = argv[++i] || ''
    else if (arg === '--catalog-paths') out.catalogPaths = JSON.parse(argv[++i] || '[]')
    else if (arg === '--report') out.showReport = true
    else throw new Error('Unknown argument: ' + arg)
  }
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseCliArgs(process.argv.slice(2))
  if (!opts.legacyBlogJson) {
    throw new Error('Usage: node scripts/build-blog-slug-inventory.mjs --legacy-blog-json <path> [--out <file>] [--catalog-paths <json>] [--report]')
  }
  const raw = JSON.parse(readFileSync(resolve(opts.legacyBlogJson), 'utf8'))
  const result = buildBlogSlugInventoryFromLegacy(raw, { catalogCategoryPaths: opts.catalogPaths })
  const jsonText = JSON.stringify(result.inventory, null, 2) + '\n'
  if (opts.outFile) {
    writeFileSync(resolve(opts.outFile), jsonText, 'utf8')
  } else if (!opts.showReport) {
    process.stdout.write(jsonText)
  }
  if (opts.showReport) {
    process.stdout.write(JSON.stringify(result.report, null, 2) + '\n')
  }
}
