import { computed, onBeforeUnmount, ref } from 'vue'
import { useAsyncData, useNuxtApp } from '#app'
import type { SiteCode } from '~/types'
import type { ApiClient } from '~/types/api'
import type { HomeAboveFoldData, HomeBannerDevice } from '~/types/home'
import { fetchHomeAboveFold, HOME_ABOVE_FOLD_TIMEOUT_MS } from '~/api/shop/home'
import { DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import { useSite } from '~/composables/useSite'
import { useDevice } from '~/composables/useDevice'

export const createHomeAboveFoldFallback = (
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
 * 严格按 (siteCode, siteId, device) 校验首屏数据归属：
 * 在 Nuxt useAsyncData 响应式键切换且新键尚未完成时，若 asyncData.data.value 仍残留旧键数据，
 * 立即返回当前站点与设备的安全降级占位，杜绝旧站点/旧设备的图片、广告与链接泄露。
 */
export const selectScopedHomeAboveFold = (
  raw: HomeAboveFoldData | null | undefined,
  expected: { siteCode: SiteCode; siteId: 0 | 1; device: HomeBannerDevice }
): HomeAboveFoldData => {
  if (
    raw
    && raw.siteCode === expected.siteCode
    && raw.siteId === expected.siteId
    && raw.device === expected.device
  ) {
    return raw
  }
  return createHomeAboveFoldFallback(expected.siteCode, expected.siteId, expected.device)
}

/**
 * 首页首屏数据 composable（B2-01 + B2-01-R1）：
 * - 通过 useAsyncData 按 (siteCode, device) 双键每请求隔离，无跨请求共享缓存；
 * - SSR 阶段并行拉取 type=1（轮播数组）与 type=2（广告首项），成功数据随 __NUXT_DATA__ 序列化，
 *   客户端水合直接复用，绝不重复首取；
 * - 切站或设备切换时：
 *   1. 读取侧（aboveFold computed）强校验 siteCode / siteId / device，不匹配立即返回当前目标安全降级；
 *   2. 请求侧取消在途旧请求；若旧请求仍迟到结束，绝不向错误归属的键写入其他站点的数据。
 */
export function useHomeAboveFold(timeoutMs = import.meta.server ? HOME_ABOVE_FOLD_TIMEOUT_MS : DEFAULT_API_TIMEOUT_MS) {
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

      // 切站/设备切换竞争防护：若期间已发起更新请求或本请求已中止，仅返回本目标键的降级占位，
      // 绝不把 currentSiteCode 的数据错写进旧键，也不把旧结果写入当前活跃键。
      if (
        controller.signal.aborted
        || seq !== activeRequestSeq.value
        || currentSiteCode.value !== targetSiteCode
        || bannerDevice.value !== targetDevice
      ) {
        return createHomeAboveFoldFallback(targetSiteCode, targetSiteId, targetDevice)
      }
      return result
    },
    {
      watch: [currentSiteCode, bannerDevice],
      default: () => createHomeAboveFoldFallback(currentSiteCode.value, currentSiteId.value, bannerDevice.value),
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

  const aboveFold = computed<HomeAboveFoldData>(() =>
    selectScopedHomeAboveFold(asyncData.data.value, {
      siteCode: currentSiteCode.value,
      siteId: currentSiteId.value,
      device: bannerDevice.value,
    })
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
