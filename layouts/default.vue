<script setup lang="ts">
import { useAppStore } from '~/stores/app'
import type { SiteCode } from '~/types/shop'

const { isPc } = useDevice()
const { site } = useSite()
const { shopMeta, showMobileHeader, showMobileNavBar, layoutBgClass, contentStyle } =
  useShopLayout()

const appStore = useAppStore()
appStore.ensureCurrencyForSite(site.value.siteCode as SiteCode)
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
      <LayoutDeferredFeatureHost />
    </ClientOnly>
  </div>
</template>
