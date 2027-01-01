import { computed } from 'vue'
import { useHead, useRoute, useRuntimeConfig, useSeoMeta, useState } from '#app'
import type { BlogPageSeo } from '~/types/blog'
import type { CatalogPageSeo } from '~/types/catalog'
import type { ProductDetailPageSeo } from '~/types/product-detail'
import { isBlogDetailPath, isBlogListPath } from '~/config/blog-routing.mjs'
import { catalogOwns } from '~/config/catalog-routing.mjs'
import { PRODUCT_DETAIL_FIXED_PATH } from '~/config/product-detail-routing.mjs'
import type { RouteMeta } from 'vue-router'
import { SITE_DEFINITIONS } from '~/config/sites'
import { isPrivatePath, resolvePageSeoTitle, resolveSiteLogicalPath } from '~/utils/site'
import type { SiteCode } from '~/types'
import { useSite } from '~/composables/useSite'

/**
 * 普通页面全局唯一 SEO 派生入口（仅在 app.vue 调用一次）
 *
 * 注意：
 * 1. Nuxt NuxtRoot 在错误状态（404/500）下直接渲染 error.vue、跳过 app.vue，因此错误页 SEO 由 error.vue 独立处理。
 * 2. 静态 SEO 配置不复制进 RequestSiteContext / SiteConfig，统一按 requestContext.siteCode 从 SITE_DEFINITIONS[siteCode].seo 读取。
 * 3. resolvedTitle 预先计算最终完整标题（首页固定完整标题不套模板；内页追加站点品牌后缀），
 *    同时赋给 <title>、og:title、twitter:title，确保三处逐字一致，并通过 titleTemplate: false 关闭 Unhead 二次加工。
 * 4. Canonical 与 og:url 仅取 requestContext.canonicalUrl（由可信 siteOrigin 计算）；
 *    未知 Host、staging 环境或全站级 noindex 页面一律不输出 Canonical 与 og:url。
 */
export const useSiteSeo = () => {
  const route = useRoute()
  const pageMeta = computed(() => route.meta as RouteMeta)
  const config = useRuntimeConfig()
  const { site, requestContext } = useSite()

  const currentSiteCode = computed<SiteCode>(() =>
    requestContext.value?.siteCode ?? (site.value.siteCode === 'mx' ? 'mx' : 'main')
  )
  const currentDefinition = computed(() => SITE_DEFINITIONS[currentSiteCode.value])
  const siteSeo = computed(() => currentDefinition.value.seo)
  const environment = computed(() => String(config.public.siteEnv || 'prod'))

  const logicalPath = computed(() => {
    const ctx = requestContext.value
    if (ctx) return ctx.logicalPath
    return resolveSiteLogicalPath(route.path, currentSiteCode.value)
  })

  const catalogState = useState<CatalogPageSeo | null>('catalog-page-seo', () => null)
  const catalogSeo = computed(() => {
    const logical = route.path.startsWith('/mx/') ? route.path.slice(3) : route.path
    if (config.public.catalogEnabled !== true || config.public.hybridHandoffEnabled !== true || !catalogOwns(logical + route.fullPath.slice(route.path.length), { catalogEnabled: true, catalogCategoryPaths: config.public.catalogCategoryPaths })) return null
    return catalogState.value?.scope === currentSiteCode.value + ':' + route.fullPath.split('#', 1)[0] ? catalogState.value : null
  })
  const productDetailState = useState<ProductDetailPageSeo | null>('product-detail-page-seo', () => null)
  const productDetailSeo = computed(() => {
    const logical = route.path.startsWith('/mx/') ? route.path.slice(3) : route.path
    if (config.public.productDetailEnabled !== true || config.public.hybridHandoffEnabled !== true) return null
    if (logical !== PRODUCT_DETAIL_FIXED_PATH && pageMeta.value.productSlugRoute !== true) return null
    return productDetailState.value?.scope === currentSiteCode.value + ':' + route.fullPath.split('#', 1)[0]
      ? productDetailState.value
      : null
  })
  const blogState = useState<BlogPageSeo | null>('blog-page-seo', () => null)
  const blogSeo = computed(() => {
    const logical = route.path.startsWith('/mx/') ? route.path.slice(3) : route.path
    if (config.public.blogEnabled !== true || config.public.hybridHandoffEnabled !== true) return null
    if (!isBlogListPath(logical) && !isBlogDetailPath(logical) && pageMeta.value.blogSlugRoute !== true) return null
    return blogState.value?.scope === currentSiteCode.value + ':' + route.fullPath.split('#', 1)[0]
      ? blogState.value
      : null
  })
  const activeDynamicSeo = computed(() => blogSeo.value ?? productDetailSeo.value ?? catalogSeo.value)
  const canonical = computed(() => {
    const value = requestContext.value?.canonicalUrl
    return value && activeDynamicSeo.value ? value.split('?')[0] + activeDynamicSeo.value.search : value
  })

  const resolvedTitle = computed(() => {
    return resolvePageSeoTitle({
      siteCode: currentSiteCode.value,
      logicalPath: logicalPath.value,
      rawTitle: activeDynamicSeo.value?.title || pageMeta.value.seo?.title
    })
  })

  const resolvedDescription = computed(() =>
    activeDynamicSeo.value?.description || pageMeta.value.seo?.description?.trim() || siteSeo.value.defaultDescription
  )

  const globalRobots = computed(() => requestContext.value?.robotsDirective)
  const pageNoindex = computed(() => activeDynamicSeo.value?.noindex === true || pageMeta.value.seo?.noindex === true || isPrivatePath(logicalPath.value))
  const resolvedRobots = computed(() => globalRobots.value || (pageNoindex.value ? 'noindex, nofollow' : undefined))
  const resolvedOgImage = computed(() => blogSeo.value?.ogImage || productDetailSeo.value?.ogImage || pageMeta.value.seo?.ogImage || undefined)
  const resolvedOgType = computed(() => blogSeo.value?.ogType || pageMeta.value.seo?.ogType || 'website')

  const canOutputCanonical = computed(() => {
    const ctx = requestContext.value
    if (!ctx) return false
    return Boolean(
      ctx.isPageRequest
      && ctx.isTrustedHost
      && !ctx.isStagingHost
      && environment.value !== 'staging'
      && !resolvedRobots.value
    )
  })

  useHead({
    // 恒等模板函数：关闭任何品牌后缀拼接，最终标题完全由 resolvedTitle 决定
    titleTemplate: (title) => title ?? '',
    htmlAttrs: {
      lang: computed(() => siteSeo.value.htmlLang)
    },
    link: computed(() => canOutputCanonical.value && canonical.value
      ? [{ key: 'canonical', rel: 'canonical', href: canonical.value }]
      : []),
    meta: computed(() => {
      const keywords = activeDynamicSeo.value?.keywords || pageMeta.value.seo?.keywords?.trim()
      return keywords ? [{ key: 'keywords', name: 'keywords', content: keywords }] : []
    })
  })

  useSeoMeta({
    title: resolvedTitle,
    description: resolvedDescription,
    robots: resolvedRobots,
    ogTitle: resolvedTitle,
    ogDescription: resolvedDescription,
    ogUrl: computed(() => canOutputCanonical.value ? canonical.value : undefined),
    ogType: resolvedOgType,
    ogSiteName: computed(() => siteSeo.value.ogSiteName),
    ogLocale: computed(() => siteSeo.value.ogLocale),
    ogImage: resolvedOgImage,
    twitterCard: computed(() => resolvedOgImage.value ? 'summary_large_image' : 'summary'),
    twitterTitle: resolvedTitle,
    twitterDescription: resolvedDescription
  })
}
