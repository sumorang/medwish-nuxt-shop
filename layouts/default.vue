<script setup lang="ts">
import { useAppStore } from '~/stores/app'
import type { SiteCode } from '~/types/shop'

const { isPc } = useDevice()
const { site } = useSite()
const { shopMeta, showMobileHeader, showMobileNavBar, layoutBgClass, contentStyle } =
  useShopLayout()

const appStore = useAppStore()
const currentSiteCode = computed(() => site.value.siteCode as SiteCode)

appStore.ensureCurrencyForSite(currentSiteCode.value)

// SPA 路由切换站点（Main ↔ MX）时重置为目标站点默认币种；
// 同一站点内部导航时 ensureCurrencyForSite 不会覆盖用户当前会话选择的币种。
watch(currentSiteCode, (nextSite) => {
  appStore.ensureCurrencyForSite(nextSite)
})
</script>

<template>
  <div class="layout-box" :class="layoutBgClass">
    <div class="liu-hai-placeholder" aria-hidden="true" />

    <LayoutPcHeader v-if="isPc" :categories="[]" />
    <LayoutMobileHeader
      v-else-if="showMobileHeader"
      :layout-meta="shopMeta"
      :categories="[]"
    />
    <LayoutMobileNavBar
      v-else-if="showMobileNavBar"
      :title="shopMeta.navBarTitle"
    />

    <main class="content-box" :style="contentStyle">
      <LayoutBreadcrumb
        v-if="isPc && shopMeta.crumbsTitle"
        :title="shopMeta.crumbsTitle"
      />
      <slot />
    </main>

    <LayoutPcFooter v-if="isPc" :news-categories="[]" />
    <LayoutMobileTabbar v-else />

    <LayoutPcFloatToolbar v-if="isPc" />
    <LayoutMobileFloatActions v-else :scroll-top-offset="shopMeta.scrollTopOffset" />

    <ClientOnly>
      <LayoutCommonDialogHost />
      <LayoutDeferredFeatureHost />
    </ClientOnly>
  </div>
</template>
