<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { navigateTo } from '#app'
import type { SiteCode } from '~/types'
import type { HomeBannerItem, HomeSectionFetchStatus } from '~/types/home'
import { useShopNavigation } from '~/composables/useShopNavigation'
import { useSite } from '~/composables/useSite'
import { useSitePath } from '~/composables/useSitePath'
import { resolveHomeLinkTarget, type ResolvedHomeLink } from '~/utils/home-link'

const props = defineProps<{
  advertisement: HomeBannerItem | null
  status: HomeSectionFetchStatus
  isPc: boolean
}>()

const { navigateOrDefer, openExternal, openSiteEntry, catalogRouting } = useShopNavigation()
const { site, requestContext } = useSite()
const { sitePath } = useSitePath()

// 以“id::imgUrl”关联失败状态：更换有效素材后自动恢复，旧图迟到失败不污染新图，同一坏图不无限循环
const failedMaterialKey = ref<string | null>(null)
const adImgRef = ref<HTMLImageElement | null>(null)

const currentMaterialKey = computed<string | null>(() =>
  props.advertisement?.imgUrl
    ? `${String(props.advertisement.id)}::${props.advertisement.imgUrl}`
    : null
)

const showAdImage = computed(
  () => Boolean(currentMaterialKey.value) && failedMaterialKey.value !== currentMaterialKey.value
)

const currentSiteCode = computed<SiteCode>(() => (site.value.siteCode === 'mx' ? 'mx' : 'main'))
const currentBasePath = computed<'' | '/mx'>(
  () => (requestContext.value?.requestBasePath ?? site.value.basePath ?? '') as '' | '/mx'
)

const resolvedLink = computed<ResolvedHomeLink>(() =>
  resolveHomeLinkTarget(props.advertisement?.url, {
    siteCode: currentSiteCode.value,
    requestBasePath: currentBasePath.value,
    requestHost: requestContext.value?.requestHost ?? null,
    catalog: catalogRouting?.value,
    sitePath,
    pagePlusImage: props.advertisement?.pagePlusImage,
    defaultDeferredFeature: 'category',
  })
)

const markMaterialFailed = (materialKey: string | null | undefined) => {
  if (!materialKey || materialKey !== currentMaterialKey.value) return
  failedMaterialKey.value = materialKey
}

// 从报错图片节点自身的 dataset.materialKey 读取素材身份，避免旧图迟到错误在回调中误读当前新图的 currentMaterialKey
const handleImgError = (event: Event) => {
  const target = event.currentTarget as HTMLImageElement | null
  const materialKey = target?.dataset?.materialKey
  if (!materialKey) return
  markMaterialFailed(materialKey)
}

if (import.meta.client) {
  onMounted(() => {
    const el = adImgRef.value
    if (el && el.complete && el.naturalWidth === 0) {
      markMaterialFailed(el.dataset?.materialKey)
    }
  })
}

const handleAdClick = () => {
  const resolved = resolvedLink.value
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

const handleFallbackClick = () => {
  void openSiteEntry({ path: '/contact-us' }, 'account')
}
</script>

<template>
  <div
    class="home-top-ad"
    :class="{ 'is-mobile': !isPc }"
    data-testid="home-top-ad"
  >
    <a
      v-if="showAdImage && resolvedLink.href"
      :href="resolvedLink.href"
      class="ad-link"
      :target="resolvedLink.kind === 'external' ? '_blank' : undefined"
      :rel="resolvedLink.kind === 'external' ? 'noopener noreferrer' : undefined"
      data-testid="home-top-ad-link"
      @click.prevent="handleAdClick"
    >
      <img
        ref="adImgRef"
        :key="currentMaterialKey || 'ad'"
        :src="advertisement!.imgUrl"
        :alt="advertisement!.alt || advertisement!.title || 'Medwish Featured Offer'"
        :width="isPc ? 240 : 750"
        :height="isPc ? 335 : 132"
        decoding="async"
        class="ad-img"
        :data-material-key="currentMaterialKey || ''"
        data-testid="home-top-ad-img"
        @error="handleImgError"
      />
    </a>
    <div
      v-else-if="showAdImage"
      class="ad-link"
      role="button"
      tabindex="0"
      data-testid="home-top-ad-link"
      @click="handleAdClick"
      @keydown.enter.prevent="handleAdClick"
    >
      <img
        ref="adImgRef"
        :key="currentMaterialKey || 'ad'"
        :src="advertisement!.imgUrl"
        :alt="advertisement!.alt || advertisement!.title || 'Medwish Featured Offer'"
        :width="isPc ? 240 : 750"
        :height="isPc ? 335 : 132"
        decoding="async"
        class="ad-img"
        :data-material-key="currentMaterialKey || ''"
        data-testid="home-top-ad-img"
        @error="handleImgError"
      />
    </div>
    <a
      v-else
      :href="sitePath('/contact-us')"
      class="ad-fallback"
      data-testid="home-top-ad-fallback"
      @click.prevent="handleFallbackClick"
    >
      <span class="ad-fallback-tag">Hospital Sourcing</span>
      <strong class="ad-fallback-title">Upload Medical Equipment List</strong>
      <span class="ad-fallback-cta">Get Fast Quotation ›</span>
    </a>
  </div>
</template>

<style scoped>
.home-top-ad {
  width: 100%;
  height: 335px;
  border-radius: 8px;
  overflow: hidden;
  background: #f1f3f4;
  box-sizing: border-box;
}

.home-top-ad.is-mobile {
  height: auto;
  width: 100%;
}

.ad-link {
  display: block;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.ad-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.is-mobile .ad-link,
.is-mobile .ad-img { height: auto; }
.is-mobile .ad-fallback { min-height: 2rem; }

.ad-fallback {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  height: 100%;
  padding: 16px;
  box-sizing: border-box;
  text-decoration: none;
  background: linear-gradient(135deg, #f3faf4 0%, #e4f3e7 100%);
  color: #1c3120;
}

.ad-fallback-tag {
  font-size: 11.5px;
  font-weight: 600;
  color: #008016;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.ad-fallback-title {
  font-size: 15px;
  line-height: 1.35;
}

.ad-fallback-cta {
  font-size: 13px;
  font-weight: 600;
  color: #008016;
}
</style>
