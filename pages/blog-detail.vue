<script setup lang="ts">
import { setHeader, setResponseStatus } from 'h3'
import { computed, onBeforeUnmount, watchEffect } from 'vue'
import { DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import { extractRawBlogId, isLegacyBlogRequest } from '~/config/blog-routing.mjs'
import {
  BLOG_SSR_TIMEOUT_MS,
  fetchBlogCategoryTree,
  fetchBlogDetail,
  findBlogCategoryById
} from '~/api/shop/blog'
import { useBlogJsonLd, type BlogBreadcrumbNode } from '~/composables/useBlogJsonLd'
import type { BlogCategoryNode, BlogDetailResult, BlogPageSeo } from '~/types/blog'
import type { ShopRouteTarget } from '~/types/shop'
import type { SiteCode } from '~/types'
import BlogDetailView from '~/components/blog/BlogDetailView.vue'

definePageMeta({
  middleware: (to) => {
    const logicalFull = to.fullPath.startsWith('/mx/') ? to.fullPath.slice(3) : to.fullPath
    const rawRequestUrl = import.meta.server
      ? (useRequestEvent()?.node?.req?.url || to.fullPath)
      : (typeof window !== 'undefined' && window.location.pathname === to.path
          ? `${window.location.pathname}${window.location.search}`
          : to.fullPath)
    const rawLogicalFull = rawRequestUrl.startsWith('/mx/') ? rawRequestUrl.slice(3) : rawRequestUrl

    if (isLegacyBlogRequest(rawLogicalFull) || isLegacyBlogRequest(logicalFull)) {
      return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
    }
  },
  seo: { title: 'Article Details', ogType: 'article' },
  shopLayout: {
    headWrap: true,
    headWrapObj: { headWrapPerch: true, backBtnShow: true, navStairShow: true }
  }
})

const route = useRoute()
const config = useRuntimeConfig()
const api = useNuxtApp().$api
const { requestContext } = useSite()
const { isPc } = useDevice()
const navigation = useShopNavigation()

const event = import.meta.server ? useRequestEvent() : undefined
const budget = import.meta.server ? BLOG_SSR_TIMEOUT_MS : DEFAULT_API_TIMEOUT_MS

const mx = computed(() => route.path.startsWith('/mx/') || requestContext.value?.matchedBy === 'mx-host')
const siteCode = computed<SiteCode>(() => (mx.value ? 'mx' : 'main'))
const siteId = computed<0 | 1>(() => (mx.value ? 1 : 0))
const rawBlogId = computed(() => extractRawBlogId(route.fullPath))
const scope = computed(() => `${siteCode.value}:detail:${rawBlogId.value}`)
const dataKey = computed(() => `blog-detail:${scope.value}`)

let activeController: AbortController | undefined

const request = useAsyncData<{
  key: string
  result: BlogDetailResult
  categories: BlogCategoryNode[]
}>(
  dataKey,
  async () => {
    activeController?.abort()
    const controller = new AbortController()
    activeController = controller
    const key = scope.value
    const [result, catRes] = await Promise.all([
      fetchBlogDetail(api, {
        id: rawBlogId.value,
        siteId: siteId.value,
        signal: controller.signal,
        timeout: budget
      }),
      fetchBlogCategoryTree(api, {
        signal: controller.signal,
        timeout: budget
      })
    ])
    return { key, result, categories: catRes.categories }
  },
  {
    getCachedData: (key, app) => (app.isHydrating ? app.payload.data[key] : undefined)
  }
)

await request

const detailResult = computed<BlogDetailResult>(() =>
  request.data.value?.key === scope.value
    ? request.data.value.result
    : { status: 'error', article: null }
)
const article = computed(() => detailResult.value.article)
const category = computed<BlogCategoryNode | null>(() => {
  const typeId = article.value?.articleType
  if (!typeId || request.data.value?.key !== scope.value) return null
  return findBlogCategoryById(request.data.value.categories, typeId)
})
const pending = computed(() => request.pending.value && request.data.value?.key !== scope.value)

if (event) {
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (detailResult.value.status === 'missing') {
    setResponseStatus(event, 404)
  } else if (detailResult.value.status !== 'ok') {
    setResponseStatus(event, 503)
    setHeader(event, 'Retry-After', 30)
  }
}

const canonicalSearch = computed(() => (rawBlogId.value ? `?id=${encodeURIComponent(rawBlogId.value)}` : ''))

// SEO state consumed exclusively by app-level useSiteSeo().
const seoState = useState<BlogPageSeo | null>('blog-page-seo', () => null)
const seoScope = computed(() => `${siteCode.value}:${route.fullPath.split('#', 1)[0]}`)

watchEffect(() => {
  const item = detailResult.value.status === 'ok' ? detailResult.value.article : null
  seoState.value = {
    scope: seoScope.value,
    title: item?.pageTitle || item?.title || 'Article Details',
    description: item?.metaDescription || item?.excerpt || '',
    keywords: item?.metaKeywords || '',
    ogImage: item?.mainImage || '',
    ogType: 'article',
    noindex: !item,
    search: canonicalSearch.value
  }
})

const canonicalForJsonLd = computed<string | null>(() => {
  const ctx = requestContext.value
  if (!ctx || !ctx.isTrustedHost || ctx.isStagingHost || ctx.robotsDirective) return null
  if (String(config.public.siteEnv || 'prod') === 'staging') return null
  const base = ctx.canonicalUrl.split('?')[0]
  return `${base}${canonicalSearch.value}`
})

const jsonLdBreadcrumbs = computed<BlogBreadcrumbNode[]>(() => {
  const list: BlogBreadcrumbNode[] = [
    { name: 'Home', path: '/' },
    { name: 'Blog', path: '/blog' }
  ]
  if (category.value) {
    const catPath = category.value.langCode
      ? `/blog/${category.value.langCode}`
      : `/blog?id=${encodeURIComponent(category.value.id)}`
    list.push({ name: category.value.label, path: catPath })
  }
  if (article.value) list.push({ name: article.value.title, path: '' })
  return list
})

useBlogJsonLd(() => {
  if (detailResult.value.status !== 'ok' || !article.value || !canonicalForJsonLd.value) {
    return { enabled: false }
  }
  return {
    enabled: true,
    mode: 'detail',
    article: article.value,
    canonicalUrl: canonicalForJsonLd.value,
    siteCode: siteCode.value,
    breadcrumbs: jsonLdBreadcrumbs.value
  }
})

function logicalTargetString(target: ShopRouteTarget): string {
  const path = target.path.startsWith('/mx/') ? target.path.slice(3) : target.path
  const suffix = target.rawSuffix ?? (target.query ? `?${new URLSearchParams(target.query).toString()}` : '')
  return path + suffix
}

function hrefFor(target: ShopRouteTarget): string | undefined {
  const logical = logicalTargetString(target)
  const isMigrated = navigation.isMigratedPath((mx.value ? '/mx' : '') + logical)
  if (requestContext.value?.matchedBy === 'mx-host' && !isMigrated) return undefined
  return (requestContext.value?.requestBasePath === '/mx' ? '/mx' : '') + logical
}

function onNavigate(ev: MouseEvent, target: ShopRouteTarget, allowDynamic = false) {
  if (hrefFor(target) && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button !== 0)) return
  ev.preventDefault()
  void navigation.navigateOrDefer(target, 'article', allowDynamic)
}

onBeforeUnmount(() => {
  activeController?.abort()
})
</script>

<template>
  <BlogDetailView
    :site-code="siteCode"
    :is-pc="isPc"
    :status="detailResult.status"
    :pending="pending"
    :article="article"
    :category="category"
    :href-for="hrefFor"
    @navigate="onNavigate"
    @retry="request.refresh()"
  />
</template>
