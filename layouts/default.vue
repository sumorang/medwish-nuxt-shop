<script setup lang="ts">
import type { SiteCode } from '~/types/shop'

const { isPc } = useDevice()
const { site } = useSite()
const { shopMeta, showMobileHeader, showMobileNavBar, layoutBgClass, contentStyle } =
  useShopLayout()

const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
const { loadNavTree, loadArticleCategories, navTreeList, articleCategoryList } =
  useShopCategories()

// B1.5：分类树与 Footer 文章分类经 useAsyncData 在 SSR 阶段获取（缓存 key 含 siteCode），
// 失败降级为空数组，不阻断首页与静态页面 SSR。
// 客户端：useAsyncData 从 SSR payload 恢复缓存（同 key 不重取）；SSR 后端不可达（空数组降级）
// 或索引未随 payload 恢复时，直接单飞请求覆盖，保证导航可恢复。
const { data: navTreeData } = await useAsyncData(
  `nav-tree-${currentSiteCode.value}`,
  () => loadNavTree(currentSiteCode.value),
  { watch: [currentSiteCode] }
)
const { data: articleCategoryData } = await useAsyncData(
  `article-category-${currentSiteCode.value}`,
  () => loadArticleCategories(currentSiteCode.value),
  { watch: [currentSiteCode] }
)

// SPA 切换站点时，useAsyncData key 变化会触发重新获取；此处兜底同步 Store 已加载数据
watch(currentSiteCode, () => {
  loadNavTree(currentSiteCode.value).catch(() => undefined)
  loadArticleCategories(currentSiteCode.value).catch(() => undefined)
})

// 客户端兜底：SSR 后端不可达（空数组降级）时，经 onMounted 单飞请求恢复分类导航（防重复请求）
if (import.meta.client) {
  onMounted(() => {
    if (navTreeData.value?.length === 0) {
      void loadNavTree(currentSiteCode.value).catch(() => undefined)
    }
    if (articleCategoryData.value?.length === 0) {
      void loadArticleCategories(currentSiteCode.value).catch(() => undefined)
    }
  })
}

const categories = computed(() => navTreeData.value ?? navTreeList.value)
const newsCategories = computed(() => articleCategoryData.value ?? articleCategoryList.value)
</script>

<template>
  <div class="layout-box" :class="layoutBgClass">
    <div class="liu-hai-placeholder" aria-hidden="true" />

    <LayoutPcHeader v-if="isPc" :categories="categories" />
    <LayoutMobileHeader
      v-else-if="showMobileHeader"
      :layout-meta="shopMeta"
      :categories="categories"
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

    <LayoutPcFooter v-if="isPc" :news-categories="newsCategories" />
    <LayoutMobileTabbar v-else />

    <LayoutPcFloatToolbar v-if="isPc" />
    <LayoutMobileFloatActions v-else :scroll-top-offset="shopMeta.scrollTopOffset" />

    <ClientOnly>
      <LayoutCommonDialogHost />
      <LayoutDeferredFeatureHost />
    </ClientOnly>
  </div>
</template>
