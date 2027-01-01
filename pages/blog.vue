<script setup lang="ts">
import { setHeader, setResponseStatus } from 'h3'
import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import {
  extractRawBlogId,
  isBlogListPath,
  isLegacyBlogRequest,
  isValidBlogSlugPath
} from '~/config/blog-routing.mjs'
import {
  BLOG_H5_PAGE_SIZE,
  BLOG_PC_PAGE_SIZE,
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

const effectivePageSize = computed(() => (isPc.value ? BLOG_PC_PAGE_SIZE : BLOG_H5_PAGE_SIZE))
const effectiveInitialPage = computed(() => (isPc.value ? currentPage.value : 1))
const deviceBucket = computed(() => (isPc.value ? 'pc' : 'h5'))

const scope = computed(() =>
  isSlugRoute.value
    ? `${siteCode.value}:${deviceBucket.value}:slug:${logicalPath.value}:p${effectiveInitialPage.value}:q${searchTitle.value}`
    : `${siteCode.value}:${deviceBucket.value}:list:${logicalPath.value}:id${rawQueryId.value}:p${effectiveInitialPage.value}:q${searchTitle.value}`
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
    const pageSize = effectivePageSize.value
    const initialPage = effectiveInitialPage.value
    const deadline = Date.now() + budget
    const remaining = () => Math.max(250, deadline - Date.now())

    if (!isSlugRoute.value) {
      const [catRes, listRes] = await Promise.all([
        fetchBlogCategoryTree(api, { signal: controller.signal, timeout: remaining() }),
        fetchBlogList(api, {
          categoryId: rawQueryId.value,
          title: searchTitle.value,
          page: initialPage,
          pageSize,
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
          pageSize,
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
          page: initialPage,
          pageSize,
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
        page: initialPage,
        pageSize,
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
          pageSize,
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
        pageSize,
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
        page: effectiveInitialPage.value,
        pageSize: effectivePageSize.value,
        searchTitle: searchTitle.value,
        article: null
      }
)

// H5 incremental scroll-append & pull-to-refresh state (20 items/batch, isolated per scope)
const h5FeedScope = computed(() =>
  `${siteCode.value}:${logicalPath.value}:id${rawQueryId.value}:q${searchTitle.value}`
)
const h5BaseOverride = ref<BlogListItem[] | null>(null)
const h5BaseTotalOverride = ref<number | null>(null)
const h5ExtraItems = ref<BlogListItem[]>([])
const h5BatchPage = ref(1)
const h5LoadingMore = ref(false)
const h5LoadMoreError = ref(false)
const h5Refreshing = ref(false)
const h5RefreshError = ref(false)
const h5BatchExhausted = ref(false)
let h5Controller: AbortController | undefined

function resetH5Feed() {
  h5Controller?.abort()
  h5Controller = undefined
  h5BaseOverride.value = null
  h5BaseTotalOverride.value = null
  h5ExtraItems.value = []
  h5BatchPage.value = 1
  h5LoadingMore.value = false
  h5LoadMoreError.value = false
  h5Refreshing.value = false
  h5RefreshError.value = false
  h5BatchExhausted.value = false
}

watch(h5FeedScope, () => {
  resetH5Feed()
})

const displayedItems = computed<BlogListItem[]>(() => {
  if (isPc.value) return payload.value.items
  const base = h5BaseOverride.value ?? payload.value.items
  if (!h5ExtraItems.value.length) return base
  const seen = new Set(base.map(item => item.id).filter(Boolean))
  const merged = [...base]
  for (const item of h5ExtraItems.value) {
    if (item.id && seen.has(item.id)) continue
    if (item.id) seen.add(item.id)
    merged.push(item)
  }
  return merged
})

const displayedTotal = computed(() =>
  !isPc.value && h5BaseTotalOverride.value !== null ? h5BaseTotalOverride.value : payload.value.total
)

const h5Finished = computed(() => {
  if (isPc.value) return true
  if (h5BatchExhausted.value) return true
  if (payload.value.status !== 'ok') return false
  if (displayedTotal.value === 0) return true
  return displayedItems.value.length >= displayedTotal.value
})

async function onH5LoadMore() {
  if (import.meta.server || isPc.value || payload.value.mode !== 'list') return
  if (h5LoadingMore.value || h5Refreshing.value || h5Finished.value) return
  const expectedScope = h5FeedScope.value
  const nextPage = h5BatchPage.value + 1
  const categoryId = payload.value.activeCategory?.id || rawQueryId.value
  const controller = new AbortController()
  h5Controller = controller
  h5LoadingMore.value = true
  h5LoadMoreError.value = false
  try {
    const res = await fetchBlogList(api, {
      categoryId,
      title: searchTitle.value,
      page: nextPage,
      pageSize: BLOG_H5_PAGE_SIZE,
      signal: controller.signal,
      timeout: DEFAULT_API_TIMEOUT_MS
    })
    if (controller.signal.aborted || h5FeedScope.value !== expectedScope) return
    if (res.status === 'ok') {
      h5BatchPage.value = nextPage
      h5BaseTotalOverride.value = res.total
      if (res.items.length > 0) {
        h5ExtraItems.value = [...h5ExtraItems.value, ...res.items]
      }
      if (res.items.length === 0 || res.items.length < BLOG_H5_PAGE_SIZE || displayedItems.value.length >= res.total) {
        h5BatchExhausted.value = true
      }
    } else {
      h5LoadMoreError.value = true
    }
  } finally {
    if (h5Controller === controller) {
      h5LoadingMore.value = false
    }
  }
}

async function onH5Refresh() {
  if (import.meta.server || isPc.value || payload.value.mode !== 'list' || h5Refreshing.value) return
  h5Controller?.abort()
  h5LoadingMore.value = false
  const expectedScope = h5FeedScope.value
  const categoryId = payload.value.activeCategory?.id || rawQueryId.value
  const controller = new AbortController()
  h5Controller = controller
  h5Refreshing.value = true
  h5RefreshError.value = false
  try {
    const res = await fetchBlogList(api, {
      categoryId,
      title: searchTitle.value,
      page: 1,
      pageSize: BLOG_H5_PAGE_SIZE,
      signal: controller.signal,
      timeout: DEFAULT_API_TIMEOUT_MS
    })
    if (controller.signal.aborted || h5FeedScope.value !== expectedScope) return
    if (res.status === 'ok') {
      h5BaseOverride.value = res.items
      h5BaseTotalOverride.value = res.total
      h5ExtraItems.value = []
      h5BatchPage.value = 1
      h5LoadMoreError.value = false
      h5BatchExhausted.value = res.items.length < BLOG_H5_PAGE_SIZE || res.items.length >= res.total
    } else {
      h5RefreshError.value = true
    }
  } finally {
    if (h5Controller === controller) {
      h5Refreshing.value = false
    }
  }
}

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
  h5Controller?.abort()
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
    :items="displayedItems"
    :total="displayedTotal"
    :page="isPc ? payload.page : h5BatchPage"
    :page-size="effectivePageSize"
    :search-title="payload.searchTitle"
    :banner-img="bannerImg"
    :h5-loading-more="h5LoadingMore"
    :h5-load-more-error="h5LoadMoreError"
    :h5-refreshing="h5Refreshing"
    :h5-refresh-error="h5RefreshError"
    :h5-finished="h5Finished"
    :href-for="hrefFor"
    @navigate="onNavigate"
    @search="onSearch"
    @page-change="onPageChange"
    @load-more="onH5LoadMore"
    @refresh="onH5Refresh"
    @retry="request.refresh()"
  />
</template>
