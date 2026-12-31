import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNuxtApp } from '#app'
import { useSite } from '~/composables/useSite'
import { useDevice } from '~/composables/useDevice'
import { useAppStore } from '~/stores/app'
import { createHomeContentGeneration } from '~/utils/home-content-generation'
import {
  fetchHomeActivity, fetchHomeBrands, fetchHomeCertificates, fetchHomeNews,
  fetchHomeRecommendations, fetchHomeSolutions, homeActivityIds, homeNewsIds, homeRecommendationPageSize,
  type HomeActivity, type HomeBrand, type HomeCertificate, type HomeContentScope,
  type HomeNews, type HomeProduct, type HomeSolution,
} from '~/api/shop/home-content'

export function useHomeContent() {
  const { $api } = useNuxtApp()
  const { site } = useSite()
  const { isPc } = useDevice()
  const store = useAppStore()
  const scope = computed<HomeContentScope>(() => ({
    siteId: site.value.siteId === 1 ? 1 : 0,
    device: isPc.value ? 'pc' : 'mobile',
  }))
  const scopeKey = computed(() => `${scope.value.siteId}:${scope.value.device}`)
  const categories = computed(() => {
    if (store.articleCategoryLoadedForSite !== site.value.siteCode) return []
    const ids = homeNewsIds(scope.value.device)
    return [...store.articleCategoryList].reverse().filter(item => ids.includes(String(item.id)))
  })
  const generation = createHomeContentGeneration()
  const paging = createHomeContentGeneration()
  const newsGeneration = createHomeContentGeneration()
  const activities = ref<Record<number, HomeActivity>>({})
  const solutions = ref<HomeSolution[]>([])
  const brands = ref<HomeBrand[]>([])
  const news = ref<Record<string, HomeNews[]>>({})
  const support = ref<HomeCertificate[]>([])
  const certificates = ref<HomeCertificate[]>([])
  const recommendations = ref<HomeProduct[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(homeRecommendationPageSize(scope.value.device))
  const failedPageSize = ref(pageSize.value)
  const loadingPage = ref(false)
  const recommendationFailed = ref(false)
  const failedPage = ref(1)
  const mounted = ref(false)

  // Never await below-fold requests in Nuxt setup. Every section publishes independently.
  function loadContent() {
    const target = { ...scope.value }
    const request = generation.start()
    paging.stop()
    activities.value = {}; solutions.value = []; brands.value = []
    support.value = []; certificates.value = []; recommendations.value = []
    page.value = 1; total.value = 0
    pageSize.value = homeRecommendationPageSize(target.device)
    failedPageSize.value = pageSize.value
    loadingPage.value = false; recommendationFailed.value = false
    failedPage.value = 1
    const publish = <T>(promise: Promise<T>, set: (data: T) => void) => {
      void promise.then(data => { if (request.current()) set(data) }).catch(() => {
        // An unavailable section does not hide successfully loaded siblings.
      })
    }
    for (const id of homeActivityIds(target.siteId)) {
      publish(fetchHomeActivity($api, target, id, request.signal), data => { activities.value[id] = data })
    }
    publish(fetchHomeSolutions($api, request.signal), data => { solutions.value = data })
    publish(fetchHomeBrands($api, target, request.signal), data => { brands.value = data })
    publish(fetchHomeCertificates($api, 'index_join_sp', request.signal), data => { support.value = data })
    publish(fetchHomeCertificates($api, 'index_join', request.signal), data => { certificates.value = data })
    void loadPage(1)
  }

  async function loadPage(next: number, requestedSize = pageSize.value) {
    if (!mounted.value || loadingPage.value || next < 1) return
    const target = { ...scope.value }
    const request = paging.start()
    loadingPage.value = true
    recommendationFailed.value = false
    try {
      const result = await fetchHomeRecommendations($api, target, next, request.signal, requestedSize)
      if (!request.current()) return
      const append = target.device === 'mobile' && next > 1
      const newItems = append ? result.items.filter(item => !recommendations.value.some(old => old.id === item.id)) : result.items
      recommendations.value = append ? [...recommendations.value, ...newItems] : newItems
      // Avoid an endless load-more loop if a stale total accompanies an empty/duplicate page.
      total.value = append && !newItems.length ? recommendations.value.length : result.total
      page.value = next
      pageSize.value = requestedSize
    } catch {
      if (request.current()) { recommendationFailed.value = true; failedPage.value = next; failedPageSize.value = requestedSize }
    } finally {
      if (request.current()) loadingPage.value = false
    }
  }

  function loadNews() {
    const target = { ...scope.value }
    const request = newsGeneration.start()
    news.value = {}
    for (const category of categories.value) {
      const id = String(category.id)
      void fetchHomeNews($api, target, id, request.signal).then(data => {
        if (request.current()) news.value[id] = data
      }).catch(() => {})
    }
  }
  // Synchronous reset means the previous site's cards are not rendered even for one frame.
  watch(scopeKey, () => { if (mounted.value) loadContent() }, { flush: 'sync' })
  watch(() => `${scopeKey.value}:${categories.value.map(item => item.id).join(',')}`, () => {
    if (mounted.value) loadNews()
  }, { flush: 'sync' })
  onMounted(() => { mounted.value = true; loadContent(); loadNews() })
  onBeforeUnmount(() => { mounted.value = false; generation.stop(); paging.stop(); newsGeneration.stop() })
  return {
    scope, categories, activities, solutions, brands, news, support, certificates,
    recommendations, total, page, pageSize, loadingPage, recommendationFailed, failedPage, failedPageSize, loadPage,
  }
}
