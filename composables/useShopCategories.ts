import type { SiteCode } from '~/types'
import type { ApiClient } from '~/types/api'
import type { ArticleCategory, NavTreeNode } from '~/stores/app'
// 显式导入（Nuxt 自动导入在 tsc 下不识别；测试构建将这三项重定向到 hooks 桩）
import { useAppStore } from '~/stores/app'
import { fetchArticleCategoryTree } from '~/api/shop/article'
import { fetchCategoryTree } from '~/api/shop/category'

interface CategoryCacheEntry<T> {
  promise: Promise<T[]>
  /** 请求完成后回填的该站点数据；缓存命中时据此恢复 Store，绝不使用其他站点的 Store 数据 */
  list: T[] | null
  /** 请求失败（而非返回空数组）时置 true，允许下一次调用重试 */
  failed: boolean
}

const navTreeCache = new WeakMap<object, Partial<Record<SiteCode, CategoryCacheEntry<NavTreeNode>>>>()
const articleCategoryCache = new WeakMap<object, Partial<Record<SiteCode, CategoryCacheEntry<ArticleCategory>>>>()
/** 测试可覆盖点：按 Nuxt 实例缓存 fetcher，便于 Mock 拦截 fetch 后注入返回站点数据 */
const navTreeFetchers = new WeakMap<object, () => Promise<NavTreeNode[]>>()
const articleFetchers = new WeakMap<object, () => Promise<ArticleCategory[]>>()

/** 从 Nuxt 应用实例提取 $api client（类型收窄辅助，不进入公开 API） */
const $api = (nuxtApp: ReturnType<typeof useNuxtApp>): Pick<ApiClient, 'get'> =>
  (nuxtApp as unknown as { $api: Pick<ApiClient, 'get'> }).$api

const cached = <T>(
  cache: WeakMap<object, Partial<Record<SiteCode, CategoryCacheEntry<T>>>>,
  siteCode: SiteCode,
  load: () => Promise<T[]>
): { promise: Promise<T[]>; entry: CategoryCacheEntry<T> } => {
  const nuxtApp = useNuxtApp()
  let record = cache.get(nuxtApp)
  if (!record) {
    record = {}
    cache.set(nuxtApp, record)
  }
  const existing = record[siteCode]
  // 已有进行中/完成的请求且未失败时复用单飞 Promise；失败后允许重试
  if (existing && !existing.failed) return { promise: existing.promise, entry: existing }
  const entry: CategoryCacheEntry<T> = { promise: Promise.resolve([]), list: null, failed: false }
  entry.promise = load()
    .then((list) => {
      entry.list = list
      return list
    })
    .catch((error: unknown) => {
      entry.failed = true
      throw error
    })
  record[siteCode] = entry
  return { promise: entry.promise, entry }
}

/**
 * B1.5 分类导航数据 composable（第二轮验收修正版）：
 * - 缓存按 Nuxt App 实例（WeakMap）+ 站点双键隔离，不产生跨 SSR 请求共享；
 * - 缓存命中时必须使用该站点缓存的 list 恢复 Store（navTreeList/索引、articleCategoryList），
 *   绝不用 Store 中其他站点的当前数据代替目标站点结果；
 * - 缓存 Promise 失败置 failed 标记，下次调用重新请求；空数组降级视为合法结果（不标记失败）；
 * - 异步竞争防护：Store 更新仅在请求对应站点仍是当前活动站点时执行；
 *   迟到响应只写入对应站点缓存，绝不覆盖当前站点 Store。
 */
export function useShopCategories() {
  const siteContext = useSite()
  const nuxtApp = useNuxtApp()
  const appStore = useAppStore()

  const currentSiteCode = computed(() => siteContext.site.value.siteCode as SiteCode)

  const loadNavTree = async (siteCode: SiteCode = currentSiteCode.value): Promise<NavTreeNode[]> => {
    // 仅当 Store 已是目标站点数据且非空（SSR 降级空数组除外）时才短路
    if (appStore.navLoadedForSite === siteCode && appStore.navTreeList.length > 0) {
      return appStore.navTreeList
    }
    let fetcher = navTreeFetchers.get(nuxtApp)
    if (!fetcher) {
      fetcher = () => fetchCategoryTree($api(nuxtApp))
      navTreeFetchers.set(nuxtApp, fetcher)
    }
    const { promise, entry } = cached(navTreeCache, siteCode, async () => {
      const data = await fetcher!()
      // 竞争防护：仅当请求发起时站点仍是当前活动站点才写入 Store
      if (siteContext.site.value.siteCode === siteCode) {
        appStore.setNavTree(siteCode, data)
      }
      return data
    })
    await promise
    // 缓存命中必须用该站点缓存的 list 恢复 Store，不用 Store 当前数据
    const list = entry.list ?? []
    // 竞争防护：仅当请求对应站点仍是当前活动站点时才允许更新当前 Store
    if (currentSiteCode.value === siteCode) {
      appStore.setNavTree(siteCode, list)
    }
    return list
  }

  const loadArticleCategories = async (
    siteCode: SiteCode = currentSiteCode.value
  ): Promise<ArticleCategory[]> => {
    if (
      appStore.articleCategoryLoadedForSite === siteCode &&
      appStore.articleCategoryList.length > 0
    ) {
      return appStore.articleCategoryList
    }
    let fetcher = articleFetchers.get(nuxtApp)
    if (!fetcher) {
      fetcher = () => fetchArticleCategoryTree($api(nuxtApp))
      articleFetchers.set(nuxtApp, fetcher)
    }
    const { promise, entry } = cached(articleCategoryCache, siteCode, async () => {
      const data = await fetcher!()
      if (siteContext.site.value.siteCode === siteCode) {
        appStore.setArticleCategories(siteCode, data)
      }
      return data
    })
    await promise
    const list = entry.list ?? []
    if (currentSiteCode.value === siteCode) {
      appStore.setArticleCategories(siteCode, list)
    }
    return list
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

