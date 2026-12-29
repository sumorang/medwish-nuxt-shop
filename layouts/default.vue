<script setup lang="ts">
import type { SiteCode } from '~/types/shop'

const { isPc } = useDevice()
const { site } = useSite()
const { shopMeta, showMobileHeader, showMobileNavBar, layoutBgClass, contentStyle } =
  useShopLayout()

const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
const appStore = useAppStore()
const { loadNavTree, loadArticleCategories, navTreeList, articleCategoryList } =
  useShopCategories()

// B1.5（验收修正版）+ SSR-PERF-01：分类树与 Footer 文章分类经 useAsyncData 在 SSR 阶段并行获取。
// setup 中同步发起两次 useAsyncData 再统一 await Promise.all，避免无依赖接口串行等待；
// key 为含 siteCode 的 getter：SPA 站点切换生成全新 key，天然按站点隔离缓存，
// 不使用“固定 key + watch 触发重取”的伪隔离写法。
// SSR 后端不可达（空数组降级）时由 onMounted 单飞补偿，缓存命中时用该站点缓存 list 恢复 Store。
const [{ data: navTreeData }, { data: articleCategoryData }] = await Promise.all([
  useAsyncData(
    () => `nav-tree-${currentSiteCode.value}`,
    () => loadNavTree(currentSiteCode.value),
    { watch: [currentSiteCode] }
  ),
  useAsyncData(
    () => `article-category-${currentSiteCode.value}`,
    () => loadArticleCategories(currentSiteCode.value),
    { watch: [currentSiteCode] }
  ),
])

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
  // 补偿请求完成后 Store 已更新，但 useAsyncData data 仍为 SSR 降级空数组，需同步到视图
  // （也覆盖"SPA 切站后旧 key 命中 + Store 被其他站点覆盖"的场景，navTreeList 变化即触发）
  watch(navTreeList, (list) => {
    if (navTreeData.value?.length === 0 && list.length > 0) {
      navTreeData.value = list
    }
  })
  watch(articleCategoryList, (list) => {
    if (articleCategoryData.value?.length === 0 && list.length > 0) {
      articleCategoryData.value = list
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
