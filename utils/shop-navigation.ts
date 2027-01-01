import { isBlogDetailPath, isBlogListPath, isLegacyBlogRequest } from '~/config/blog-routing.mjs'
import { catalogOwns, type CatalogRoutingOptions } from '~/config/catalog-routing.mjs'
import { isLegacyProductDetailRequest, PRODUCT_DETAIL_FIXED_PATH } from '~/config/product-detail-routing.mjs'
import { normalizeLogicalPath } from '~/utils/site'
import { resolveSitePath } from '~/composables/useSitePath'
import { SITE_DEFINITIONS } from '~/config/sites'
import type { SiteCode } from '~/types'
import type { NavTreeNode, ShopRouteTarget, ArticleCategory } from '~/types/shop'

export function slugifyCategoryLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[\s/]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function buildCategorySlugPath(crumbsArr: readonly NavTreeNode[]): string {
  const slugs = crumbsArr
    .map((node) => (node.langCode ? slugifyCategoryLabel(node.langCode) : ''))
    .filter(Boolean)
  return `/${slugs.join('/')}`
}

export function collectCategoryIds(node: NavTreeNode): Array<string | number> {
  const ids: Array<string | number> = [node.id]
  for (const child of node.children ?? []) {
    ids.push(...collectCategoryIds(child))
  }
  return ids
}

/**
 * 将逻辑路径转换为站点路由路径：
 * - MX 独立域名（siteCode='mx' 且 basePath=''）时补齐物理路由前缀 '/mx'
 * - MX 子路径入口（basePath='/mx'）时由 resolveSitePath 补齐 '/mx'
 * - Main 站点 basePath=''，原样返回 '/' 或 '/...'
 */
export function toShopPath(logicalPath: string, basePath: string, siteCode?: SiteCode): string {
  const prefix = basePath || (siteCode === 'mx' ? SITE_DEFINITIONS.mx.routePrefix : '')
  return resolveSitePath(prefix as '' | '/mx', logicalPath)
}

export function buildCategoryTarget(
  node: NavTreeNode,
  basePath: string,
  ancestors: readonly NavTreeNode[] = [],
  siteCode?: SiteCode
): ShopRouteTarget {
  if (node.langCode) {
    const chain = [...ancestors, node]
    return { path: toShopPath(buildCategorySlugPath(chain), basePath, siteCode) }
  }
  return {
    path: toShopPath('/product', basePath, siteCode),
    query: {
      id: collectCategoryIds(node).map(String).join(','),
      titleName: node.label,
    },
  }
}

export function buildAllCategoriesTarget(basePath: string, siteCode?: SiteCode): ShopRouteTarget {
  return {
    path: toShopPath('/product', basePath, siteCode),
    query: { pageFlag: 'allproduct' },
  }
}

/**
 * B1.5 Footer 文章分类目标（旧站规则）：
 * - langCode 非空 → /blog/<slug>
 * - langCode 为空且 id === 3 → /blog/hospital-projects-register
 * - 其他分类 → /blog?id=<id>&imgSrc=<pic>
 * 博客页面尚未迁移：所有目标必须走 Deferred，绝不 internal。
 */
export function buildNewsCategoryTarget(item: ArticleCategory, basePath: string, siteCode?: SiteCode): ShopRouteTarget {
  const physicalBlog = (logical: string, query?: Record<string, string>): ShopRouteTarget => ({
    path: toShopPath(logical, basePath, siteCode),
    ...(query ? { query } : {}),
  })
  if (item.langCode) {
    const slug = slugifyCategoryLabel(item.langCode)
    return physicalBlog(`/blog/${slug}`)
  }
  if (String(item.id) === '3') {
    return physicalBlog('/blog/hospital-projects-register')
  }
  return physicalBlog('/blog', { id: String(item.id), imgSrc: item.pic ?? '' })
}

export function buildSearchTarget(
  keyword: string,
  basePath: string,
  siteCode?: SiteCode
): ShopRouteTarget | null {
  const trimmed = keyword.trim()
  if (!trimmed) return null
  return {
    path: toShopPath('/product', basePath, siteCode),
    query: { pageFlag: 'search', searchVal: trimmed },
  }
}

/**
 * 已迁移业务路由注册表（逻辑路径）：
 * 仅包含当前 Nuxt 实际已注册并迁移的商城页面。
 * B1.1：首页 / 与 /index；
 * B1.2：7 个纯文本政策页（保留 pntellectual 原始拼写）；
 * B1.3：/certifications 与 /level-rules；
 * 其余静态页与业务页随 B1.4 及后续批次验收后逐批追加，绝不提前放行。
 */
export const MIGRATED_SHOP_LOGICAL_PATHS: readonly string[] = Object.freeze([
  '/',
  '/index',
  '/privacy-policy',
  '/terms-and-conditions',
  '/shipping-policy',
  '/return-and-refund-policy',
  '/transaction-rules',
  '/pntellectual-property-policy',
  '/logistics-terms',
  '/certifications',
  '/level-rules',
  '/about-medwish',
  '/contact-us',
])

export function isMigratedShopLogicalPath(logicalPath: string): boolean {
  const normalized = normalizeLogicalPath(logicalPath)
  return MIGRATED_SHOP_LOGICAL_PATHS.some((item) => normalizeLogicalPath(item) === normalized)
}

export function createMigratedRouteMatcher(
  basePath: string,
  siteCode?: SiteCode,
  catalog: CatalogRoutingOptions = {},
  productDetailEnabled = false,
  blogEnabled = false
) {
  const isMx = siteCode === 'mx' || basePath === '/mx'
  return (fullPath: string): boolean => {
    const rawPath = fullPath.split(/[?#]/)[0] || '/'
    let logical = rawPath
    if (isMx) {
      if (rawPath === '/mx' || rawPath.startsWith('/mx/')) {
        logical = rawPath.slice(3) || '/'
      } else if (rawPath === '/' && basePath === '') {
        // MX 独立域名站点根入口
        logical = '/'
      } else {
        // 子路径入口下出现未带 /mx 前缀的路径，或独立域名下未带 /mx 前缀的非根路径，视为非法跨站路径
        return false
      }
    }
    const logicalWithSuffix = logical + fullPath.slice(rawPath.length)
    if (
      productDetailEnabled === true
      && logical === PRODUCT_DETAIL_FIXED_PATH
      && !isLegacyProductDetailRequest(logicalWithSuffix)
    ) {
      return true
    }
    if (
      blogEnabled === true
      && (isBlogListPath(logical) || isBlogDetailPath(logical))
      && !isLegacyBlogRequest(logicalWithSuffix)
    ) {
      return true
    }
    return isMigratedShopLogicalPath(logical) || catalogOwns(logicalWithSuffix, catalog)
  }
}
