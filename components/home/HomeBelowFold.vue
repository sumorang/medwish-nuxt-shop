<template>
  <div class="home-lower" :class="{ 'lower-mobile': !isPc }" data-testid="home-below-fold">
    <!-- Legacy order: Mexico stock is above solutions; main stock follows brands. -->
    <HomeActivitySection v-if="isMx" :activity="activities[19]" :is-pc="isPc"
      @open-section="openActivity" @open-product="openProduct" @quotation="quotation" />

    <section v-if="solutions.length" class="solutions" data-testid="home-solutions">
      <HomeSectionHeading title="Hospital Solution" description="Served global 4500+ hospitals and medical institutions" hide-more-mobile @open="go('/solution')" />
      <div class="solution-grid">
        <button v-for="item in solutions" :key="item.id" type="button" class="solution-card" @click="openSolution(item)">
          <div class="solution-picture">
            <HomeContentImage :src="item.image" :alt="item.name" />
            <div v-if="isPc" class="solution-copy">
              <h3>{{ item.name }}</h3><p v-for="(category, index) in item.categories" :key="index">{{ category }}</p>
            </div>
          </div>
          <div v-if="isPc" class="solution-products">
            <div v-for="product in item.products" :key="product.id" class="solution-product">
              <div class="solution-product-image"><HomeContentImage :src="product.image" :alt="product.name" /></div>
              <span>{{ product.name }} {{ product.model }}</span>
            </div>
          </div>
          <span v-else class="solution-mobile-name">{{ item.name }}</span>
        </button>
      </div>
    </section>
    <div class="hospital-ticker" aria-live="off">{{ hospitals[hospitalIndex] }}</div>

    <section v-if="brands.length" class="brands" data-testid="home-brands">
      <HomeSectionHeading title="Brand Zone" description="HIGH-QUALITY COOPERATION" variant="brand" compact @open="go('/brand')" />
      <div class="brand-grid">
        <button v-for="brand in brands" :key="brand.id" type="button" :aria-label="brand.name" @click="go('/product', { pageFlag: 'brand', brandId: brand.id, brandname: brand.name })">
          <HomeContentImage :src="brand.image" :alt="brand.name" />
        </button>
      </div>
    </section>

    <HomeActivitySection v-if="!isMx" :activity="activities[1]" :is-pc="isPc" @open-section="openActivity" @open-product="openProduct" @quotation="quotation" />
    <div v-if="!isMx && (activities[2]?.products.length || activities[3]?.products.length)" class="certified-activities">
      <HomeActivitySection v-for="id in [2,3]" :key="id" :activity="activities[id]" :is-pc="isPc" compact @open-section="openActivity" @open-product="openProduct" @quotation="quotation" />
    </div>
    <HomeActivitySection :activity="activities[15]" :is-pc="isPc" @open-section="openActivity" @open-product="openProduct" @quotation="quotation" />

    <template v-if="!isPc">
      <section v-for="category in categories" :key="category.id" class="news" :data-testid="'home-news-' + category.id">
        <HomeSectionHeading :title="category.label" compact @open="goNewsCategory(category)" />
        <div class="news-grid">
          <button v-for="article in news[String(category.id)] || []" :key="article.id" type="button" class="news-card" @click="openNews(article)">
            <div class="news-image"><HomeContentImage :src="article.image" :alt="article.title" /></div><span>{{ article.title }}</span>
          </button>
        </div>
      </section>
      <HomePartnerSection :support="support" :certificates="certificates" :is-pc="isPc" @follow="followLink" />
      <div class="supplier"><div><h3>SUPPLIER ONBOARDING</h3><p>Connect Directly With High-Intent Buyers, Access Exclusive Procurement Leads,<br>And Grow Your Sales Channels Through Our Trusted Network.</p></div><button type="button" @click="openSupplier">Apply Now <span class="supplier-arrow" aria-hidden="true">›</span></button></div>
    </template>

    <section class="recommendations" data-testid="home-recommendations">
      <HomeSectionHeading title="Products Recommendation" hide-more-mobile @open="go('/product', { pageFlag: 'allproduct' })" />
      <div v-if="recommendations.length" class="recommendation-grid">
        <article v-for="product in recommendations" :key="product.id" class="recommendation-card">
          <button class="product-image" type="button" :aria-label="product.name + ' ' + product.model" @click="openProduct(product)">
            <HomeContentImage :src="product.image" :alt="product.name + ' ' + product.model" />
            <span v-if="product.isPrivate" class="private-badge">private</span>
          </button>
          <button type="button" class="product-name" @click="openProduct(product)">{{ product.name }} {{ product.model }}</button>
          <div v-if="product.productPrice !== null" class="product-prices notranslate">
            <strong>{{ money(product.activityPrice ?? product.productPrice) }}</strong>
            <del v-if="!['17','18'].includes(product.activityId)">{{ money(product.productPrice) }}</del>
          </div>
          <button v-else type="button" class="quotation" @click="quotation(product)">Get Quotation</button>
        </article>
      </div>
      <div v-if="loadingPage" role="status" class="page-message">Loading...</div>
      <button v-else-if="recommendationFailed" type="button" class="page-message retry" @click="loadPage(failedPage, failedPageSize)">Try again</button>
      <div v-if="isPc && total > 0" class="recommendation-pagination" aria-label="Product pagination">
        <span class="pagination-total">Total {{ total }}</span>
        <select aria-label="Products per page" :value="pageSize" :disabled="loadingPage" @change="changePageSize">
          <option v-for="size in HOME_PC_PAGE_SIZES" :key="size" :value="size">{{ size }}/page</option>
        </select>
        <button type="button" aria-label="Previous page" :disabled="page === 1 || loadingPage" @click="loadPage(page - 1)">‹</button>
        <template v-for="(number, index) in pageNumbers" :key="index">
          <span v-if="number === null" class="page-ellipsis">…</span>
          <button v-else type="button" :aria-label="'Page ' + number" :aria-current="number === page ? 'page' : undefined" :disabled="loadingPage" @click="number !== page && loadPage(number)">{{ number }}</button>
        </template>
        <button type="button" aria-label="Next page" :disabled="page >= pageCount || loadingPage" @click="loadPage(page + 1)">›</button>
        <label class="pagination-jump">Go to <input v-model="jumpPage" type="number" min="1" :max="pageCount" aria-label="Go to page" :disabled="loadingPage" @keydown.enter.prevent="goToPage" @change="goToPage" /> </label>
      </div>
      <button v-if="!isPc && recommendations.length && recommendations.length < total && !loadingPage && !recommendationFailed" ref="loadMoreButton" type="button" class="load-more" @click="loadPage(page + 1)">Load more</button>
    </section>

    <template v-if="isPc">
      <section v-for="category in categories" :key="category.id" class="news" :data-testid="'home-news-' + category.id">
        <HomeSectionHeading :title="category.label" @open="goNewsCategory(category)" />
        <div class="news-grid" :class="{ 'featured-news': String(category.id) === '1' }">
          <button v-for="article in news[String(category.id)] || []" :key="article.id" type="button" class="news-card" @click="openNews(article)">
            <div class="news-image"><HomeContentImage :src="article.image" :alt="article.title" /></div><span>{{ article.title }}</span>
          </button>
        </div>
      </section>
      <HomePartnerSection :support="support" :certificates="certificates" :is-pc="isPc" @follow="followLink" />
      <div class="supplier"><div><h3>SUPPLIER ONBOARDING</h3><p>Connect Directly With High-Intent Buyers, Access Exclusive Procurement Leads,<br>And Grow Your Sales Channels Through Our Trusted Network.</p></div><button type="button" @click="openSupplier">Apply Now <span class="supplier-arrow" aria-hidden="true">›</span></button></div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { navigateTo } from '#app'
import HomeActivitySection from './HomeActivitySection.vue'
import HomeContentImage from './HomeContentImage.vue'
import HomeSectionHeading from './HomeSectionHeading.vue'
import HomePartnerSection from './HomePartnerSection.vue'
import { useHomeContent } from '~/composables/useHomeContent'
import { useShopNavigation } from '~/composables/useShopNavigation'
import { useSitePath } from '~/composables/useSitePath'
import { useSite } from '~/composables/useSite'
import { useAppStore } from '~/stores/app'
import { formatPrice } from '~/utils/price'
import { slugifyCategoryLabel } from '~/utils/shop-navigation'
import { resolveHomeLinkTarget } from '~/utils/home-link'
import { HOME_PC_PAGE_SIZES, homeActivityTarget, type HomeActivity, type HomeProduct, type HomeSolution, type HomeNews } from '~/api/shop/home-content'
import type { SiteCode } from '~/types'
import type { DeferredFeatureKey } from '~/types/shop'

const { scope, categories, activities, solutions, brands, news, support, certificates, recommendations, total, page, pageSize, loadingPage, recommendationFailed, failedPage, failedPageSize, loadPage } = useHomeContent()
const isPc = computed(() => scope.value.device === 'pc')
const isMx = computed(() => scope.value.siteId === 1)
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const pageNumbers = computed<(number | null)[]>(() => {
  const count = pageCount.value
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  if (page.value <= 4) return [1, 2, 3, 4, 5, null, count]
  if (page.value >= count - 3) return [1, null, count - 4, count - 3, count - 2, count - 1, count]
  return [1, null, page.value - 1, page.value, page.value + 1, null, count]
})
const jumpPage = ref<string | number>(1)
watch([page, pageSize, scope], () => { jumpPage.value = page.value })
function goToPage() {
  const number = Number(jumpPage.value)
  if (!Number.isInteger(number) || number < 1 || number > pageCount.value) { jumpPage.value = page.value; return }
  if (number !== page.value && !loadingPage.value) void loadPage(number)
}
function changePageSize(event: Event) {
  const select = event.target as HTMLSelectElement
  const size = Number(select.value)
  // Keep the last successful page size selected if the request fails.
  select.value = String(pageSize.value)
  if (size !== pageSize.value && HOME_PC_PAGE_SIZES.some(value => value === size)) void loadPage(1, size)
}
const store = useAppStore()
const { site, requestContext } = useSite()
const { sitePath } = useSitePath()
const { navigateOrDefer, goNewsCategory, openExternal, catalogRouting } = useShopNavigation()
const money = (cents: number) => formatPrice(cents, store.currency, store.currencyRateObj)
const go = (path: string, query?: Record<string, string>, feature: DeferredFeatureKey = 'category') => navigateOrDefer({ path, query }, feature)
function openActivity(activity: HomeActivity) {
  const target = homeActivityTarget(activity)
  return navigateOrDefer(target, 'category')
}
function openSolution(item: HomeSolution) {
  return isPc.value
    ? go('/product', { pageFlag: 'solution', id: item.id, titleName: item.name, solutionFlag: '1' })
    : go('/product-solution', { id: item.id, titleName: item.name, solutionFlag: '1' })
}
function openProduct(product: HomeProduct) {
  if (product.langCode) {
    const chain = store.navLoadedForSite === site.value.siteCode
      ? store.navTreeObjId[product.productTypes]?.crumbsArr ?? []
      : []
    const parts = [...chain.map(id => store.navTreeObjId[String(id)]?.langCode ?? ''), product.langCode].map(slugifyCategoryLabel).filter(Boolean)
    if (parts.length) return navigateOrDefer({ path: '/' + parts.join('/') }, 'category', true)
  }
  return go('/product-detail', { id: product.id })
}
function quotation(product: HomeProduct) {
  return go('/product-detail', { id: product.id, action: 'quotation' }, 'financing')
}
function followLink(url: string) {
  const resolved = resolveHomeLinkTarget(url, {
    siteCode: site.value.siteCode as SiteCode,
    requestBasePath: requestContext.value?.requestBasePath ?? '',
    requestHost: requestContext.value?.requestHost,
    catalog: catalogRouting?.value,
    sitePath, defaultDeferredFeature: 'article',
  })
  if (resolved.kind === 'external') openExternal(resolved.href)
  else if (resolved.kind === 'internal') void navigateTo(resolved.to)
  else if (resolved.kind === 'deferred') void navigateOrDefer({ path: resolved.path, query: resolved.query, rawSuffix: resolved.rawSuffix }, resolved.feature)
}
function openNews(article: HomeNews) {
  if (article.webUrl) return followLink(article.webUrl)
  if (article.langCode) return navigateOrDefer({ path: '/blog/' + slugifyCategoryLabel(article.langCode) }, 'article', true)
  return go('/blog-detail', { id: article.id }, 'article')
}
// Supplier portal is a distinct existing application rather than an unmigrated shop route.
const openSupplier = () => openExternal('https://www.medwish.com/gys/login')
// The rotating customer list is the existing legacy display, not fabricated transactions.
const hospitals = [
  'Kluaynamthai hospitak', 'Samrong General Hospital', 'Skyline Hospital', 'Hong Ngoc Group',
  'Harare Central Hospital', 'AL-ISLAM Specialist Hospital', 'Irbid Islamic hospital',
  'Khema International Polyclinic', 'Almana general Hospitals', 'CMH Hospital', 'Rahath Anwer Hospital',
  'evangelsimos Hospital', 'Benh Vien Phu San', 'Alexia hospital', 'Cormed hospital',
  'MHS Massana Hospital', "ILOILO DOCTORS' HOSPITAL, INC", 'Kairuki Hospital',
  'SKS Hospital India Private Limited', 'Saint Yared General Hospital', 'Omar Hospital',
  'Yeboah Hospital', 'IUM university',
]
const hospitalIndex = ref(0)
const loadMoreButton = ref<HTMLElement | null>(null)
let loadObserver: IntersectionObserver | undefined
watch(loadMoreButton, (element, previous) => {
  if (previous) loadObserver?.unobserve(previous)
  if (element && typeof IntersectionObserver !== 'undefined') {
    loadObserver ??= new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadPage(page.value + 1)
    })
    loadObserver.observe(element)
  }
}, { flush: 'post' })
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { hospitalIndex.value = (hospitalIndex.value + 1) % hospitals.length }, 3000) })
onBeforeUnmount(() => { if (timer) clearInterval(timer); loadObserver?.disconnect() })
</script>

<style scoped>
.home-lower { width: 1370px; max-width: 100%; margin: auto; padding-top: 24px; background: #fff; box-sizing: border-box; color: #222; }
.home-lower button { font-family: inherit; }
.solution-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 20px; }
.solution-card { text-align: left; border: 0; border-radius: 4px; box-shadow: 0 0 10px #0000001a; padding: 0; background: white; overflow: hidden; cursor: pointer; }
.solution-picture { position: relative; height: 200px; overflow: hidden; background: #eee; }
.solution-picture :deep(img) { object-fit: cover; transition: transform .3s; }
.solution-card:hover .solution-picture :deep(img) { transform: scale(1.06); }
.solution-copy { position: absolute; inset: 0; padding: 35px 28px 0; background: linear-gradient(270deg,rgba(0,128,22,.03),rgba(0,128,22,.77)); color: white; font-size: 12px; line-height: 1.7; }
.solution-copy h3 { font-size: 20px; line-height: 1.1; margin: 0 0 20px; font-weight: 700; }
.solution-copy p { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; margin: 0; }
.solution-products { display: flex; justify-content: center; height: 152px; padding: 18px 4px 0; box-sizing: border-box; }
.solution-product { width: 32%; min-width: 0; text-align: center; color: #008016; font-size: 12px; line-height: 14px; }
.solution-product-image { width: 72px; max-width: 90%; aspect-ratio: 1; margin: 0 auto 12px; border: 1px solid #ccc; border-radius: 50%; overflow: hidden; }
.solution-product span, .product-name, .news-card span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.hospital-ticker { padding: 10px 0; font-size: 14px; line-height: 1.5; }
.brands { padding: 0 0 24px; background: transparent; }
.brand-grid { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); column-gap: 10px; align-items: center; }
.brand-grid button { display: block; width: 100%; min-width: 0; border: 0; background: transparent; height: auto; margin-top: 10px; padding: 0 0 3px; cursor: pointer; }
.brand-grid button :deep(img) { width: 100%; height: auto; aspect-ratio: auto 5 / 3; }
.brand-grid button :deep(.home-image-fallback) { height: auto; aspect-ratio: 5 / 3; }
.certified-activities { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; }
.recommendations { background: linear-gradient(180deg,rgba(120,192,113,.3),rgba(120,192,113,0)); padding: 15px 7px 34px; }
.recommendation-grid { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 12px; padding: 10px 6px; }
.recommendation-card { min-width: 0; background: white; overflow: hidden; border-radius: 3px; box-shadow: 0 0 6px #00000014; padding-bottom: 8px; }
.product-image { position: relative; background: #fff; display: block; border: 0; width: 100%; height: 321px; cursor: pointer; padding: 6px; }
.private-badge { position: absolute; right: 4px; top: 6px; border-radius: 14px; background: #008016; color: white; padding: 4px 8px; font-size: 12px; }
.product-name { font-size: 16px; line-height: 20px; min-height: 40px; width: 100%; border: 0; text-align: left; background: white; cursor: pointer; padding: 3px 10px; }
.product-prices { display: flex; flex-direction: column; padding: 5px 10px; }
.product-prices strong { color: #f86339; font-size: 20px; font-weight: 700; }
.product-prices del { color: #999; font-size: 12px; }
.quotation { background: #008016; color: #fff; border: 0; width: calc(100% - 20px); margin: 6px 10px; padding: 7px 2px; border-radius: 15px; cursor: pointer; }
.page-message, .load-more { display: block; margin: 10px auto; border: 0; color: #555; background: none; text-align: center; }
.retry, .load-more { color: #008016; cursor: pointer; }
.recommendation-pagination { display: flex; align-items: center; justify-content: center; gap: 2px 0; flex-wrap: wrap; margin-top: 10px; font-size: 16px; color: #000; }
.recommendation-pagination button { box-sizing: border-box; background: #fff; border: 1px solid #ddd; border-radius: 8px; min-width: 40px; height: 40px; margin: 0 8px; padding: 0 8px; cursor: pointer; color: #000; font-size: inherit; font-weight: 700; }
.recommendation-pagination button[aria-label="Previous page"], .recommendation-pagination button[aria-label="Next page"] { background: #f5f7fa; }
.recommendation-pagination button[aria-current="page"] { background: #ddd; color: #000; }
.recommendation-pagination button:not(:disabled):not([aria-current="page"]):hover { color: #008016; }
.recommendation-pagination select, .pagination-jump input { border: 1px solid #dcdfe6; border-radius: 4px; height: 40px; padding: 0 8px; box-sizing: border-box; background: #fff; color: #606266; font: inherit; }
.pagination-total { margin-right: 16px; }
.recommendation-pagination select { width: 128px; height: 42px; margin-right: 8px; }
.pagination-jump { display: flex; align-items: center; margin-left: 8px; white-space: nowrap; }
.pagination-jump input { width: 84px; text-align: center; margin-left: 8px; }
.pagination-jump input::-webkit-inner-spin-button, .pagination-jump input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.pagination-jump input { appearance: textfield; }
.recommendation-pagination button:disabled { color: #a8abb2; cursor: default; }
.news { background: rgba(0,128,22,.03); border-radius: 4px; margin-bottom: 44px; overflow: hidden; }
.news-grid { display: grid; gap: 12px 36px; padding: 0 18px 16px; grid-template-columns: repeat(4,minmax(0,1fr)); }
.news-card { min-width: 0; padding: 0; border: 0; background: transparent; text-align: left; color: #008016; cursor: pointer; }
.news-image { height: 155px; background: white; }
.news-image :deep(img) { object-fit: cover; }
.news-card span { padding: 16px 0; font-size: 16px; line-height: 1.2; }
.featured-news { grid-auto-rows: auto; max-height: 484px; overflow: hidden; }
.featured-news .news-card:first-child { grid-column: span 2; grid-row: span 2; }
.featured-news .news-card:first-child .news-image { height: 397px; }
.supplier { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding: 30px 30px 30px 50px; margin: 0 0 50px; background: #e8f5e9; border-radius: 4px; }
.supplier h3 { font-size: 16px; margin: 0 0 4px; }
.supplier p { color: #424242; font-size: 14px; line-height: 1.5; margin: 0; }
.supplier button { display: flex; align-items: center; gap: 8px; background: #2e7d32; color: #fff; border: none; border-radius: 20px; padding: 10px 30px; font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif; font-size: 14px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.supplier-arrow { display: inline-block; width: 16px; font-size: 16px; line-height: 1; text-align: center; }
@media (max-width: 1580px) {
  .home-lower { width: 87%; }
  .product-image { height: 3.9rem; }
}
@media (max-width: 1200px) {
  .solution-product:nth-child(3) { display: none; }
  .solution-product { width: 48%; }
  .solution-copy { padding: 20px 12px 0; }
}
@media (max-width: 750px) {
  .home-lower { width: 100%; padding: .21rem .14rem 0; }
  .solutions { background: rgba(0,128,22,.03); border-radius: 8px; padding: .1rem .08rem .21rem; }
  .solution-grid { gap: .12rem; }
  .solution-card { text-align: center; background: transparent; box-shadow: none; }
  .solution-picture { width: 1.32rem; max-width: 100%; height: 1.32rem; border-radius: 50%; margin: .12rem auto .14rem; box-shadow: 0 0 3px #0003; }
  .solution-mobile-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: .21rem; line-height: 1.1; min-height: .48rem; color: #222; }
  .hospital-ticker { font-size: .24rem; padding: .2rem 0; }
  .brand-grid { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .certified-activities { gap: .12rem; }
  .recommendations { padding: .12rem 0 .24rem; }
  .recommendation-grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: .12rem; padding: .1rem 0; }
  .product-image { height: 3.42rem; }
  .product-name { font-size: .26rem; line-height: .34rem; min-height: .68rem; padding: .06rem .12rem; }
  .product-prices { padding: .1rem .12rem; }
  .product-prices strong { font-size: .32rem; }
  .product-prices del { font-size: .24rem; }
  .quotation { font-size: .24rem; padding: .12rem .05rem; }
  .news { margin-bottom: .21rem; background: transparent; }
  .news-grid { display: flex; gap: .14rem; overflow: auto; padding: 0; scrollbar-width: none; }
  .news-card { flex: 0 0 4.4rem; }
  .news-image { height: 2.6rem; }
  .news-card span { font-size: .26rem; padding: .12rem 0; }
  .supplier { flex-direction: column; align-items: flex-start; padding: 20px; margin: 0 -.14rem; gap: 12px; }
  .supplier h3 { font-size: 16px; }
  .supplier p { font-size: 14px; }
  .supplier button { font-size: 14px; padding: 10px 30px; width: auto; max-width: 100%; }
}
</style>
