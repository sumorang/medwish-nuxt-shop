<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { navigateTo } from '#app'
import type { SiteCode } from '~/types'
import type { HomeBannerItem, HomeSectionFetchStatus } from '~/types/home'
import { useShopNavigation } from '~/composables/useShopNavigation'
import { useSite } from '~/composables/useSite'
import { useSitePath } from '~/composables/useSitePath'
import { resolveHomeLinkTarget, type ResolvedHomeLink } from '~/utils/home-link'

const props = defineProps<{
  banners: readonly HomeBannerItem[]
  status: HomeSectionFetchStatus
  siteCode: SiteCode
  isPc: boolean
}>()

const { navigateOrDefer, openExternal, openSiteEntry, catalogRouting } = useShopNavigation()
const { site, requestContext } = useSite()
const { sitePath } = useSitePath()

const activeIndex = ref(0)
const isPaused = ref(false)
// 以“id::imgUrl”作为素材身份键：同 ID 换新图自动恢复，同一坏图不无限重试，旧图迟到失败不影响新图
const brokenMaterialKeys = ref<Record<string, boolean>>({})
const slideImgRefs = ref<Array<HTMLImageElement | null>>([])

const bannerMaterialKey = (item: HomeBannerItem): string => `${String(item.id)}::${item.imgUrl}`

const validBanners = computed(() =>
  props.banners.filter((item) => !brokenMaterialKeys.value[bannerMaterialKey(item)])
)

watch(validBanners, (list) => {
  if (activeIndex.value >= list.length) {
    activeIndex.value = 0
  }
})

const currentBasePath = computed<'' | '/mx'>(
  () => (requestContext.value?.requestBasePath ?? site.value.basePath ?? '') as '' | '/mx'
)

const resolveItemLink = (item: HomeBannerItem): ResolvedHomeLink =>
  resolveHomeLinkTarget(item.url, {
    siteCode: props.siteCode,
    requestBasePath: currentBasePath.value,
    requestHost: requestContext.value?.requestHost ?? null,
    catalog: catalogRouting?.value,
    sitePath,
    pagePlusImage: item.pagePlusImage,
    defaultDeferredFeature: 'category',
  })

let autoplayTimer: ReturnType<typeof setInterval> | null = null

const stopAutoplay = () => {
  if (autoplayTimer !== null) {
    clearInterval(autoplayTimer)
    autoplayTimer = null
  }
}

const startAutoplay = () => {
  stopAutoplay()
  if (import.meta.server) return
  if (validBanners.value.length <= 1) return
  autoplayTimer = setInterval(() => {
    if (!isPaused.value && validBanners.value.length > 1) {
      activeIndex.value = (activeIndex.value + 1) % validBanners.value.length
    }
  }, 4000)
}

const markMaterialBroken = (materialKey: string | null | undefined) => {
  if (!materialKey || brokenMaterialKeys.value[materialKey]) return
  brokenMaterialKeys.value = { ...brokenMaterialKeys.value, [materialKey]: true }
}

const handleImgError = (event: Event) => {
  const target = event.currentTarget as HTMLImageElement | null
  const materialKey = target?.dataset?.materialKey
  if (!materialKey) return
  markMaterialBroken(materialKey)
}

const checkPreHydrationBrokenImages = () => {
  if (import.meta.server) return
  for (const el of slideImgRefs.value) {
    if (!el) continue
    const key = el.dataset?.materialKey
    if (key && el.complete && el.naturalWidth === 0) {
      markMaterialBroken(key)
    }
  }
}

if (import.meta.client) {
  onMounted(() => {
    checkPreHydrationBrokenImages()
    startAutoplay()
  })
  onBeforeUnmount(() => stopAutoplay())
  watch(() => validBanners.value.length, () => startAutoplay())
}

const goPrev = () => {
  if (validBanners.value.length <= 1) return
  activeIndex.value = (activeIndex.value - 1 + validBanners.value.length) % validBanners.value.length
}

const goNext = () => {
  if (validBanners.value.length <= 1) return
  activeIndex.value = (activeIndex.value + 1) % validBanners.value.length
}

const goToIndex = (index: number) => {
  if (index >= 0 && index < validBanners.value.length) {
    activeIndex.value = index
  }
}

const handleBannerClick = (item: HomeBannerItem) => {
  const resolved = resolveItemLink(item)
  if (resolved.kind === 'none') return
  if (resolved.kind === 'deferred') {
    void navigateOrDefer(
      { path: resolved.path, ...(resolved.query ? { query: resolved.query } : {}), ...(resolved.rawSuffix ? { rawSuffix: resolved.rawSuffix } : {}) },
      resolved.feature
    )
    return
  }
  if (resolved.kind === 'internal') {
    void navigateTo(resolved.to)
    return
  }
  openExternal(resolved.href)
}

const handleFallbackCta = (path: string) => {
  void openSiteEntry({ path }, 'account')
}

const fallbackTitle = computed(() =>
  props.siteCode === 'mx'
    ? 'Medwish Mexico: One-Stop Hospital Project Solutions Provider'
    : 'One-Stop Hospital Project Solutions Provider'
)

const fallbackSubtitle = computed(() =>
  props.siteCode === 'mx'
    ? 'Mexican spot inventory, local currency support, and full-department medical equipment & hospital furniture supply.'
    : 'Source medical equipment lists online, hospital furniture, and turnkey hospital department solutions globally.'
)
</script>

<template>
  <section
    class="home-hero-carousel"
    :class="{ 'is-mobile': !isPc }"
    aria-label="Featured Promotions"
    data-testid="home-hero-carousel"
    @mouseenter="isPaused = true"
    @mouseleave="isPaused = false"
  >
    <div v-if="validBanners.length > 0" class="carousel-stage">
      <div
        v-for="(item, index) in validBanners"
        :key="bannerMaterialKey(item)"
        class="carousel-slide"
        :class="{ active: index === activeIndex }"
        :aria-hidden="index !== activeIndex"
        :data-testid="`home-carousel-slide-${index}`"
      >
        <a
          v-if="resolveItemLink(item).href"
          :href="resolveItemLink(item).href"
          class="slide-link"
          :target="resolveItemLink(item).kind === 'external' ? '_blank' : undefined"
          :rel="resolveItemLink(item).kind === 'external' ? 'noopener noreferrer' : undefined"
          @click.prevent="handleBannerClick(item)"
        >
          <img
            :ref="(el) => { slideImgRefs[index] = el as HTMLImageElement | null }"
            :src="item.imgUrl"
            :alt="item.alt || item.title || 'Medwish Medical Equipment Promotion'"
            :width="isPc ? 830 : 750"
            :height="isPc ? 388 : 453"
            :loading="index === 0 ? 'eager' : 'lazy'"
            :fetchpriority="index === 0 ? 'high' : undefined"
            decoding="async"
            class="slide-img"
            :data-material-key="bannerMaterialKey(item)"
            :data-testid="index === 0 ? 'home-hero-first-img' : undefined"
            @error="handleImgError"
          />
        </a>
        <div
          v-else
          class="slide-link"
          role="button"
          tabindex="0"
          @click="handleBannerClick(item)"
          @keydown.enter.prevent="handleBannerClick(item)"
        >
          <img
            :ref="(el) => { slideImgRefs[index] = el as HTMLImageElement | null }"
            :src="item.imgUrl"
            :alt="item.alt || item.title || 'Medwish Medical Equipment Promotion'"
            :width="isPc ? 830 : 750"
            :height="isPc ? 388 : 453"
            :loading="index === 0 ? 'eager' : 'lazy'"
            :fetchpriority="index === 0 ? 'high' : undefined"
            decoding="async"
            class="slide-img"
            :data-material-key="bannerMaterialKey(item)"
            :data-testid="index === 0 ? 'home-hero-first-img' : undefined"
            @error="handleImgError"
          />
        </div>
      </div>

      <template v-if="validBanners.length > 1">
        <button
          type="button"
          class="carousel-arrow prev"
          aria-label="Previous slide"
          data-testid="home-carousel-prev"
          @click="goPrev"
        >
          ‹
        </button>
        <button
          type="button"
          class="carousel-arrow next"
          aria-label="Next slide"
          data-testid="home-carousel-next"
          @click="goNext"
        >
          ›
        </button>
        <div class="carousel-dots" role="tablist" aria-label="Slide selector">
          <button
            v-for="(item, index) in validBanners"
            :key="`dot-${item.id}`"
            type="button"
            class="carousel-dot"
            :class="{ active: index === activeIndex }"
            :aria-label="`Go to slide ${index + 1}`"
            :aria-selected="index === activeIndex"
            :data-testid="`home-carousel-dot-${index}`"
            @click="goToIndex(index)"
          />
        </div>
      </template>
    </div>

    <div v-else class="carousel-fallback" data-testid="home-hero-fallback">
      <div class="fallback-badge">
        {{ siteCode === 'mx' ? 'Medwish Mexico' : 'Medwish Global' }}
      </div>
      <h1 class="fallback-title">{{ fallbackTitle }}</h1>
      <p class="fallback-desc">{{ fallbackSubtitle }}</p>
      <div class="fallback-actions">
        <a
          :href="sitePath('/contact-us')"
          class="fallback-btn primary"
          data-testid="home-hero-fallback-contact"
          @click.prevent="handleFallbackCta('/contact-us')"
        >
          Request Hospital Quotation
        </a>
        <a
          :href="sitePath('/about-medwish')"
          class="fallback-btn secondary"
          data-testid="home-hero-fallback-about"
          @click.prevent="handleFallbackCta('/about-medwish')"
        >
          About Medwish
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-hero-carousel {
  position: relative;
  width: 100%;
  height: 388px;
  border-radius: 8px;
  overflow: hidden;
  background: #f0f5f1;
}

.home-hero-carousel.is-mobile {
  height: 4.53rem;
  border-radius: 0;
}

.carousel-stage {
  position: relative;
  width: 100%;
  height: 100%;
}

.carousel-slide {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.carousel-slide.active {
  opacity: 1;
  pointer-events: auto;
  z-index: 1;
}

.slide-link {
  display: block;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.slide-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.carousel-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 3;
  width: 32px;
  height: 44px;
  border: none;
  background: transparent;
  color: #008016;
  font-size: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.carousel-arrow::before {
  content: '';
  display: block;
  width: 19px;
  height: 19px;
  border-top: 3px solid currentColor;
  border-right: 3px solid currentColor;
}
.carousel-arrow.prev { left: 4px; }
.carousel-arrow.prev::before { transform: rotate(-135deg); }
.carousel-arrow.next { right: 4px; }
.carousel-arrow.next::before { transform: rotate(45deg); }
.home-hero-carousel.is-mobile .carousel-arrow { display: none; }

.carousel-dots {
  position: absolute;
  left: 50%;
  bottom: 10px;
  transform: translateX(-50%);
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 4px;
}

.carousel-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: none;
  padding: 0;
  background: rgba(0, 0, 0, .2);
  cursor: pointer;
}

.carousel-dot.active {
  background: #008016;

}

.carousel-fallback {
  height: 100%;
  box-sizing: border-box;
  padding: 36px 32px;
  background: linear-gradient(135deg, #e7f4ea 0%, #f5fbf6 60%, #e1f0e4 100%);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
}

.home-hero-carousel.is-mobile .carousel-fallback {
  padding: 18px 16px;
  gap: 8px;
}

.fallback-badge {
  display: inline-flex;
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(0, 128, 22, 0.12);
  color: #006b12;
  font-size: 12px;
  font-weight: 600;
}

.fallback-title {
  margin: 0;
  font-size: 26px;
  line-height: 1.25;
  color: #16301b;
  font-weight: 700;
}

.home-hero-carousel.is-mobile .fallback-title {
  font-size: 18px;
}

.fallback-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #3c5240;
  max-width: 600px;
}

.home-hero-carousel.is-mobile .fallback-desc {
  font-size: 12.5px;
}

.fallback-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.fallback-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 9px 18px;
  border-radius: 6px;
  font-size: 13.5px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.fallback-btn.primary {
  background: #008016;
  color: #ffffff;
}

.fallback-btn.secondary {
  background: #ffffff;
  color: #008016;
  border: 1px solid #008016;
}
</style>
