import type { SiteCode } from '~/types'
import type { ArticleCategory, NavTreeNode } from '~/stores/app'
import { useAppStore } from '~/stores/app'
import { fetchArticleCategoryTree } from '~/api/shop/article'
import { fetchCategoryTree } from '~/api/shop/category'

const navTreeCache = new WeakMap<object, Partial<Record<SiteCode, Promise<NavTreeNode[]>>>>()
const articleCategoryCache = new WeakMap<object, Partial<Record<SiteCode, Promise<ArticleCategory[]>>>>()

const cached = <T>(
  cache: WeakMap<object, Partial<Record<SiteCode, Promise<T[]>>>>,
  siteCode: SiteCode,
  load: () => Promise<T[]>
): Promise<T[]> => {
  const nuxtApp = useNuxtApp()
  let record = cache.get(nuxtApp)
  if (!record) {
    record = {}
    cache.set(nuxtApp, record)
  }
  if (!record[siteCode]) record[siteCode] = load()
  return record[siteCode]
}

/**
 * B1.5 分类导航数据 composable：
 * - SSR 经 useAsyncData（key 含 siteCode）获取并写入 Pinia，失败降级空数组不阻断 SSR；
 * - 单飞 Promise 挂在当前 Nuxt 应用实例（WeakMap），不做跨请求共享缓存；
 * - 返回列表与三个索引（navTreeObjId / navTreeObj / navImgObj）。
 */
export function useShopCategories() {
  const { site } = useSite()
  const { $api } = useNuxtApp()
  const appStore = useAppStore()

  const currentSiteCode = computed(() => site.value.siteCode as SiteCode)

  const loadNavTree = async (siteCode: SiteCode = currentSiteCode.value): Promise<NavTreeNode[]> => {
    // 已有非空数据时才短路返回；SSR 降级空数组（后端不可达）必须继续单飞请求恢复导航
    if (appStore.navLoadedForSite === siteCode && appStore.navTreeList.length > 0) {
      return appStore.navTreeList
    }
    if (appStore.navLoadedForSite && appStore.navLoadedForSite !== siteCode) {
      appStore.setNavLoading(true)
    }
    const list = await cached(navTreeCache, siteCode, async () => {
      const data = await fetchCategoryTree($api)
      appStore.setNavTree(siteCode, data)
      return data
    })
    if (appStore.navLoadedForSite !== siteCode) {
      // 客户端从 SSR payload 恢复 navTreeList（useAsyncData 缓存不重复请求）时同步索引与 loaded 标记
      if (appStore.navTreeList.length > 0) {
        appStore.setNavTree(siteCode, appStore.navTreeList)
      } else {
        appStore.restoreNavLoaded(siteCode)
      }
    }
    return appStore.navTreeList
  }

  const loadArticleCategories = async (
    siteCode: SiteCode = currentSiteCode.value
  ): Promise<ArticleCategory[]> => {
    if (appStore.articleCategoryLoadedForSite === siteCode && appStore.articleCategoryList.length > 0) {
      return appStore.articleCategoryList
    }
    const list = await cached(articleCategoryCache, siteCode, async () => {
      const data = await fetchArticleCategoryTree($api)
      appStore.setArticleCategories(siteCode, data)
      return data
    })
    if (appStore.articleCategoryLoadedForSite !== siteCode) {
      if (appStore.articleCategoryList.length > 0) {
        appStore.setArticleCategories(siteCode, appStore.articleCategoryList)
      } else {
        appStore.restoreArticleCategoryLoaded(siteCode)
      }
    }
    return appStore.articleCategoryList
  }

  return {
    siteCode: currentSiteCode,
    loadNavTree,
    loadArticleCategories,
    navTreeList: computed(() => appStore.navTreeList),
    navTreeObjId: computed(() => appStore.navTreeObjId),
    navTreeObj: computed(() => appStore.navTreeObj),
    navImgObj: computed(() => appStore.navImgObj),
    articleCategoryList: computed(() => appStore.articleCategoryList),
  }
}
