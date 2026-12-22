import type { ApiClient, ApiRequestConfig } from '~/types/api'
import type { ArticleCategory } from '~/stores/app'
import { normalizeArticleCategoryList, unwrapApiData } from '~/stores/app'

export const ARTICLE_CATEGORY_TREE_URL = '/shop/pm/articleCategory/listTree'

/**
 * Footer 文章分类（旧站 api/shop/common.ts getCategorynewsList）：
 * GET /shop/pm/articleCategory/listTree，isToken:false 且不传 exNation。
 * 失败时返回空数组，不阻断 SSR。
 */
export const fetchArticleCategoryTree = async (
  api: Pick<ApiClient, 'get'>,
  options: Omit<ApiRequestConfig, 'query' | 'params' | 'body'> = {}
): Promise<ArticleCategory[]> => {
  try {
    const response = await api.get(ARTICLE_CATEGORY_TREE_URL, { withToken: false, ...options })
    return normalizeArticleCategoryList(unwrapApiData(response))
  } catch {
    return []
  }
}
