import { useAppStore } from '~/stores/app'
import type { SiteCode } from '~/types/shop'

/**
 * Pinia 恢复插件：
 * 客户端 hydration 后从 SSR payload 恢复分类树 / 文章分类 / 汇率 / 币种 loaded 标记，
 * 使 SSR 阶段 setNavTree / setArticleCategories 写入的列表在客户端可索引，
 * 并在 SSR 后端不可达（空数组降级）时让 useShopCategories 触发单飞请求恢复导航数据。
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hooks.hook('app:mounted', () => {
    const appStore = useAppStore()
    if (appStore.navTreeList.length > 0) {
      const siteCode = appStore.navLoadedForSite ?? (appStore.siteCode as SiteCode | null) ?? 'main'
      appStore.setNavTree(siteCode, appStore.navTreeList)
    }
    if (appStore.articleCategoryList.length > 0) {
      const siteCode =
        appStore.articleCategoryLoadedForSite ?? (appStore.siteCode as SiteCode | null) ?? 'main'
      appStore.setArticleCategories(siteCode, appStore.articleCategoryList)
    }
    // 空数组（SSR 降级）时仅恢复 loaded 标记，useShopCategories 单飞请求后覆盖真实数据
    if (appStore.navLoadedForSite === null && appStore.navTreeList.length === 0) {
      appStore.restoreNavLoaded((appStore.siteCode as SiteCode | null) ?? 'main')
    }
    if (appStore.articleCategoryLoadedForSite === null && appStore.articleCategoryList.length === 0) {
      appStore.restoreArticleCategoryLoaded((appStore.siteCode as SiteCode | null) ?? 'main')
    }
  })
})
