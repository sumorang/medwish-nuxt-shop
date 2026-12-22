import type { ApiClient, ApiRequestConfig } from '~/types/api'
import type { NavTreeNode } from '~/stores/app'
import { normalizeNavTreeList, unwrapApiData } from '~/stores/app'

export const CATEGORY_TREE_URL = '/shop/pm/productType/ProductTypeTree'

/**
 * 公共分类树（旧站 api/shop/common.ts getNavAllTree）：
 * GET /shop/pm/productType/ProductTypeTree，isToken:false 且不传 exNation。
 * 失败时返回空数组，不阻断 SSR。
 */
export const fetchCategoryTree = async (
  api: Pick<ApiClient, 'get'>,
  options: Omit<ApiRequestConfig, 'query' | 'params' | 'body'> = {}
): Promise<NavTreeNode[]> => {
  try {
    const response = await api.get(CATEGORY_TREE_URL, { withToken: false, ...options })
    return normalizeNavTreeList(unwrapApiData(response))
  } catch {
    return []
  }
}
