import { parseCatalogCategoryPaths } from './catalog-routing.mjs'

/**
 * HYBRID-05: opt-in scalable blog/news SSR routing.
 *
 * Fixed /blog (/news), /blog-detail (/news-detail), and reviewed /blog/<slug>
 * paths loaded from a server-side inventory (never stuffed into public env
 * vars or HTML payload). Hospital project registration/form routes and
 * malformed/duplicate/encoded detail IDs stay on legacy CSR.
 */
export const BLOG_LIST_PATHS = Object.freeze(['/blog', '/news'])
export const BLOG_DETAIL_PATHS = Object.freeze(['/blog-detail', '/news-detail'])
export const BLOG_SLUG_PREFIX = '/blog/'
export const BLOG_MAX_SLUGS = 100_000

/**
 * Reserved /blog/* subpaths owned by separate marketing/form flows (NOT D1 Blog).
 * These MUST always remain on legacy CSR even when blog SSR is enabled.
 */
export const RESERVED_BLOG_SLUGS = new Set([
  'hospital-projects-register',
  'hospital-projects-register-form'
])

const VALID_BLOG_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/
const VALID_BLOG_SLUG_RE = /^\/blog\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,3}$/

/**
 * Shared raw $args patterns used verbatim by BOTH Node gateway and Nginx maps.
 * Strictly within the PCRE / JS-RegExp intersection so both gateways execute
 * identical ownership rules on raw undecoded query strings.
 */
export const BLOG_VALID_ID_ARG_PATTERN = '(?:^|&)id=[a-zA-Z0-9_-]{1,80}(?:&|$)'
export const BLOG_LIST_LEGACY_ARG_PATTERNS = Object.freeze([
  // Any percent-encoded query parameter key (e.g. %69d=12)
  '(?:^|&)[^&=]*%[^&=]*(?:=|&|$)',
  // Duplicate id= parameter (adjacent or separated)
  '(?:^|&)id(?:=[^&]*)?&(?:.*&)?id(?:=|&|$)',
  // Explicit id= present with invalid or percent-encoded characters (empty id= allowed as "all")
  '(?:^|&)id=[^&]*[^a-zA-Z0-9_&-][^&]*(?:&|$)',
  // Explicit id= exceeding 80 chars
  '(?:^|&)id=[a-zA-Z0-9_-]{81,}(?:&|$)'
])
export const BLOG_DETAIL_LEGACY_ARG_PATTERNS = Object.freeze([
  '(?:^|&)[^&=]*%[^&=]*(?:=|&|$)',
  '(?:^|&)id(?:=[^&]*)?&(?:.*&)?id(?:=|&|$)'
])

const BLOG_VALID_ID_ARG_REGEX = new RegExp(BLOG_VALID_ID_ARG_PATTERN)
const BLOG_VALID_ID_CAPTURE_REGEX = /(?:^|&)id=([a-zA-Z0-9_-]{1,80})(?:&|$)/
const BLOG_LIST_LEGACY_ARG_REGEXES = BLOG_LIST_LEGACY_ARG_PATTERNS.map(p => new RegExp(p))
const BLOG_DETAIL_LEGACY_ARG_REGEXES = BLOG_DETAIL_LEGACY_ARG_PATTERNS.map(p => new RegExp(p))

export function isValidBlogId(value) {
  return typeof value === 'string' && VALID_BLOG_ID_RE.test(value)
}

export function isBlogListPath(logicalPath) {
  return BLOG_LIST_PATHS.includes(logicalPath)
}

export function isBlogDetailPath(logicalPath) {
  return BLOG_DETAIL_PATHS.includes(logicalPath)
}

export function isValidBlogSlugPath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.length > 512) return false
  if (!VALID_BLOG_SLUG_RE.test(path)) return false
  const firstSub = path.slice(BLOG_SLUG_PREFIX.length).split('/')[0]
  return Boolean(firstSub && !RESERVED_BLOG_SLUGS.has(firstSub))
}

export function parseBlogQuery(input) {
  const withoutHash = String(input || '').split('#', 1)[0]
  const qIndex = withoutHash.indexOf('?')
  const path = qIndex < 0 ? withoutHash : withoutHash.slice(0, qIndex)
  const rawQuery = qIndex < 0 ? '' : withoutHash.slice(qIndex + 1)
  const params = new URLSearchParams(rawQuery)
  return { path, rawQuery, params }
}

export function extractRawBlogId(input) {
  const { path, rawQuery } = parseBlogQuery(input)
  const logical = path.startsWith('/mx/') ? path.slice(3) : path
  const legacyRegexes = isBlogDetailPath(logical) ? BLOG_DETAIL_LEGACY_ARG_REGEXES : BLOG_LIST_LEGACY_ARG_REGEXES
  if (legacyRegexes.some(re => re.test(rawQuery))) return ''
  const match = rawQuery.match(BLOG_VALID_ID_CAPTURE_REGEX)
  return match ? match[1] : ''
}

/**
 * Determine whether a blog/news URL belongs to legacy CSR rather than SSR
 * using raw undecoded query semantics identical to Nginx `map $args`:
 * - Reserved /blog/hospital-projects-register* paths always stay on legacy CSR
 * - Fixed /blog-detail & /news-detail require a single valid unencoded raw id=
 * - Fixed /blog & /news reject encoded keys, duplicate id=, and invalid id=
 * - Approved /blog/<slug> paths reject encoded keys and duplicate id=
 */
export function isLegacyBlogRequest(input) {
  const { path, rawQuery } = parseBlogQuery(input)
  const logical = path.startsWith('/mx/') ? path.slice(3) : path
  if (logical.startsWith(BLOG_SLUG_PREFIX)) {
    const firstSub = logical.slice(BLOG_SLUG_PREFIX.length).split('/')[0]
    if (RESERVED_BLOG_SLUGS.has(firstSub)) return true
  }
  if (isBlogDetailPath(logical)) {
    if (BLOG_DETAIL_LEGACY_ARG_REGEXES.some(re => re.test(rawQuery))) return true
    return !BLOG_VALID_ID_ARG_REGEX.test(rawQuery)
  }
  if (isBlogListPath(logical) || isValidBlogSlugPath(logical)) {
    return BLOG_LIST_LEGACY_ARG_REGEXES.some(re => re.test(rawQuery))
  }
  return false
}

function normalizeBlogSlugMeta(rawMeta, slugPath) {
  if (rawMeta === '' || rawMeta === null || rawMeta === undefined) {
    return Object.freeze({ kind: 'auto', idHint: '' })
  }
  if (typeof rawMeta === 'string') {
    const trimmed = rawMeta.trim()
    if (!trimmed) return Object.freeze({ kind: 'auto', idHint: '' })
    const typed = /^(category|article|auto):(.*)$/.exec(trimmed)
    if (typed) {
      const kind = typed[1]
      const idHint = typed[2].trim()
      if (idHint && !isValidBlogId(idHint)) {
        throw new Error('Invalid blog ID hint for slug ' + slugPath + ': ' + idHint)
      }
      return Object.freeze({ kind, idHint })
    }
    if (!isValidBlogId(trimmed)) {
      throw new Error('Invalid blog ID hint for slug ' + slugPath + ': ' + trimmed)
    }
    return Object.freeze({ kind: 'article', idHint: trimmed })
  }
  if (typeof rawMeta === 'object' && !Array.isArray(rawMeta)) {
    const kind = rawMeta.kind === undefined ? 'auto' : String(rawMeta.kind).trim()
    if (kind !== 'category' && kind !== 'article' && kind !== 'auto') {
      throw new Error('Invalid blog slug kind for ' + slugPath + ': ' + kind)
    }
    const rawId = rawMeta.id ?? rawMeta.idHint ?? ''
    const idHint = rawId === '' || rawId === null || rawId === undefined ? '' : String(rawId).trim()
    if (idHint && !isValidBlogId(idHint)) {
      throw new Error('Invalid blog ID hint for slug ' + slugPath + ': ' + idHint)
    }
    return Object.freeze({ kind, idHint })
  }
  throw new Error('Invalid blog slug inventory entry for ' + slugPath)
}

/**
 * Parse a blog/news slug inventory from either:
 * - JSON array of logical /blog/<slug> paths
 * - JSON object mapping logical /blog/<slug> path -> id string | "category:<id>" | "article:<id>" | { kind, id }
 * Rejects invalid paths, reserved hospital-projects paths, duplicates, and collisions.
 */
export function parseBlogSlugInventory(raw = [], options = {}) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
  const catalogSet = new Set(parseCatalogCategoryPaths(options.catalogCategoryPaths ?? []))
  const map = new Map()

  const addEntry = (slugPath, rawMeta) => {
    if (!isValidBlogSlugPath(slugPath)) {
      throw new Error('Invalid or reserved blog slug path: ' + String(slugPath))
    }
    if (catalogSet.has(slugPath)) {
      throw new Error('Blog slug collides with catalog category path: ' + slugPath)
    }
    if (map.has(slugPath)) {
      throw new Error('Duplicate blog slug path: ' + slugPath)
    }
    if (map.size >= BLOG_MAX_SLUGS) {
      throw new Error(`Blog slug inventory exceeds maximum of ${BLOG_MAX_SLUGS} entries`)
    }
    map.set(slugPath, normalizeBlogSlugMeta(rawMeta, slugPath))
  }

  if (Array.isArray(parsed)) {
    for (const item of parsed) addEntry(item, '')
  } else if (parsed && typeof parsed === 'object') {
    for (const [slugPath, meta] of Object.entries(parsed)) addEntry(slugPath, meta)
  } else {
    throw new Error('Blog slug inventory must be a JSON array or path-to-metadata object')
  }

  return map
}

export function blogOwns(input, options = {}) {
  if (options.blogEnabled !== true) return false
  const { path } = parseBlogQuery(input)
  const logical = path.startsWith('/mx/') ? path.slice(3) : path
  if (isLegacyBlogRequest(input)) return false
  if (isBlogListPath(logical) || isBlogDetailPath(logical)) return true
  if (options.slugMap instanceof Map) {
    return options.slugMap.has(logical)
  }
  if (options.blogSlugPaths) {
    const map = parseBlogSlugInventory(options.blogSlugPaths, {
      catalogCategoryPaths: options.catalogCategoryPaths ?? []
    })
    return map.has(logical)
  }
  return false
}
