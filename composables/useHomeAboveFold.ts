import { computed, onBeforeUnmount, ref } from 'vue'
import { useAsyncData, useNuxtApp } from '#app'
import type { SiteCode } from '~/types'
import type { ApiClient } from '~/types/api'
import type { HomeAboveFoldData, HomeBannerDevice } from '~/types/home'
import { fetchHomeAboveFold, HOME_ABOVE_FOLD_TIMEOUT_MS } from '~/api/shop/home'
import { useSite } from '~/composables/useSite'
import { useDevice } from '~/composables/useDevice'

const createFallbackData = (
  siteCode: SiteCode,
  siteId: 0 | 1,
  device: HomeBannerDevice
): HomeAboveFoldData => ({
  siteCode,
  siteId,
  device,
  banners: [],
  advertisement: null,
  bannersStatus: 'empty',
  adStatus: 'empty',
})

/**
 * 首页首屏数据 composable（B2-01）：
 * - 通过 useAsyncData 按 (siteCode, device) 双键每请求隔离，无跨请求共享缓存；
 * - SSR 阶段并行拉取 type=1（轮播数组）与 type=2（广告首项），成功数据随 __NUXT_DATA__ 序列化，
 *   客户端水合直接复用，绝不重复首取；
 * - 切站或设备切换时取消未完成旧请求并校验目标站点，防止旧响应覆盖当前站点视图。
 */
export function useHomeAboveFold(timeoutMs = HOME_ABOVE_FOLD_TIMEOUT_MS) {
  const nuxtApp = useNuxtApp()
  const { site } = useSite()
  const { isPc } = useDevice()

  const currentSiteCode = computed<SiteCode>(() => (site.value.siteCode === 'mx' ? 'mx' : 'main'))
  const currentSiteId = computed<0 | 1>(() => (site.value.siteId === 1 ? 1 : 0))
  const bannerDevice = computed<HomeBannerDevice>(() => (isPc.value ? 'pc' : 'mobile'))

  const apiClient = (nuxtApp as unknown as { $api: Pick<ApiClient, 'get'> }).$api
  let activeController: AbortController | null = null
  const activeRequestSeq = ref(0)

  const asyncData = useAsyncData<HomeAboveFoldData>(
    () => `home-above-fold-${currentSiteCode.value}-${bannerDevice.value}`,
    async () => {
      const targetSiteCode = currentSiteCode.value
      const targetSiteId = currentSiteId.value
      const targetDevice = bannerDevice.value

      if (activeController) {
        activeController.abort()
      }
      const controller = new AbortController()
      activeController = controller
      const seq = ++activeRequestSeq.value

      const result = await fetchHomeAboveFold(apiClient, {
        siteCode: targetSiteCode,
        siteId: targetSiteId,
        device: targetDevice,
        timeoutMs,
        signal: controller.signal,
      })

      // 切站/设备切换竞争防护：若期间已发起更新的请求或站点已变化，绝不覆盖当前站点数据
      if (
        seq !== activeRequestSeq.value
        || currentSiteCode.value !== targetSiteCode
        || bannerDevice.value !== targetDevice
      ) {
        return createFallbackData(currentSiteCode.value, currentSiteId.value, bannerDevice.value)
      }
      return result
    },
    {
      watch: [currentSiteCode, bannerDevice],
      default: () => createFallbackData(currentSiteCode.value, currentSiteId.value, bannerDevice.value),
    }
  )

  if (import.meta.client) {
    onBeforeUnmount(() => {
      if (activeController) {
        activeController.abort()
        activeController = null
      }
    })
  }

  const aboveFold = computed<HomeAboveFoldData>(
    () => asyncData.data.value ?? createFallbackData(currentSiteCode.value, currentSiteId.value, bannerDevice.value)
  )

  return {
    aboveFold,
    banners: computed(() => aboveFold.value.banners),
    advertisement: computed(() => aboveFold.value.advertisement),
    bannersStatus: computed(() => aboveFold.value.bannersStatus),
    adStatus: computed(() => aboveFold.value.adStatus),
    pending: asyncData.pending,
    refresh: asyncData.refresh,
    asyncData,
  }
}
