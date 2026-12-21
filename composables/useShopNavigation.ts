import { navigateTo } from '#app'
import { useRoute, useRouter } from 'vue-router'
import { useSite } from '~/composables/useSite'
import { useSitePath } from '~/composables/useSitePath'
import { useShopDeferred } from '~/composables/useShopDeferred'
import { normalizeLogicalPath, stripBasePath } from '~/utils/site'
import {
  buildAllCategoriesTarget,
  buildCategoryTarget,
  buildSearchTarget,
  createMigratedRouteMatcher,
  toShopPath,
} from '~/utils/shop-navigation'
import type { SiteCode } from '~/types'
import type { ArticleCategory, DeferredFeatureKey, NavTreeNode, ShopRouteTarget } from '~/types/shop'

export function useShopNavigation() {
  const { site, requestContext } = useSite()
  const { sitePath } = useSitePath()
  const { notifyDeferred } = useShopDeferred()
  const router = useRouter()
  const route = useRoute()

  const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
  const currentBasePath = computed(
    () => (requestContext.value?.requestBasePath ?? site.value.basePath ?? '') as '' | '/mx'
  )

  const isMigratedPath = (path: string): boolean =>
    createMigratedRouteMatcher(currentBasePath.value, currentSiteCode.value)(path)

  /**
   * 统一将目标转换为当前站点物理路径（供 navigateTo 使用），并推导逻辑路径（供 Hook payload 使用）。
   */
  function resolveSiteTarget(target: ShopRouteTarget): {
    fullTarget: ShopRouteTarget
    logicalTarget: ShopRouteTarget
    migrated: boolean
  } {
    const base = currentBasePath.value
    const code = currentSiteCode.value
    const physicalPath = toShopPath(target.path, base, code)
    const logicalPath = normalizeLogicalPath(stripBasePath(physicalPath, '/mx'))
    const query = target.query ? { ...target.query } : undefined
    return {
      fullTarget: { path: sitePath(physicalPath), ...(query ? { query } : {}) },
      logicalTarget: { path: logicalPath, ...(query ? { query } : {}) },
      migrated: isMigratedPath(physicalPath),
    }
  }

  /**
   * 统一跳转守卫：仅放行当前已迁移并注册的路由，其余一律走 shop:deferred，杜绝 404。
   */
  async function navigateOrDefer(
    target: ShopRouteTarget,
    feature: DeferredFeatureKey
  ): Promise<boolean> {
    const resolved = resolveSiteTarget(target)
    if (resolved.migrated) {
      await navigateTo(resolved.fullTarget)
      return true
    }
    await notifyDeferred(feature, resolved.logicalTarget)
    return false
  }

  async function goHome(): Promise<void> {
    await navigateOrDefer({ path: '/index' }, 'account')
  }

  async function goCategory(
    node: NavTreeNode,
    ancestors: readonly NavTreeNode[] = []
  ): Promise<boolean> {
    const target = buildCategoryTarget(node, currentBasePath.value, ancestors, currentSiteCode.value)
    return navigateOrDefer(target, 'category')
  }

  async function goAllCategories(): Promise<boolean> {
    return navigateOrDefer(buildAllCategoriesTarget(currentBasePath.value, currentSiteCode.value), 'category')
  }

  async function goSearch(keyword: string): Promise<boolean> {
    const target = buildSearchTarget(keyword, currentBasePath.value, currentSiteCode.value)
    if (!target) return false
    return navigateOrDefer(target, 'search')
  }

  async function goNewsCategory(item: ArticleCategory): Promise<boolean> {
    if (item.langCode) {
      const slug = item.langCode
        .trim()
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[\s/]+/g, '-')
      return navigateOrDefer({ path: `/blog/${slug}` }, 'article')
    }
    if (String(item.id) === '3') {
      return navigateOrDefer({ path: '/blog/hospital-projects-register' }, 'article')
    }
    return navigateOrDefer(
      {
        path: '/blog',
        query: { id: String(item.id), imgSrc: item.pic ?? '' },
      },
      'article'
    )
  }

  function goBack(fallbackPath = '/index'): void {
    if (import.meta.server) return
    if (window.history.length > 1) {
      router.go(-1)
    } else {
      void navigateOrDefer({ path: fallbackPath }, 'account')
    }
  }

  function openExternal(url: string): void {
    if (!url || import.meta.server) return
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return {
    site,
    siteCode: currentSiteCode,
    route,
    isMigratedPath,
    resolveSiteTarget,
    navigateOrDefer,
    goHome,
    goCategory,
    goAllCategories,
    goSearch,
    goNewsCategory,
    goBack,
    openExternal,
  }
}
