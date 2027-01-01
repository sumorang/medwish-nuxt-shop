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
  slugifyCategoryLabel,
  toShopPath,
} from '~/utils/shop-navigation'
import type { SiteCode } from '~/types'
import type { ArticleCategory, DeferredFeatureKey, NavTreeNode, ShopRouteTarget } from '~/types/shop'
import { splitLogical } from '~/config/hybrid-handoff.mjs'
import { isLegacyBlogRequest, isValidBlogSlugPath } from '~/config/blog-routing.mjs'
import { isLegacyProductDetailRequest, isValidProductSlugPath } from '~/config/product-detail-routing.mjs'

export function useShopNavigation() {
  const { site, requestContext } = useSite()
  const { sitePath } = useSitePath()
  const { notifyDeferred } = useShopDeferred()
  const router = useRouter()
  const config = useRuntimeConfig()
  const route = useRoute()

  const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
  const currentBasePath = computed(
    () => (requestContext.value?.requestBasePath ?? site.value.basePath ?? '') as '' | '/mx'
  )

  const catalogRouting = computed(() => ({ catalogEnabled: config.public.catalogEnabled === true && config.public.hybridHandoffEnabled === true, catalogCategoryPaths: config.public.catalogCategoryPaths }))
  const productDetailEnabled = computed(() => config.public.productDetailEnabled === true && config.public.hybridHandoffEnabled === true)
  const blogEnabled = computed(() => config.public.blogEnabled === true && config.public.hybridHandoffEnabled === true)
  const isMigratedPath = (path: string): boolean =>
    createMigratedRouteMatcher(currentBasePath.value, currentSiteCode.value, catalogRouting.value, productDetailEnabled.value, blogEnabled.value)(path)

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
      logicalTarget: { path: logicalPath, ...(query ? { query } : {}), ...(target.rawSuffix ? { rawSuffix: target.rawSuffix } : {}) },
      migrated: isMigratedPath(physicalPath + (target.rawSuffix ?? (query ? '?' + new URLSearchParams(query).toString() : ''))),
    }
  }

  /**
   * 统一跳转守卫：仅放行当前已迁移并注册的路由，其余一律走 shop:deferred，杜绝 404。
   */
  async function navigateOrDefer(
    target: ShopRouteTarget,
    feature: DeferredFeatureKey,
    allowDynamic = false
  ): Promise<boolean> {
    const resolved = resolveSiteTarget(target)
    if (resolved.migrated) {
      await navigateTo(target.rawSuffix ? resolved.fullTarget.path + target.rawSuffix : resolved.fullTarget)
      return true
    }
    // Never normalize an unsafe backend URL into an allowed legacy document.
    if (!splitLogical(target.path)) {
      await notifyDeferred(feature, { path: target.path })
      return false
    }
    // HYBRID-05: when blog SSR is enabled, verify /blog/<slug> via the lightweight
    // O(1) server endpoint before falling back to legacy CSR.
    if (
      import.meta.client
      && allowDynamic
      && blogEnabled.value
      && isValidBlogSlugPath(resolved.logicalTarget.path)
    ) {
      const suffix = target.rawSuffix ?? (resolved.logicalTarget.query ? `?${new URLSearchParams(resolved.logicalTarget.query).toString()}` : '')
      const candidate = resolved.logicalTarget.path + suffix
      if (!isLegacyBlogRequest(candidate)) {
        try {
          const check = await $fetch<{ approved?: boolean; kind?: 'category' | 'article' | 'auto'; idHint?: string }>('/__hybrid/blog-slug', {
            query: { path: candidate }
          })
          if (check?.approved) {
            const hintState = useState<Record<string, { kind: 'category' | 'article' | 'auto'; idHint: string }>>('blog-slug-hints', () => ({}))
            hintState.value[resolved.logicalTarget.path] = {
              kind: check.kind ?? 'auto',
              idHint: check.idHint ?? ''
            }
            await navigateTo(target.rawSuffix ? resolved.fullTarget.path + target.rawSuffix : resolved.fullTarget)
            return true
          }
        } catch {
          // Fall through to legacy handoff / deferred toast on check failure.
        }
      }
    }
    // HYBRID-04B: when product detail SSR is enabled, verify multi-segment
    // product slugs via the lightweight O(1) server endpoint before falling back.
    if (
      import.meta.client
      && allowDynamic
      && productDetailEnabled.value
      && isValidProductSlugPath(resolved.logicalTarget.path)
    ) {
      const suffix = target.rawSuffix ?? (resolved.logicalTarget.query ? `?${new URLSearchParams(resolved.logicalTarget.query).toString()}` : '')
      const candidate = resolved.logicalTarget.path + suffix
      if (!isLegacyProductDetailRequest(candidate)) {
        try {
          const check = await $fetch<{ approved?: boolean; idHint?: string }>('/__hybrid/product-slug', {
            query: { path: candidate }
          })
          if (check?.approved) {
            if (check.idHint) {
              const hintState = useState<Record<string, string>>('product-detail-slug-hints', () => ({}))
              hintState.value[resolved.logicalTarget.path] = check.idHint
            }
            await navigateTo(target.rawSuffix ? resolved.fullTarget.path + target.rawSuffix : resolved.fullTarget)
            return true
          }
        } catch {
          // Fall through to legacy handoff / deferred toast on check failure.
        }
      }
    }
    await notifyDeferred(feature, resolved.logicalTarget, allowDynamic)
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
    return navigateOrDefer(target, 'category', true)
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
      const slug = slugifyCategoryLabel(item.langCode)
      return navigateOrDefer({ path: `/blog/${slug}` }, 'article', true)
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

  /**
   * 统一处理“已迁移新窗口打开 / 未迁移轻提示”的站内入口（如 Contact Us）：
   * - 未迁移：只派发一次 shop:deferred，不调用 window.open，不改变当前路由。
   * - 已迁移：按 options.newWindow 决定 SPA 导航或新窗口打开站点路径。
   */
  async function openSiteEntry(
    target: ShopRouteTarget,
    feature: DeferredFeatureKey,
    options: { newWindow?: boolean } = {}
  ): Promise<boolean> {
    const resolved = resolveSiteTarget(target)
    if (!resolved.migrated) {
      await notifyDeferred(feature, resolved.logicalTarget)
      return false
    }
    if (options.newWindow) {
      openExternal(resolved.fullTarget.path)
    } else {
      await navigateTo(resolved.fullTarget)
    }
    return true
  }

  return {
    site,
    siteCode: currentSiteCode,
    route,
    isMigratedPath,
    catalogRouting,
    resolveSiteTarget,
    navigateOrDefer,
    openSiteEntry,
    goHome,
    goCategory,
    goAllCategories,
    goSearch,
    goNewsCategory,
    goBack,
    openExternal,
  }
}
