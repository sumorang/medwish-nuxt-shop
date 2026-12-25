<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <!-- Google Translate 隐藏容器（应用级唯一，与旧站 index.html 方案一致，仅客户端初始化控件） -->
  <div
    id="google_translate_element"
    class="google-translate-hidden"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import type { SiteCode } from '~/types/shop'
import { useAppStore } from '~/stores/app'

// 全局初始化站点上下文（SSR 写入三个 useState），不依赖业务页面是否调用 useSitePath()
const { site } = useSite()
// 普通页面全局唯一 SEO 派生（错误页由 error.vue 独立处理）
useSiteSeo()
const appStore = useAppStore()

const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
const {
  initializeCurrencyForSite,
  changeSiteCurrency,
  refreshExchangeRate
} = useSiteCurrency()
const googleTranslate = useGoogleTranslate()

// SSR 首渲染即读取当前站点币种 Cookie（Hydration 无闪烁）
initializeCurrencyForSite(currentSiteCode.value)

// 客户端：mounted 后读取真实窗口宽度，按 winW>750 更新设备状态
const { device, realWidth, initialType, changedAfterMount } = useDevice()

if (import.meta.client) {
  // 汇率后台刷新（首屏兜底汇率）：仅客户端 onMounted 后执行，SSR 不请求、不阻塞渲染，
  // 失败静默保留兜底 20；Hydration 首次渲染状态稳定。
  onMounted(() => {
    void refreshExchangeRate()
    const updateWidth = () => {
      realWidth.value = window.innerWidth
      // 按旧项目 winW>750 规则判断当前应为 PC 还是 mobile
      const shouldBePc = window.innerWidth > 750
      const currentIsPc = device.value.type === 'pc'
      // 若真实宽度判断与 SSR 估算不一致，记录变化（用于测试）
      if (shouldBePc !== currentIsPc) {
        changedAfterMount.value = true
      }
    }
    updateWidth()
    window.addEventListener('resize', updateWidth, { passive: true })
    onUnmounted(() => window.removeEventListener('resize', updateWidth))
  })

  // Main/MX 站点切换：币种 / 语言按各自 Cookie 恢复，不整页刷新
  watch(currentSiteCode, (nextSite, prevSite) => {
    if (nextSite === prevSite) return
    if (nextSite === appStore.currencyTouchedSite && appStore.currencyTouchedValue) {
      // 本会话用户对该站点做过主动切换：切回时恢复其选择
      initializeCurrencyForSite(nextSite, appStore.currencyTouchedValue)
    } else {
      initializeCurrencyForSite(nextSite)
    }
    void googleTranslate.syncLanguageForSite(nextSite)
  })
}
</script>
