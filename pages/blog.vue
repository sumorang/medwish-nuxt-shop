<script setup lang="ts">
import { setHeader, setResponseStatus } from 'h3'
import { computed, onBeforeUnmount, watchEffect } from 'vue'
import { DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import {
  extractRawBlogId,
  isBlogListPath,
  isLegacyBlogRequest,
  isValidBlogSlugPath
} from '~/config/blog-routing.mjs'
import {
  BLOG_PAGE_SIZE,
  BLOG_SSR_TIMEOUT_MS,
  fetchBlogCategoryTree,
  fetchBlogDetail,
  fetchBlogList,
  findBlogCategoryById,
  findBlogCategoryBySlug
} from '~/api/shop/blog'
import { sanitizeRichUrl } from '~/utils/html-sanitize'
import { useBlogJsonLd, type BlogBreadcrumbNode } from '~/composables/useBlogJsonLd'
import type {
  BlogCategoryNode,
  BlogDetailData,
  BlogListItem,
  BlogPageSeo,
  BlogSlugKind
} from '~/types/blog'
import type { ShopRouteTarget } from '~/types/shop'
import type { SiteCode } from '~/types'
import BlogListView from '~/components/blog/BlogListView.vue'
import BlogDetailView from '~/components/blog/BlogDetailView.vue'

interface BlogSlugHintEntry {
  kind: BlogSlugKind
  idHint: string
}

interface BlogPagePayload {
  mode: 'list' | 'detail'
  status: 'ok' | 'missing' | 'error'
  categories: BlogCategoryNode[]
  activeCategory: BlogCategoryNode | null
  items: BlogListItem[]
  total: number
  page: number
  pageSize: number
  searchTitle: string
  article: BlogDetailData | null
}

definePageMeta({
  middleware: async (to) => {
    const logicalFull = to.fullPath.startsWith('/mx/') ? to.fullPath.slice(3) : to.fullPath
    const logicalPath = to.path.startsWith('/mx/') ? to.path.slice(3) : to.path
    const rawRequestUrl = import.meta.server
      ? (useRequestEvent()?.node?.req?.url || to.fullPath)
      : (typeof window !== 'undefined' && window.location.pathname === to.path
          ? `${window.location.pathname}${window.location.search}`
          : to.fullPath)
    const rawLogicalFull = rawRequestUrl.startsWith('/mx/') ? rawRequestUrl.slice(3) : rawRequestUrl

    if (isLegacyBlogRequest(rawLogicalFull) || isLegacyBlogRequest(logicalFull)) {
      return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
    }

    if (to.meta.blogSlugRoute === true) {
      if (!isValidBlogSlugPath(logicalPath)) {
        return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
      }
      if (import.meta.server) {
        const event = useRequestEvent()
        const match = event?.context?.blogSlug
        if (!match?.approved || match.slugPath !== logicalPath) {
          return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
        }
        return
      }
      try {
        const check = await $fetch<{ approved?: boolean; kind?: BlogSlugKind; idHint?: string }>('/__hybrid/blog-slug', {
          query: { path: logicalFull }
        })
        if (!check?.approved) {
          return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
        }
        const hintState = useState<Record<string, BlogSlugHintEntry>>('blog-slug-hints', () => ({}))
        hintState.value[logicalPath] = {
          kind: check.kind ?? 'auto',
          idHint: check.idHint ?? ''
        }
      } catch {
        return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
      }
    }
  },
  seo: { title: 'News & Blog' },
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

const logicalPath = computed(() => (route.path.startsWith('/mx/') ? route.path.slice(3) : route.path))
const isSlugRoute = computed(() => route.meta.blogSlugRoute === true || !isBlogListPath(logicalPath.value))
const mx = computed(() => route.path.startsWith('/mx/') || requestContext.value?.matchedBy === 'mx-host')
const siteCode = computed<SiteCode>(() => (mx.value ? 'mx' : 'main'))
const siteId = computed<0 | 1>(() => (mx.value ? 1 : 0))

const rawQueryId = computed(() => (isSlugRoute.value ? '' : extractRawBlogId(route.fullPath)))
const searchTitle = computed(() => {
  const raw = Array.isArray(route.query.title) ? route.query.title[0] : route.query.title
  return typeof raw === 'string' ? raw.trim().slice(0, 120) : ''
})
const currentPage = computed(() => {
  const raw = Array.isArray(route.query.page) ? route.query.page[0] : route.query.page
  const parsed = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : 1
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 1000 ? parsed : 1
})
const queryBannerImg = computed(() => {
  const raw = Array.isArray(route.query.imgSrc) ? route.query.imgSrc[0] : route.query.imgSrc
  if (typeof raw !== 'string') return ''
  const safe = sanitizeRichUrl(raw, 'src')
  return /^https?:\/\//i.test(safe) ? safe : ''
})

const slugSegment = computed(() => {
  if (!isSlugRoute.value) return ''
  const parts = logicalPath.value.split('/').filter(Boolean)
  return parts[parts.length - 1] || ''
})

const slugHintMap = useState<Record<string, BlogSlugHintEntry>>('blog-slug-hints', () => ({}))
const slugHint = computed<BlogSlugHintEntry>(() => {
  if (!isSlugRoute.value) return { kind: 'auto', idHint: '' }
  if (import.meta.server) {
    const match = event?.context?.blogSlug
    if (match?.slugPath === logicalPath.value) {
      return { kind: match.kind, idHint: match.idHint }
    }
    return { kind: 'auto', idHint: '' }
  }
  return slugHintMap.value[logicalPath.value] ?? { kind: 'auto', idHint: '' }
})

const scope = computed(() =>
  isSlugRoute.value
    ? `${siteCode.value}:slug:${logicalPath.value}:p${currentPage.value}:q${searchTitle.value}`
    : `${siteCode.value}:list:${logicalPath.value}:id${rawQueryId.value}:p${currentPage.value}:q${searchTitle.value}`
)
const dataKey = computed(() => `blog-page:${scope.value}`)

let activeController: AbortController | undefined

const request = useAsyncData<{ key: string; payload: BlogPagePayload }>(
  dataKey,
  async () => {
    activeController?.abort()
    const controller = new AbortController()
    activeController = controller
    const key = scope.value
    const deadline = Date.now() + budget
    const remaining = () => Math.max(250, deadline - Date.now())

    if (!isSlugRoute.value) {
      const [catRes, listRes] = await Promise.all([
        fetchBlogCategoryTree(api, { signal: controller.signal, timeout: remaining() }),
        fetchBlogList(api, {
          categoryId: rawQueryId.value,
          title: searchTitle.value,
          page: currentPage.value,
          pageSize: BLOG_PAGE_SIZE,
          signal: controller.signal,
          timeout: remaining()
        })
      ])
      const activeCategory = rawQueryId.value
        ? findBlogCategoryById(catRes.categories, rawQueryId.value)
        : null
      return {
        key,
        payload: {
          mode: 'list',
          status: listRes.status,
          categories: catRes.categories,
          activeCategory,
          items: listRes.items,
          total: listRes.total,
          page: listRes.page,
          pageSize: listRes.pageSize,
          searchTitle: searchTitle.value,
          article: null
        }
      }
    }

    // Approved /blog/<slug>: resolve category or article (matching legacy pageBlogResolver.vue)
    const hint = slugHint.value
    if (hint.kind === 'article') {
      const [detailRes, catRes] = await Promise.all([
        fetchBlogDetail(api, {
          idHint: hint.idHint,
          langCode: slugSegment.value,
          siteId: siteId.value,
          signal: controller.signal,
          timeout: remaining()
        }),
        fetchBlogCategoryTree(api, { signal: controller.signal, timeout: remaining() })
      ])
      const activeCategory = detailRes.article?.articleType
        ? findBlogCategoryById(catRes.categories, detailRes.article.articleType)
        : null
      return {
        key,
        payload: {
          mode: 'detail',
          status: detailRes.status,
          categories: catRes.categories,
          activeCategory,
          items: [],
          total: 0,
          page: 1,
          pageSize: BLOG_PAGE_SIZE,
          searchTitle: '',
          article: detailRes.article
        }
      }
    }

    if (hint.kind === 'category' && hint.idHint) {
      const [catRes, listRes] = await Promise.all([
        fetchBlogCategoryTree(api, { signal: controller.signal, timeout: remaining() }),
        fetchBlogList(api, {
          categoryId: hint.idHint,
          title: searchTitle.value,
          page: currentPage.value,
          pageSize: BLOG_PAGE_SIZE,
          signal: controller.signal,
          timeout: remaining()
        })
      ])
      const activeCategory =
        findBlogCategoryById(catRes.categories, hint.idHint)
        ?? findBlogCategoryBySlug(catRes.categories, slugSegment.value)
      return {
        key,
        payload: {
          mode: 'list',
          status: listRes.status,
          categories: catRes.categories,
          activeCategory,
          items: listRes.items,
          total: listRes.total,
          page: listRes.page,
          pageSize: listRes.pageSize,
          searchTitle: searchTitle.value,
          article: null
        }
      }
    }

    // Auto (or category without idHint): inspect category tree first, then article detail
    const catRes = await fetchBlogCategoryTree(api, { signal: controller.signal, timeout: remaining() })
    const matchedCat = findBlogCategoryBySlug(catRes.categories, slugSegment.value)
    if (matchedCat) {
      const listRes = await fetchBlogList(api, {
        categoryId: matchedCat.id,
        title: searchTitle.value,
        page: currentPage.value,
        pageSize: BLOG_PAGE_SIZE,
        signal: controller.signal,
        timeout: remaining()
      })
      return {
        key,
        payload: {
          mode: 'list',
          status: listRes.status,
          categories: catRes.categories,
          activeCategory: matchedCat,
          items: listRes.items,
          total: listRes.total,
          page: listRes.page,
          pageSize: listRes.pageSize,
          searchTitle: searchTitle.value,
          article: null
        }
      }
    }

    if (hint.kind === 'category') {
      return {
        key,
        payload: {
          mode: 'list',
          status: catRes.status === 'error' ? 'error' : 'missing',
          categories: catRes.categories,
          activeCategory: null,
          items: [],
          total: 0,
          page: 1,
          pageSize: BLOG_PAGE_SIZE,
          searchTitle: searchTitle.value,
          article: null
        }
      }
    }

    const detailRes = await fetchBlogDetail(api, {
      idHint: hint.idHint,
      langCode: slugSegment.value,
      siteId: siteId.value,
      signal: controller.signal,
      timeout: remaining()
    })
    const activeCategory = detailRes.article?.articleType
      ? findBlogCategoryById(catRes.categories, detailRes.article.articleType)
      : null
    return {
      key,
      payload: {
        mode: 'detail',
        status: detailRes.status,
        categories: catRes.categories,
        activeCategory,
        items: [],
        total: 0,
        page: 1,
        pageSize: BLOG_PAGE_SIZE,
        searchTitle: '',
        article: detailRes.article
      }
    }
  },
  {
    getCachedData: (key, app) => (app.isHydrating ? app.payload.data[key] : undefined)
  }
)

await request

const payload = computed<BlogPagePayload>(() =>
  request.data.value?.key === scope.value
    ? request.data.value.payload
    : {
        mode: 'list',
        status: 'error',
        categories: [],
        activeCategory: null,
        items: [],
        total: 0,
        page: currentPage.value,
        pageSize: BLOG_PAGE_SIZE,
        searchTitle: searchTitle.value,
        article: null
      }
)

const pending = computed(() => request.pending.value && request.data.value?.key !== scope.value)

if (event) {
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (payload.value.status === 'missing') {
    setResponseStatus(event, 404)
  } else if (payload.value.status !== 'ok') {
    setResponseStatus(event, 503)
    setHeader(event, 'Retry-After', 30)
  }
}

const canonicalSearch = computed(() => {
  if (payload.value.mode === 'detail') return ''
  const params = new URLSearchParams()
  if (!isSlugRoute.value && rawQueryId.value) params.set('id', rawQueryId.value)
  if (currentPage.value > 1) params.set('page', String(currentPage.value))
  const str = params.toString()
  return str ? `?${str}` : ''
})

// SEO state consumed exclusively by app-level useSiteSeo().
const seoState = useState<BlogPageSeo | null>('blog-page-seo', () => null)
const seoScope = computed(() => `${siteCode.value}:${route.fullPath.split('#', 1)[0]}`)

watchEffect(() => {
  const data = payload.value
  if (data.mode === 'detail') {
    const item = data.status === 'ok' ? data.article : null
    seoState.value = {
      scope: seoScope.value,
      title: item?.pageTitle || item?.title || 'News & Blog',
      description: item?.metaDescription || item?.excerpt || '',
      keywords: item?.metaKeywords || '',
      ogImage: item?.mainImage || '',
      ogType: 'article',
      noindex: !item,
      search: ''
    }
    return
  }

  const cat = data.activeCategory
  const isSearch = Boolean(data.searchTitle)
  seoState.value = {
    scope: seoScope.value,
    title: isSearch
      ? `Search: ${data.searchTitle} - Blog`
      : (cat?.pageTitle || (cat ? `${cat.label} - Blog` : 'News & Blog')),
    description: cat?.metaDescription || '',
    keywords: cat?.metaKeywords || '',
    ogImage: cat?.bannerImg || '',
    ogType: 'website',
    noindex: data.status !== 'ok' || isSearch,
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
  const data = payload.value
  const list: BlogBreadcrumbNode[] = [{ name: 'Home', path: '/' }]
  if (data.mode === 'detail') {
    list.push({ name: 'Blog', path: '/blog' })
    if (data.activeCategory) {
      const catPath = data.activeCategory.langCode
        ? `/blog/${data.activeCategory.langCode}`
        : `/blog?id=${encodeURIComponent(data.activeCategory.id)}`
      list.push({ name: data.activeCategory.label, path: catPath })
    }
    if (data.article) list.push({ name: data.article.title, path: '' })
    return list
  }
  if (data.activeCategory) {
    list.push({ name: 'Blog', path: '/blog' })
    list.push({ name: data.activeCategory.label, path: '' })
  } else {
    list.push({ name: 'Blog', path: '' })
  }
  return list
})

useBlogJsonLd(() => {
  const data = payload.value
  if (data.status !== 'ok' || !canonicalForJsonLd.value) return { enabled: false }
  if (data.mode === 'detail') {
    if (!data.article) return { enabled: false }
    return {
      enabled: true,
      mode: 'detail',
      article: data.article,
      canonicalUrl: canonicalForJsonLd.value,
      siteCode: siteCode.value,
      breadcrumbs: jsonLdBreadcrumbs.value
    }
  }
  if (data.searchTitle) return { enabled: false }
  return {
    enabled: true,
    mode: 'list',
    canonicalUrl: canonicalForJsonLd.value,
    siteCode: siteCode.value,
    title: data.activeCategory?.pageTitle || data.activeCategory?.label || 'News & Blog',
    description: data.activeCategory?.metaDescription || '',
    breadcrumbs: jsonLdBreadcrumbs.value,
    items: data.items,
    faq: data.activeCategory?.faq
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

function onSearch(keyword: string) {
  const nextQuery: Record<string, string> = {}
  if (!isSlugRoute.value && rawQueryId.value) nextQuery.id = rawQueryId.value
  if (keyword) nextQuery.title = keyword
  void navigation.navigateOrDefer({ path: logicalPath.value, query: nextQuery }, 'article', isSlugRoute.value)
}

function onPageChange(nextPage: number) {
  const safePage = Math.max(1, Math.floor(nextPage))
  const nextQuery: Record<string, string> = {}
  if (!isSlugRoute.value && rawQueryId.value) nextQuery.id = rawQueryId.value
  if (searchTitle.value) nextQuery.title = searchTitle.value
  if (safePage > 1) nextQuery.page = String(safePage)
  void navigation.navigateOrDefer({ path: logicalPath.value, query: nextQuery }, 'article', isSlugRoute.value)
}

const bannerImg = computed(() => queryBannerImg.value || payload.value.activeCategory?.bannerImg || '')

onBeforeUnmount(() => {
  activeController?.abort()
})
</script>

<template>
  <BlogDetailView
    v-if="payload.mode === 'detail'"
    :site-code="siteCode"
    :is-pc="isPc"
    :status="payload.status"
    :pending="pending"
    :article="payload.article"
    :category="payload.activeCategory"
    :href-for="hrefFor"
    @navigate="onNavigate"
    @retry="request.refresh()"
  />
  <BlogListView
    v-else
    :site-code="siteCode"
    :is-pc="isPc"
    :status="payload.status"
    :pending="pending"
    :categories="payload.categories"
    :active-category="payload.activeCategory"
    :items="payload.items"
    :total="payload.total"
    :page="payload.page"
    :page-size="payload.pageSize"
    :search-title="payload.searchTitle"
    :banner-img="bannerImg"
    :href-for="hrefFor"
    @navigate="onNavigate"
    @search="onSearch"
    @page-change="onPageChange"
    @retry="request.refresh()"
  />
</template>
