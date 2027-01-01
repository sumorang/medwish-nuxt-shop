<script setup lang="ts">
import { setHeader, setResponseStatus } from 'h3'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import { SHOP_LINKS } from '~/config/shop-links'
import { catalogOwns } from '~/config/catalog-routing.mjs'
import { readLegacyToken } from '~/config/hybrid-handoff.mjs'
import {
  buildLegacyProductActionPath,
  extractRawProductId,
  isLegacyProductDetailRequest,
  isValidProductSlugPath,
  PRODUCT_DETAIL_FIXED_PATH
} from '~/config/product-detail-routing.mjs'
import {
  fetchProductDetail,
  fetchProductRecommendations,
  PRODUCT_DETAIL_SSR_TIMEOUT_MS
} from '~/api/shop/product-detail'
import type {
  ProductDetailPageSeo,
  ProductDetailResult,
  ProductDocItem,
  ProductRecommendationItem
} from '~/types/product-detail'
import type { ShopRouteTarget } from '~/types/shop'
import type { SiteCode } from '~/types'
import { useAppStore } from '~/stores/app'
import { formatPrice } from '~/utils/price'
import { buildCategoryTarget, slugifyCategoryLabel } from '~/utils/shop-navigation'
import { trackWhatsAppClick } from '~/utils/track'
import { useProductDetailJsonLd, type ProductBreadcrumbNode } from '~/composables/useProductDetailJsonLd'
import CatalogProductImage from '~/components/catalog/CatalogProductImage.vue'
import ProductDetailGallery from '~/components/product/ProductDetailGallery.vue'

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

    // Transaction actions, points redemption, or malformed/encoded/duplicate fixed IDs
    // belong to legacy CSR (or 404 on direct Nitro access).
    if (isLegacyProductDetailRequest(rawLogicalFull) || isLegacyProductDetailRequest(logicalFull)) {
      return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
    }

    if (to.meta.productSlugRoute === true) {
      if (!isValidProductSlugPath(logicalPath)) {
        return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
      }
      if (import.meta.server) {
        const event = useRequestEvent()
        const match = event?.context?.productDetailSlug
        if (!match?.approved || match.slugPath !== logicalPath) {
          return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
        }
        return
      }
      // Client SPA navigation: O(1) server lookup (~30 bytes) without shipping
      // a giant SKU slug list to the browser.
      try {
        const check = await $fetch<{ approved?: boolean; idHint?: string }>('/__hybrid/product-slug', {
          query: { path: logicalFull }
        })
        if (!check?.approved) {
          return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
        }
        const hintState = useState<Record<string, string>>('product-detail-slug-hints', () => ({}))
        if (check.idHint) hintState.value[logicalPath] = check.idHint
      } catch {
        return createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
      }
    }
  },
  seo: { title: 'Product Details' },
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
const store = useAppStore()
const navigation = useShopNavigation()

const event = import.meta.server ? useRequestEvent() : undefined
const budget = import.meta.server ? PRODUCT_DETAIL_SSR_TIMEOUT_MS : DEFAULT_API_TIMEOUT_MS

const logicalPath = computed(() => (route.path.startsWith('/mx/') ? route.path.slice(3) : route.path))
const isSlugRoute = computed(() => route.meta.productSlugRoute === true || logicalPath.value !== PRODUCT_DETAIL_FIXED_PATH)
const mx = computed(() => route.path.startsWith('/mx/') || requestContext.value?.matchedBy === 'mx-host')
const siteCode = computed<SiteCode>(() => (mx.value ? 'mx' : 'main'))
const siteId = computed<0 | 1>(() => (mx.value ? 1 : 0))

const rawQueryId = computed(() => extractRawProductId(route.fullPath))

const modelSlug = computed(() => {
  if (!isSlugRoute.value) return ''
  const segments = logicalPath.value.split('/').filter(Boolean)
  return segments[segments.length - 1] || ''
})

const slugHintMap = useState<Record<string, string>>('product-detail-slug-hints', () => ({}))
const idHint = computed(() => {
  if (!isSlugRoute.value) return ''
  if (import.meta.server) {
    const match = event?.context?.productDetailSlug
    return match?.slugPath === logicalPath.value ? match.idHint : ''
  }
  return slugHintMap.value[logicalPath.value] || ''
})

const scope = computed(() =>
  isSlugRoute.value
    ? `${siteCode.value}:slug:${logicalPath.value}`
    : `${siteCode.value}:id:${rawQueryId.value}`
)
const dataKey = computed(() => `product-detail:${scope.value}`)

let publicController: AbortController | undefined

const request = useAsyncData<{ key: string; result: ProductDetailResult }>(
  dataKey,
  async () => {
    publicController?.abort()
    const controller = new AbortController()
    publicController = controller
    const key = scope.value
    const result = await fetchProductDetail(api, {
      id: isSlugRoute.value ? undefined : rawQueryId.value,
      modelSlug: isSlugRoute.value ? modelSlug.value : undefined,
      idHint: isSlugRoute.value ? idHint.value : undefined,
      siteId: siteId.value,
      signal: controller.signal,
      timeout: budget,
      allowPrivate: false
    })
    return { key, result }
  },
  {
    getCachedData: (key, app) => (app.isHydrating ? app.payload.data[key] : undefined)
  }
)

const publicResult = computed<ProductDetailResult | undefined>(() =>
  request.data.value?.key === scope.value ? request.data.value.result : undefined
)

// Client-only member token state & recommendations (never serialized into SSR payload).
const mounted = ref(false)
const token = ref('')
const memberResult = shallowRef<{ key: string; token: string; result: ProductDetailResult }>()
let memberController: AbortController | undefined
const recommendations = shallowRef<ProductRecommendationItem[]>([])
let recController: AbortController | undefined

function readToken(): string {
  try {
    return readLegacyToken(window.localStorage)
  } catch {
    return ''
  }
}

function syncToken() {
  token.value = readToken()
}

async function refreshMemberDetail() {
  memberController?.abort()
  memberResult.value = undefined
  if (!mounted.value || !token.value) return
  if (publicResult.value?.status !== 'restricted') return
  const controller = new AbortController()
  memberController = controller
  const key = scope.value
  const auth = token.value
  const res = await fetchProductDetail(api, {
    id: isSlugRoute.value ? undefined : rawQueryId.value,
    modelSlug: isSlugRoute.value ? modelSlug.value : undefined,
    idHint: isSlugRoute.value ? idHint.value : undefined,
    siteId: siteId.value,
    signal: controller.signal,
    timeout: DEFAULT_API_TIMEOUT_MS,
    allowPrivate: true
  })
  if (!controller.signal.aborted && scope.value === key && readToken() === auth && res.status === 'ok') {
    memberResult.value = { key, token: auth, result: res }
  }
}

async function loadRecommendations(productId: string) {
  recController?.abort()
  recommendations.value = []
  if (!mounted.value || !productId) return
  const controller = new AbortController()
  recController = controller
  const key = scope.value
  const items = await fetchProductRecommendations(api, {
    productId,
    siteId: siteId.value,
    signal: controller.signal,
    timeout: DEFAULT_API_TIMEOUT_MS,
    allowPrivate: Boolean(token.value)
  })
  if (!controller.signal.aborted && scope.value === key) {
    recommendations.value = items
  }
}

const activeMember = computed(() =>
  memberResult.value?.key === scope.value && memberResult.value.token === token.value
    ? memberResult.value.result
    : undefined
)

const activeResult = computed<ProductDetailResult>(() =>
  activeMember.value ?? publicResult.value ?? { status: 'error', product: null, canonicalSlugPath: '' }
)

const product = computed(() => activeResult.value.product)
const pending = computed(() => !publicResult.value || request.pending.value)

await request

if (event) {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const ssrStatus = publicResult.value?.status
  if (ssrStatus === 'missing' || ssrStatus === 'restricted') {
    setResponseStatus(event, 404)
  } else if (ssrStatus !== 'ok') {
    setResponseStatus(event, 503)
    setHeader(event, 'Retry-After', 30)
  }
}

// SEO state consumed exclusively by app-level useSiteSeo().
const seoState = useState<ProductDetailPageSeo | null>('product-detail-page-seo', () => null)
const seoScope = computed(() => `${siteCode.value}:${route.fullPath.split('#', 1)[0]}`)

watchEffect(() => {
  const data = publicResult.value
  const item = data?.status === 'ok' ? data.product : null
  const displayName = item ? [item.name, item.model].filter(Boolean).join(' ') : 'Product Details'
  seoState.value = {
    scope: seoScope.value,
    title: item?.seoTitle || displayName,
    description: item?.seoDescription || item?.descriptionExcerpt || '',
    keywords: item?.seoKeywords || '',
    ogImage: item?.mainImage || '',
    noindex: !item,
    search: !isSlugRoute.value && rawQueryId.value ? `?id=${encodeURIComponent(rawQueryId.value)}` : ''
  }
})

// Breadcrumb chain from site nav tree
const breadcrumbCategories = computed(() => {
  const item = product.value
  if (!item?.productTypes || store.navLoadedForSite !== siteCode.value) return []
  const node = store.navTreeObjId[item.productTypes]
  const chain = node?.crumbsArr ?? []
  return chain
    .map((cid, idx) => {
      const targetNode = store.navTreeObjId[String(cid)]
      if (!targetNode) return null
      const ancestors = chain
        .slice(0, idx)
        .map(aid => store.navTreeObjId[String(aid)])
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
      return {
        id: String(targetNode.id),
        label: targetNode.label,
        target: buildCategoryTarget(targetNode, '', ancestors)
      }
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
})

const jsonLdBreadcrumbs = computed<ProductBreadcrumbNode[]>(() => {
  const item = product.value
  if (!item) return []
  const list: ProductBreadcrumbNode[] = [{ name: 'Home', path: '/' }]
  for (const crumb of breadcrumbCategories.value) {
    list.push({ name: crumb.label, path: crumb.target.path })
  }
  list.push({ name: item.model || item.name, path: '' })
  return list
})

const canonicalForJsonLd = computed<string | null>(() => {
  const ctx = requestContext.value
  if (!ctx || !ctx.isTrustedHost || ctx.isStagingHost || ctx.robotsDirective) return null
  if (String(config.public.siteEnv || 'prod') === 'staging') return null
  const base = ctx.canonicalUrl.split('?')[0]
  const search = !isSlugRoute.value && rawQueryId.value ? `?id=${encodeURIComponent(rawQueryId.value)}` : ''
  return `${base}${search}`
})

useProductDetailJsonLd(() => ({
  enabled: publicResult.value?.status === 'ok' && Boolean(publicResult.value.product),
  product: publicResult.value?.status === 'ok' ? publicResult.value.product : null,
  canonicalUrl: canonicalForJsonLd.value,
  siteCode: siteCode.value,
  breadcrumbs: jsonLdBreadcrumbs.value,
  currency: store.currency,
  currencyRates: store.currencyRateObj,
  exchangeRateLoaded: store.exchangeRateLoaded
}))

// UI state: tabs, FAQ accordion, documents dialog
const activeTab = ref<'desc' | 'spec' | 'faq'>('desc')
const openFaqIndex = ref<number>(0)
const docsDialogType = ref<'colorPages' | 'brochure' | 'certificate' | null>(null)
const docsDialogLabels: Record<'colorPages' | 'brochure' | 'certificate', string> = {
  colorPages: 'E-catalogue',
  brochure: 'Operation Manual',
  certificate: 'Certificate'
}
const activeDocsList = computed<ProductDocItem[]>(() => {
  if (!docsDialogType.value || !product.value) return []
  return product.value.docs[docsDialogType.value]
})

function toggleFaq(index: number) {
  openFaqIndex.value = openFaqIndex.value === index ? -1 : index
}

function openDocs(kind: 'colorPages' | 'brochure' | 'certificate') {
  const list = product.value?.docs[kind] ?? []
  if (list.length === 0) return
  if (list.length === 1 && list[0]?.url) {
    navigation.openExternal(list[0].url)
    return
  }
  docsDialogType.value = kind
}

function scrollToDocs() {
  if (import.meta.server) return
  document.querySelector('[data-testid="pdp-docs-row"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

// Navigation & legacy transaction handoff helpers
function logicalTargetString(target: ShopRouteTarget): string {
  const path = target.path.startsWith('/mx/') ? target.path.slice(3) : target.path
  const suffix = target.rawSuffix ?? (target.query ? `?${new URLSearchParams(target.query).toString()}` : '')
  return path + suffix
}

function hrefFor(target: ShopRouteTarget): string | undefined {
  const logical = logicalTargetString(target)
  const isCatalogOrMigrated = navigation.isMigratedPath((mx.value ? '/mx' : '') + logical)
  if (requestContext.value?.matchedBy === 'mx-host' && !isCatalogOrMigrated) return undefined
  return (requestContext.value?.requestBasePath === '/mx' ? '/mx' : '') + logical
}

const actionProductId = computed(() => product.value?.id || rawQueryId.value || idHint.value)

function legacyActionTarget(action: string): ShopRouteTarget {
  const id = actionProductId.value
  if (id) return { path: PRODUCT_DETAIL_FIXED_PATH, query: { id, legacyAction: action } }
  if (isSlugRoute.value && isValidProductSlugPath(logicalPath.value)) {
    return { path: logicalPath.value, query: { legacyAction: action } }
  }
  return { path: '/contact-us' }
}

function legacyActionHref(action: string): string | undefined {
  if (requestContext.value?.matchedBy === 'mx-host') return undefined
  const base = requestContext.value?.requestBasePath === '/mx' ? '/mx' : ''
  const id = actionProductId.value
  if (id) return buildLegacyProductActionPath(id, action, base)
  if (isSlugRoute.value && isValidProductSlugPath(logicalPath.value)) {
    const cleanAction = /^[a-zA-Z0-9_-]{1,32}$/.test(action) ? action : 'quote'
    return `${base}${logicalPath.value}?legacyAction=${encodeURIComponent(cleanAction)}`
  }
  return hrefFor({ path: '/contact-us' })
}

function openTarget(ev: MouseEvent, target: ShopRouteTarget, feature: 'category' | 'cart' | 'auth' | 'financing' = 'category') {
  if (hrefFor(target) && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button !== 0)) return
  ev.preventDefault()
  void navigation.navigateOrDefer(target, feature, true)
}

function openLegacyAction(ev: MouseEvent, action: string, feature: 'cart' | 'auth' | 'financing' = 'cart') {
  const target = legacyActionTarget(action)
  if (legacyActionHref(action) && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button !== 0)) return
  ev.preventDefault()
  void navigation.navigateOrDefer(target, feature, !actionProductId.value && isSlugRoute.value)
}

function recommendationTarget(item: ProductRecommendationItem, quotation = false): ShopRouteTarget {
  if (!quotation && item.langCode && store.navLoadedForSite === siteCode.value) {
    const chain = store.navTreeObjId[item.productTypes]?.crumbsArr ?? []
    const parts = [
      ...chain.map(cid => store.navTreeObjId[String(cid)]?.langCode || ''),
      item.langCode
    ]
      .map(slugifyCategoryLabel)
      .filter(Boolean)
    const path = `/${parts.join('/')}`
    const isCatalogPath = catalogOwns(path, {
      catalogEnabled: config.public.catalogEnabled === true && config.public.hybridHandoffEnabled === true,
      catalogCategoryPaths: config.public.catalogCategoryPaths
    })
    if (parts.length && !isCatalogPath) return { path }
  }
  return {
    path: PRODUCT_DETAIL_FIXED_PATH,
    query: { id: item.id, ...(quotation ? { legacyAction: 'quote' } : {}) }
  }
}

const solutionMoreTarget = computed<ShopRouteTarget | null>(() => {
  const first = recommendations.value[0]
  if (!first?.solutionId) return null
  return {
    path: '/product',
    query: {
      pageFlag: 'solution',
      id: first.solutionId,
      titleName: first.solutionName || 'Solution',
      solutionFlag: '1'
    }
  }
})

const hasAnyDocs = computed(() => {
  const docs = product.value?.docs
  return Boolean(docs && (docs.colorPages.length || docs.brochure.length || docs.certificate.length))
})

const displayPrice = computed(() => product.value?.activityPrice ?? product.value?.productPrice ?? null)
const money = (cents: number) => formatPrice(cents, store.currency, store.currencyRateObj)

watch([scope, token], () => {
  activeTab.value = 'desc'
  openFaqIndex.value = 0
  docsDialogType.value = null
  void refreshMemberDetail()
  if (product.value?.id) void loadRecommendations(product.value.id)
  else recommendations.value = []
})

watch(
  () => product.value?.id,
  (nextId) => {
    if (mounted.value && nextId) void loadRecommendations(nextId)
  }
)

onMounted(() => {
  mounted.value = true
  syncToken()
  window.addEventListener('storage', syncToken)
  window.addEventListener('focus', syncToken)
  window.addEventListener('pageshow', syncToken)
  void refreshMemberDetail()
  if (product.value?.id) void loadRecommendations(product.value.id)
})

onBeforeUnmount(() => {
  publicController?.abort()
  memberController?.abort()
  recController?.abort()
  if (import.meta.client) {
    window.removeEventListener('storage', syncToken)
    window.removeEventListener('focus', syncToken)
    window.removeEventListener('pageshow', syncToken)
  }
})
</script>

<template>
  <section
    class="pdp-page"
    :class="isPc ? 'pdp-pc' : 'pdp-h5'"
    data-testid="product-detail"
    :data-site-code="siteCode"
    :data-status="pending ? 'pending' : activeResult.status"
  >
    <div class="pdp-container">
      <!-- Breadcrumb -->
      <nav class="pdp-crumbs" aria-label="Breadcrumb">
        <a :href="hrefFor({ path: '/index' })" @click="openTarget($event, { path: '/index' })">Home</a>
        <template v-if="breadcrumbCategories.length">
          <template v-for="crumb in breadcrumbCategories" :key="crumb.id">
            <span class="crumb-sep" aria-hidden="true">/</span>
            <a :href="hrefFor(crumb.target)" @click="openTarget($event, crumb.target)">{{ crumb.label }}</a>
          </template>
        </template>
        <template v-else>
          <span class="crumb-sep" aria-hidden="true">/</span>
          <a :href="hrefFor({ path: '/product' })" @click="openTarget($event, { path: '/product' })">Products</a>
        </template>
        <template v-if="product">
          <span class="crumb-sep" aria-hidden="true">/</span>
          <span class="crumb-current">{{ product.model || product.name }}</span>
        </template>
      </nav>

      <!-- Loading / Error / Missing / Restricted -->
      <div v-if="pending" class="pdp-card pdp-state" role="status">
        <p>Loading product details…</p>
      </div>

      <div v-else-if="activeResult.status === 'restricted'" class="pdp-card pdp-state" role="status" data-testid="pdp-restricted">
        <h1>Member-Only Product</h1>
        <p>This product is available to verified Medwish members. Please sign in to continue.</p>
        <div class="state-actions">
          <a
            class="btn-primary"
            :href="legacyActionHref('login')"
            @click="openLegacyAction($event, 'login', 'auth')"
          >
            Sign In to View
          </a>
          <a class="btn-secondary" :href="hrefFor({ path: '/product' })" @click="openTarget($event, { path: '/product' })">
            Browse Public Products
          </a>
        </div>
      </div>

      <div v-else-if="activeResult.status === 'missing'" class="pdp-card pdp-state" role="status" data-testid="pdp-missing">
        <h1>Product Not Found</h1>
        <p>Item unavailable. Contact support for details.</p>
        <div class="state-actions">
          <a class="btn-primary" :href="hrefFor({ path: '/product' })" @click="openTarget($event, { path: '/product' })">
            Browse Products
          </a>
          <a class="btn-secondary" :href="hrefFor({ path: '/contact-us' })" @click="openTarget($event, { path: '/contact-us' })">
            Contact Us
          </a>
        </div>
      </div>

      <div v-else-if="activeResult.status !== 'ok' || !product" class="pdp-card pdp-state" role="status" data-testid="pdp-error">
        <h1>Product Temporarily Unavailable</h1>
        <p>Unable to load product details right now. Please try again shortly.</p>
        <div class="state-actions">
          <button type="button" class="btn-primary" @click="request.refresh()">Try Again</button>
          <a class="btn-secondary" :href="hrefFor({ path: '/product' })" @click="openTarget($event, { path: '/product' })">
            Browse Products
          </a>
        </div>
      </div>

      <!-- Product Detail Content -->
      <template v-else>
        <div class="pdp-card pdp-hero">
          <!-- Left: Gallery + Share -->
          <div class="pdp-hero-media">
            <ProductDetailGallery
              :media="product.media"
              :fallback-alt="[product.name, product.model].filter(Boolean).join(' ')"
            />
            <div class="pdp-share-bar">
              <a
                class="share-action"
                :href="legacyActionHref('collect')"
                @click="openLegacyAction($event, 'collect', 'auth')"
              >
                ♡ Favorites
              </a>
              <span class="share-divider" aria-hidden="true" />
              <span class="share-label">Share:</span>
              <a class="social-pill" :href="SHOP_LINKS.facebook" target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook">f</a>
              <a class="social-pill" :href="SHOP_LINKS.x" target="_blank" rel="noopener noreferrer" aria-label="Share on X">X</a>
              <a class="social-pill" :href="SHOP_LINKS.linkedin" target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn">in</a>
            </div>
          </div>

          <!-- Right: Key Product Information -->
          <div class="pdp-hero-info">
            <h1>
              {{ product.name }}<template v-if="product.model"> {{ product.model }}</template>
              <span v-if="product.isPrivate" class="private-tag">private</span>
            </h1>

            <div class="hero-meta">
              <span v-if="product.model">Model: <b>{{ product.model }}</b></span>
              <template v-if="product.brand && !product.isForeignBrand">
                <span v-if="product.model" class="meta-divider" aria-hidden="true" />
                <span>Brand: <b>{{ product.brand }}</b></span>
              </template>
              <template v-if="product.countryOfOrigin">
                <span class="meta-divider" aria-hidden="true" />
                <span>Origin: <b>{{ product.countryOfOrigin }}</b></span>
              </template>
            </div>

            <!-- Price Box -->
            <div v-if="displayPrice !== null" class="price-box">
              <div class="price-row notranslate">
                <span class="price-now" data-testid="pdp-price">{{ money(displayPrice) }}</span>
                <template v-if="product.savePrice && product.productPrice">
                  <span class="price-old">{{ money(product.productPrice) }}</span>
                  <span class="price-save">SAVE {{ money(product.savePrice) }}</span>
                </template>
                <template v-else-if="product.activityPrice && product.productPrice && product.activityPrice !== product.productPrice">
                  <span class="price-old">{{ money(product.productPrice) }}</span>
                </template>
              </div>
              <div v-if="product.tierPrices.length" class="tier-table" data-testid="pdp-tier-prices">
                <div v-for="tier in product.tierPrices" :key="tier.id" class="tier">
                  <b class="notranslate">{{ money(tier.unitPrice) }}</b>
                  <span class="notranslate">{{ tier.quantity }}+</span>
                </div>
              </div>
            </div>

            <!-- Trust Strip -->
            <div class="trust-strip">
              <span v-if="product.warrantyPeriod" class="trust-item">
                {{ product.warrantyPeriod }} Months Warranty
              </span>
              <span v-if="product.certifications.length" class="trust-item">
                {{ product.certifications.join(' · ') }} Certified
              </span>
              <span class="trust-item">Worldwide Shipping</span>
              <span class="trust-item">Customs Clearance Support</span>
              <span class="trust-item">Secure Payment</span>
              <span class="trust-item">Buyer Protection</span>
            </div>

            <!-- Key Attributes -->
            <div class="key-attrs">
              <div>Min.Order: <b>{{ product.leastNum }} Set</b></div>
              <div v-if="product.leadTime">Lead Time: <b>Ships in {{ product.leadTime }} days</b></div>
              <div v-if="product.packingSize">Packing Size: <b>{{ product.packingSize }}{{ product.grossWeight }}</b></div>
              <div v-if="product.size">Product Size: <b>{{ product.size }}</b></div>
            </div>

            <!-- Downloadable Documents -->
            <div v-if="hasAnyDocs" class="docs-row" data-testid="pdp-docs-row">
              <button
                v-if="product.docs.colorPages.length"
                type="button"
                class="doc-btn"
                @click="openDocs('colorPages')"
              >
                ⬇ E-catalogue
              </button>
              <button
                v-if="product.docs.brochure.length"
                type="button"
                class="doc-btn"
                @click="openDocs('brochure')"
              >
                ⬇ Operation Manual
              </button>
              <button
                v-if="product.docs.certificate.length"
                type="button"
                class="doc-btn"
                @click="openDocs('certificate')"
              >
                ⬇ Certificate
              </button>
            </div>

            <!-- Option Groups Read-Only Preview + Legacy Configurator Handoff -->
            <div v-if="product.optionGroups.length" class="options-preview" data-testid="pdp-options-preview">
              <div v-for="group in product.optionGroups" :key="group.key" class="option-row">
                <span class="option-label">{{ group.key }}:</span>
                <span class="option-values">{{ group.values.join(' · ') }}</span>
              </div>
              <a
                class="option-handoff-link"
                :href="legacyActionHref('config')"
                @click="openLegacyAction($event, 'config', 'cart')"
              >
                Select configurations &amp; calculate option price →
              </a>
            </div>

            <!-- Foreign Brand Consult vs Regular Transaction Handoff CTAs -->
            <div v-if="product.isForeignBrand" class="foreign-brand-box">
              <ul class="foreign-tips">
                <li>High-resolution medical technology for accurate clinical workflow.</li>
                <li>Optimized procurement support for hospitals and clinics.</li>
                <li>Dedicated international logistics and after-sales coordination.</li>
              </ul>
              <div class="consult-card">
                <div class="consult-title">Designated Assistance &amp; Procurement</div>
                <p class="consult-desc">
                  Need help purchasing this specific model? Our team provides dedicated assistance for verified procurement.
                </p>
                <a
                  class="consult-btn"
                  :href="hrefFor({ path: '/contact-us' })"
                  @click="openTarget($event, { path: '/contact-us' }, 'financing')"
                >
                  Consult Immediately
                </a>
              </div>
            </div>

            <div v-else class="cta-row" data-testid="pdp-cta-row">
              <a
                class="cta-btn cta-quote"
                data-testid="pdp-cta-quote"
                :href="legacyActionHref('quote')"
                @click="openLegacyAction($event, 'quote', 'financing')"
              >
                Get Best Price / Request Quote
              </a>
              <a
                v-if="displayPrice !== null"
                class="cta-btn cta-cart"
                data-testid="pdp-cta-cart"
                :href="legacyActionHref('cart')"
                @click="openLegacyAction($event, 'cart', 'cart')"
              >
                Add to Cart / Order
              </a>
              <a
                v-else
                class="cta-btn cta-cart"
                data-testid="pdp-cta-signin"
                :href="legacyActionHref('login')"
                @click="openLegacyAction($event, 'login', 'auth')"
              >
                Sign In
              </a>
              <a
                class="cta-wa"
                :href="SHOP_LINKS.whatsapp"
                target="_blank"
                rel="noopener noreferrer"
                title="Chat With Us"
                aria-label="Chat With Us on WhatsApp"
                @click="trackWhatsAppClick('product_detail')"
              >
                <span aria-hidden="true">💬</span>
                <span v-if="!isPc">Chat With Us</span>
              </a>
            </div>

            <p class="cta-note">⚡ Response within 12 hours · Bulk &amp; hospital project orders welcome</p>

            <!-- Delivery & Payment Strip -->
            <div class="delivery-box">
              <div class="delivery-main">
                {{ product.leadTime ? `Ships in ${product.leadTime} days · ` : '' }}Worldwide delivery to 150+ countries
              </div>
              <div class="delivery-sub">
                <template v-if="product.deliveryWays.length">
                  {{ product.deliveryWays.join(' / ') }} available ·
                </template>
                Damaged-on-arrival replacement &amp; not-as-described refund covered by <b>Buyer Protection</b>
              </div>
              <div v-if="product.samplePolicy" class="delivery-sub">{{ product.samplePolicy }}</div>
              <div v-if="!product.isForeignBrand" class="payment-box">
                <a
                  class="payment-label"
                  :href="legacyActionHref('buy')"
                  @click="openLegacyAction($event, 'buy', 'cart')"
                >
                  Buy Now
                </a>
                <div class="payment-list">
                  <span class="pay-badge">Mastercard</span>
                  <span class="pay-badge pay-visa">VISA</span>
                  <span class="pay-badge pay-amex">AMEX</span>
                  <span class="pay-badge pay-paypal">PayPal</span>
                  <span class="pay-badge pay-mg">MoneyGram</span>
                  <span class="pay-badge pay-bank">L/C</span>
                  <span class="pay-badge pay-bank">T/T</span>
                  <span class="pay-badge pay-local">Local Currency</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Tabs: Description / Specifications / FAQ (No fabricated Reviews) -->
        <div class="pdp-card tabs-card" data-testid="pdp-tabs">
          <div class="tabs-nav" role="tablist" aria-label="Product sections">
            <button
              type="button"
              role="tab"
              class="tab-btn"
              :class="{ active: activeTab === 'desc' }"
              :aria-selected="activeTab === 'desc'"
              @click="activeTab = 'desc'"
            >
              Description
            </button>
            <button
              v-if="product.specRows.length"
              type="button"
              role="tab"
              class="tab-btn"
              :class="{ active: activeTab === 'spec' }"
              :aria-selected="activeTab === 'spec'"
              @click="activeTab = 'spec'"
            >
              Specifications
            </button>
            <button
              v-if="product.faq.length"
              type="button"
              role="tab"
              class="tab-btn"
              :class="{ active: activeTab === 'faq' }"
              :aria-selected="activeTab === 'faq'"
              @click="activeTab = 'faq'"
            >
              FAQ
            </button>
          </div>

          <!-- Description Pane -->
          <div class="tab-pane" :class="{ active: activeTab === 'desc' }" data-testid="pdp-description">
            <div v-if="product.descriptionHtml" class="act-block">
              <div class="pdp-rich-html" v-html="product.descriptionHtml" />
            </div>

            <div v-if="product.isForeignBrand" class="act-block disclaimer-box">
              <p><b>[Disclaimer]</b></p>
              <p>
                All product-related data in this section is sourced from publicly available information from the brand
                or other legally disclosed third-party channels for industry reference only. Trademarks belong to their
                respective owners.
              </p>
            </div>

            <div v-if="product.coreAdvantages.length" class="act-block">
              <h3>Core Advantages</h3>
              <div class="feature-grid">
                <div v-for="adv in product.coreAdvantages" :key="adv.label" class="feature-item">
                  <b>{{ adv.label }}</b>
                  <p>{{ adv.value }}</p>
                </div>
              </div>
            </div>

            <div class="act-block">
              <h3>Certified &amp; Trusted</h3>
              <p>
                <template v-if="product.certifications.length">
                  {{ product.certifications.join(' and ') }} certified.
                </template>
                <button v-if="hasAnyDocs" type="button" class="link-docs" @click="scrollToDocs">
                  Test reports and certificates available for download above.
                </button>
                Used in 4,500+ hospitals across Africa, Middle East, Southeast Asia and Latin America.
              </p>
            </div>

            <div v-if="product.leadTime || product.deliveryWays.length || product.warrantyPeriod" class="act-block">
              <h3>Delivery &amp; After-sales</h3>
              <p>
                <template v-if="product.leadTime">Ships in {{ product.leadTime }} days. </template>
                <template v-if="product.deliveryWays.length">
                  {{ product.deliveryWays.join(' / ') }} trade terms supported.
                </template>
                <template v-if="product.warrantyPeriod">
                  {{ product.warrantyPeriod }}-month warranty with video-guided installation, online technical support
                  and spare parts supply.
                </template>
              </p>
            </div>
          </div>

          <!-- Specifications Pane -->
          <div v-if="product.specRows.length" class="tab-pane" :class="{ active: activeTab === 'spec' }" data-testid="pdp-specs">
            <table class="spec-table">
              <tbody>
                <tr v-for="(row, rowIdx) in product.specRows" :key="rowIdx">
                  <template v-for="cell in row" :key="cell.label">
                    <td class="k">{{ cell.label }}</td>
                    <td :colspan="row.length === 1 ? 3 : 1">{{ cell.value }}</td>
                  </template>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- FAQ Pane -->
          <div v-if="product.faq.length" class="tab-pane" :class="{ active: activeTab === 'faq' }" data-testid="pdp-faq">
            <div
              v-for="(item, idx) in product.faq"
              :key="idx"
              class="faq-item"
              :class="{ open: openFaqIndex === idx }"
            >
              <button type="button" class="faq-q" :aria-expanded="openFaqIndex === idx" @click="toggleFaq(idx)">
                <span>{{ item.name }}</span>
                <span aria-hidden="true">{{ openFaqIndex === idx ? '−' : '+' }}</span>
              </button>
              <div class="faq-a">{{ item.text }}</div>
            </div>
          </div>
        </div>

        <!-- Post-hydration Recommendations -->
        <section v-if="recommendations.length" class="pdp-card rec-section" data-testid="pdp-recommendations">
          <div class="rec-head">
            <h2>{{ recommendations[0]?.solutionName || 'Complete Your Hospital — Frequently Purchased Together' }}</h2>
            <a
              v-if="solutionMoreTarget"
              class="rec-more"
              :href="hrefFor(solutionMoreTarget)"
              @click="openTarget($event, solutionMoreTarget)"
            >
              More ›
            </a>
          </div>
          <div class="rec-grid">
            <article v-for="recItem in recommendations" :key="recItem.id" class="rec-card">
              <a
                class="rec-link"
                :href="hrefFor(recommendationTarget(recItem))"
                @click="openTarget($event, recommendationTarget(recItem))"
              >
                <div class="rec-img">
                  <CatalogProductImage :src="recItem.image" :alt="[recItem.name, recItem.model].filter(Boolean).join(' ')" />
                </div>
                <h3>{{ recItem.name }} {{ recItem.model }}</h3>
              </a>
              <p v-if="recItem.activityPrice || recItem.productPrice" class="rec-price notranslate">
                {{ money((recItem.activityPrice ?? recItem.productPrice)!) }}
              </p>
              <a
                v-else
                class="rec-quote"
                :href="hrefFor(recommendationTarget(recItem, true))"
                @click="openTarget($event, recommendationTarget(recItem, true), 'financing')"
              >
                Get Quote
              </a>
            </article>
          </div>
        </section>
      </template>
    </div>

    <!-- Documents Modal (when a document group contains multiple files) -->
    <div v-if="docsDialogType" class="docs-backdrop" role="dialog" aria-modal="true" @click.self="docsDialogType = null">
      <div class="docs-modal">
        <div class="docs-modal-head">
          <h3>{{ docsDialogLabels[docsDialogType] }}</h3>
          <button type="button" class="docs-close" aria-label="Close" @click="docsDialogType = null">×</button>
        </div>
        <ul class="docs-list">
          <li v-for="(doc, i) in activeDocsList" :key="doc.url + ':' + i">
            <a :href="doc.url" target="_blank" rel="noopener noreferrer">⬇ {{ doc.name }}</a>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pdp-page {
  background: #f4f8fb;
  padding: 16px 0 36px;
  color: #171819;
  font-size: 14px;
}

.pdp-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 16px;
  box-sizing: border-box;
}

.pdp-crumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #6b7280;
  margin-bottom: 14px;
}

.pdp-crumbs a {
  color: #4b5563;
}

.pdp-crumbs a:hover,
.crumb-current {
  color: #008016;
}

.pdp-card {
  background: #fff;
  border: 1px solid #e5e5e5;
  border-radius: 8px;
}

.pdp-state {
  padding: 56px 20px;
  text-align: center;
}

.pdp-state h1 {
  font-size: 22px;
  margin: 0 0 10px;
}

.pdp-state p {
  color: #6b7280;
  margin: 0 0 20px;
}

.state-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
}

.btn-primary,
.btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 20px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  background: #008016;
  color: #fff;
  border: 1px solid #008016;
}

.btn-secondary {
  background: #fff;
  color: #008016;
  border: 1px solid #008016;
}

.pdp-hero {
  display: grid;
  grid-template-columns: 460px 1fr;
  gap: 24px;
  padding: 20px;
}

.pdp-hero-media {
  min-width: 0;
}

.pdp-share-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
  font-size: 13px;
  color: #555;
}

.share-action {
  color: #555;
}

.share-action:hover {
  color: #008016;
}

.share-divider {
  width: 1px;
  height: 14px;
  background: #d1d5db;
}

.social-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #1890ff;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.pdp-hero-info {
  min-width: 0;
}

.pdp-hero-info h1 {
  font-size: 20px;
  line-height: 1.4;
  font-weight: 700;
  margin: 0 0 8px;
}

.private-tag {
  display: inline-block;
  margin-left: 6px;
  padding: 2px 8px;
  border-radius: 10px;
  background: #008016;
  color: #fff;
  font-size: 11px;
  vertical-align: middle;
}

.hero-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  color: #6b7280;
  font-size: 12px;
  margin-bottom: 12px;
}

.hero-meta b {
  color: #171819;
}

.meta-divider {
  width: 1px;
  height: 12px;
  background: #e5e5e5;
}

.price-box {
  background: #fff3ef;
  border-radius: 8px;
  padding: 14px 16px;
  margin-bottom: 12px;
}

.price-row {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 12px;
}

.price-now {
  color: #f86339;
  font-size: 30px;
  font-weight: 800;
}

.price-old {
  color: #909399;
  text-decoration: line-through;
  font-size: 14px;
}

.price-save {
  background: #f86339;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 10px;
}

.tier-table {
  margin-top: 10px;
  display: flex;
  border: 1px solid #ffd9cb;
  border-radius: 6px;
  overflow: hidden;
  font-size: 12px;
}

.tier {
  flex: 1;
  text-align: center;
  padding: 6px 4px;
  background: #fff;
}

.tier + .tier {
  border-left: 1px solid #ffd9cb;
}

.tier b {
  display: block;
  color: #f86339;
  font-size: 13px;
}

.tier span {
  color: #909399;
}

.trust-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}

.trust-item {
  display: inline-flex;
  align-items: center;
  background: #e8f5e9;
  color: #006b12;
  border: 1px solid #c8e6c9;
  padding: 5px 10px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
}

.key-attrs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 20px;
  font-size: 13px;
  margin: 10px 0;
  color: #4b5563;
}

.key-attrs b {
  color: #171819;
  font-weight: 600;
}

.docs-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 12px 0;
}

.doc-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #008016;
  color: #008016;
  background: #fff;
  padding: 7px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.doc-btn:hover {
  background: #e8f5e9;
}

.options-preview {
  margin: 12px 0;
  padding: 12px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  background: #fafbfc;
  font-size: 13px;
}

.option-row {
  margin-bottom: 6px;
  line-height: 1.45;
}

.option-label {
  font-weight: 600;
  margin-right: 8px;
}

.option-values {
  color: #4b5563;
}

.option-handoff-link {
  display: inline-block;
  margin-top: 4px;
  color: #008016;
  font-weight: 600;
  font-size: 12px;
}

.foreign-brand-box {
  margin-top: 16px;
}

.foreign-tips {
  margin: 0 0 16px;
  padding-left: 18px;
  color: #374151;
  line-height: 1.7;
}

.consult-card {
  background: #f0f9f0;
  border: 1px solid #81c784;
  border-radius: 10px;
  padding: 20px;
}

.consult-title {
  font-size: 18px;
  font-weight: 700;
  color: #2e7d32;
  margin-bottom: 8px;
}

.consult-desc {
  font-size: 14px;
  color: #4b5563;
  margin: 0 0 14px;
  line-height: 1.5;
}

.consult-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 28px;
  border-radius: 8px;
  background: #008016;
  color: #fff;
  font-size: 16px;
  font-weight: 700;
}

.cta-row {
  display: flex;
  gap: 12px;
  margin-top: 14px;
}

.cta-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  border-radius: 6px;
  font-size: 15px;
  font-weight: 700;
  padding: 13px 10px;
  color: #fff;
}

.cta-quote {
  background: #008016;
}

.cta-quote:hover {
  background: #006b12;
}

.cta-cart {
  background: #f86339;
}

.cta-cart:hover {
  background: #e4532c;
}

.cta-wa {
  flex: 0 0 56px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 6px;
  background: #25d366;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
}

.cta-note {
  margin: 8px 0 0;
  color: #6b7280;
  font-size: 12px;
}

.delivery-box {
  margin-top: 12px;
  background: #e8f5e9;
  border: 1px solid #c8e6c9;
  border-radius: 8px;
  padding: 10px 14px;
}

.delivery-main {
  color: #006b12;
  font-weight: 700;
  font-size: 13px;
}

.delivery-sub {
  margin-top: 5px;
  font-size: 12px;
  color: #4b5563;
}

.payment-box {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #c8e6c9;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.payment-label {
  font-size: 12px;
  font-weight: 700;
  color: #006b12;
}

.payment-list {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pay-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 6px;
  background: #fff;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 800;
  color: #333;
}

.pay-visa {
  color: #1a1f71;
  font-style: italic;
}

.pay-amex {
  color: #fff;
  background: #2e77bc;
  border-color: #2e77bc;
}

.pay-paypal {
  color: #003087;
  font-style: italic;
}

.pay-mg {
  color: #e1251b;
}

.pay-bank {
  color: #1f3a5f;
}

.pay-local {
  color: #fff;
  background: #008016;
  border-color: #008016;
}

.tabs-card {
  margin-top: 16px;
}

.tabs-nav {
  display: flex;
  border-bottom: 1px solid #e5e5e5;
  padding: 0 20px;
  gap: 4px;
  overflow-x: auto;
}

.tab-btn {
  padding: 14px 18px;
  font-size: 15px;
  font-weight: 600;
  color: #4b5563;
  background: none;
  border: 0;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  white-space: nowrap;
}

.tab-btn.active {
  color: #008016;
  border-bottom-color: #008016;
}

.tab-pane {
  display: none;
  padding: 24px 20px;
}

.tab-pane.active {
  display: block;
}

.act-block {
  margin-bottom: 24px;
}

.act-block:last-child {
  margin-bottom: 0;
}

.act-block h3 {
  font-size: 17px;
  margin: 0 0 8px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.act-block h3::before {
  content: '';
  width: 4px;
  height: 16px;
  background: #008016;
  border-radius: 2px;
}

.act-block p {
  color: #4b5563;
  line-height: 1.65;
}

.link-docs {
  border: 0;
  background: none;
  padding: 0 4px 0 0;
  color: #008016;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.pdp-rich-html {
  line-height: 1.7;
  color: #374151;
  overflow-wrap: anywhere;
}

.pdp-rich-html :deep(img) {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 12px auto;
}

.pdp-rich-html :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 12px 0;
}

.pdp-rich-html :deep(td),
.pdp-rich-html :deep(th) {
  border: 1px solid #e5e7eb;
  padding: 8px 10px;
}

.disclaimer-box {
  padding: 12px 14px;
  background: #f9fafb;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  font-size: 12px;
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 10px;
}

.feature-item {
  border: 1px solid #e5e5e5;
  border-radius: 8px;
  padding: 14px;
  background: #fff;
}

.feature-item b {
  display: block;
  margin-bottom: 4px;
  font-size: 14px;
}

.feature-item p {
  font-size: 12px;
  margin: 0;
}

.spec-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.spec-table td {
  border: 1px solid #e5e5e5;
  padding: 9px 14px;
}

.spec-table td.k {
  background: #fafbfc;
  color: #4b5563;
  width: 180px;
  font-weight: 600;
}

.faq-item {
  border: 1px solid #e5e5e5;
  border-radius: 8px;
  margin-bottom: 10px;
  background: #fff;
}

.faq-item.open {
  border-color: #008016;
}

.faq-q {
  width: 100%;
  padding: 13px 16px;
  font-weight: 600;
  font-size: 14px;
  text-align: left;
  background: transparent;
  border: 0;
  color: #171819;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.faq-a {
  display: none;
  padding: 0 16px 14px;
  color: #4b5563;
  font-size: 13px;
  line-height: 1.6;
}

.faq-item.open .faq-a {
  display: block;
}

.rec-section {
  margin-top: 16px;
  padding: 20px;
}

.rec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.rec-head h2 {
  font-size: 18px;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.rec-head h2::before {
  content: '';
  width: 4px;
  height: 18px;
  background: #008016;
  border-radius: 2px;
}

.rec-more {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: #008016;
  background: rgba(0, 128, 22, 0.08);
  border: 1px solid rgba(0, 128, 22, 0.25);
  white-space: nowrap;
}

.rec-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.rec-card {
  border: 1px solid #eee;
  border-radius: 6px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.rec-link {
  display: block;
  flex: 1;
}

.rec-img {
  aspect-ratio: 1;
  background: #fff;
  overflow: hidden;
}

.rec-card h3 {
  font-size: 14px;
  line-height: 1.4;
  margin: 8px 0 4px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.rec-price {
  color: #f86339;
  font-size: 17px;
  font-weight: 700;
  margin: 6px 0 0;
}

.rec-quote {
  color: #008016;
  font-weight: 600;
  font-size: 13px;
  margin-top: 6px;
}

.docs-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.docs-modal {
  width: 100%;
  max-width: 380px;
  background: #fff;
  border-radius: 8px;
  padding: 18px 20px;
}

.docs-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.docs-modal-head h3 {
  margin: 0;
  font-size: 16px;
}

.docs-close {
  border: 0;
  background: transparent;
  font-size: 22px;
  cursor: pointer;
  color: #6b7280;
}

.docs-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.docs-list a {
  display: block;
  padding: 8px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  color: #008016;
  font-weight: 600;
}

@media (max-width: 1100px) {
  .pdp-hero {
    grid-template-columns: 360px 1fr;
    gap: 16px;
    padding: 14px;
  }
}

@media (max-width: 900px) {
  .pdp-hero {
    grid-template-columns: 1fr;
    padding: 14px;
  }

  .feature-grid {
    grid-template-columns: 1fr;
  }

  .rec-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 750px) {
  .pdp-container {
    padding: 0 10px;
  }

  .pdp-hero-info h1 {
    font-size: 17px;
  }

  .price-now {
    font-size: 24px;
  }

  .key-attrs {
    grid-template-columns: 1fr;
  }

  .cta-row {
    flex-direction: column;
  }

  .cta-wa {
    flex: none;
    height: 44px;
  }

  .tabs-nav {
    padding: 0 8px;
  }

  .tab-pane {
    padding: 16px 12px;
  }

  .spec-table tr {
    display: block;
    margin-bottom: 8px;
    border: 1px solid #e5e5e5;
    border-radius: 6px;
    overflow: hidden;
  }

  .spec-table td {
    display: block;
    width: 100% !important;
    border: 0;
    border-bottom: 1px solid #e5e5e5;
    padding: 8px 12px;
  }

  .spec-table td:last-child {
    border-bottom: 0;
  }

  .spec-table td.k {
    background: #e8f5e9;
    font-weight: 700;
  }
}
</style>
