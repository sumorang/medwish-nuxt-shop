export interface CatalogRoutingOptions { catalogEnabled?: boolean, catalogCategoryPaths?: unknown }
export const CATALOG_LIST_PATHS: readonly string[]
export const IMAGE_SEARCH_QUERY_PATTERN: string
export function parseCatalogCategoryPaths(raw?: unknown): string[]
export function catalogPaths(options?: CatalogRoutingOptions): string[]
export function isLegacyImageSearch(input: string): boolean
export function catalogOwns(input: string, options?: CatalogRoutingOptions): boolean
