export const PRODUCT_DETAIL_FIXED_PATH: '/product-detail'
export const LEGACY_ACTION_PARAM: 'legacyAction'
export const PRODUCT_DETAIL_MAX_SLUGS: number
export const PRODUCT_DETAIL_VALID_ID_ARG_PATTERN: string
export const PRODUCT_DETAIL_LEGACY_ARG_PATTERNS: readonly string[]
export const PRODUCT_DETAIL_LEGACY_QUERY_PATTERN: string

export interface ProductDetailRoutingOptions {
  productDetailEnabled?: boolean
  productDetailSlugPaths?: string | readonly string[] | Record<string, string>
  slugMap?: Map<string, string>
  catalogCategoryPaths?: string | readonly string[]
}

export function isValidProductId(value: unknown): value is string
export function isValidProductSlugPath(path: unknown): path is string
export function parseProductDetailQuery(input: string): { path: string; rawQuery: string; params: URLSearchParams }
export function isLegacyProductDetailQuery(rawQuery: string): boolean
export function extractRawProductId(input: string): string
export function isLegacyProductDetailRequest(input: string): boolean
export function parseProductDetailSlugInventory(
  raw?: string | readonly string[] | Record<string, string>,
  options?: { catalogCategoryPaths?: string | readonly string[] }
): Map<string, string>
export function productDetailOwns(input: string, options?: ProductDetailRoutingOptions): boolean
export function buildLegacyProductActionPath(id: string, action: string, basePath?: '' | '/mx'): string
