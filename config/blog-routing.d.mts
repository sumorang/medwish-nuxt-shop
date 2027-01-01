export const BLOG_LIST_PATHS: readonly ['/blog', '/news']
export const BLOG_DETAIL_PATHS: readonly ['/blog-detail', '/news-detail']
export const BLOG_SLUG_PREFIX: '/blog/'
export const BLOG_MAX_SLUGS: number
export const RESERVED_BLOG_SLUGS: ReadonlySet<string>
export const BLOG_VALID_ID_ARG_PATTERN: string
export const BLOG_LIST_LEGACY_ARG_PATTERNS: readonly string[]
export const BLOG_DETAIL_LEGACY_ARG_PATTERNS: readonly string[]

export interface BlogSlugInventoryEntry {
  readonly kind: 'category' | 'article' | 'auto'
  readonly idHint: string
}

export interface BlogRoutingOptions {
  blogEnabled?: boolean
  blogSlugPaths?: string | readonly string[] | Record<string, string | { kind?: string; id?: string; idHint?: string }>
  slugMap?: Map<string, BlogSlugInventoryEntry>
  catalogCategoryPaths?: string | readonly string[]
}

export function isValidBlogId(value: unknown): value is string
export function isBlogListPath(logicalPath: string): boolean
export function isBlogDetailPath(logicalPath: string): boolean
export function isValidBlogSlugPath(path: unknown): path is string
export function parseBlogQuery(input: string): { path: string; rawQuery: string; params: URLSearchParams }
export function extractRawBlogId(input: string): string
export function isLegacyBlogRequest(input: string): boolean
export function parseBlogSlugInventory(
  raw?: string | readonly string[] | Record<string, string | { kind?: string; id?: string; idHint?: string }>,
  options?: { catalogCategoryPaths?: string | readonly string[] }
): Map<string, BlogSlugInventoryEntry>
export function blogOwns(input: string, options?: BlogRoutingOptions): boolean
