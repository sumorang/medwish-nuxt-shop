import type { ApiClient, ApiRequestConfig } from '~/types/api'
import type { HomeBannerDevice } from '~/types/home'
import { createApiDeadline, DEFAULT_API_TIMEOUT_MS } from '../../config/api'

type RecordValue = Record<string, unknown>
export type HomeSiteId = 0 | 1
export interface HomeContentScope { siteId: HomeSiteId; device: HomeBannerDevice }
export interface HomeProduct {
  id: string; name: string; model: string; image: string; langCode: string; productTypes: string
  productPrice: number | null; activityPrice: number | null; activityId: string; isPrivate: boolean
}
export interface HomeActivity { id: number; title: string; description: string; discount: number | null; products: HomeProduct[] }
export interface HomeSolution { id: string; name: string; image: string; categories: string[]; products: HomeProduct[] }
export interface HomeBrand { id: string; name: string; image: string }
export interface HomeNews { id: string; title: string; image: string; langCode: string; webUrl: string }
export interface HomeCertificate { id: string; image: string; url: string }
export interface HomePage<T> { items: T[]; total: number }
export const HOME_CONTENT_TIMEOUT_MS = DEFAULT_API_TIMEOUT_MS
export const HOME_CONTENT_API = {
  activity: '/shop/pm/activity/list/productList',
  solution: '/shop/pm/hospitalSolution/list',
  brand: '/shop/pm/brand/list',
  product: '/shop/pm/product/list',
  news: '/shop/pm/article/list',
  dict: '/system/dict/data/type/',
} as const

const record = (value: unknown): RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {}
const str = (value: unknown): string => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
const positive = (value: unknown): number | null => {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}
export const safeHomeMedia = (value: unknown): string => {
  const url = str(value)
  if (/^\/(?![\/\\])/.test(url)) return url
  try { const parsed = new URL(url); return /^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password ? url : '' } catch { return '' }
}
export const homeResponseData = (value: unknown): unknown => {
  const obj = record(value)
  return 'data' in obj ? obj.data : value
}
const list = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value
  const obj = record(value)
  if (Array.isArray(obj.rows)) return obj.rows
  const data = homeResponseData(value)
  if (Array.isArray(data)) return data
  const nested = record(data)
  return Array.isArray(nested.rows) ? nested.rows : []
}
const products = (value: unknown): HomeProduct[] => list(value).flatMap(raw => {
  const p = record(raw)
  const id = str(p.productId) || str(p.id)
  if (!id) return []
  return [{
    id, name: str(p.productName), model: str(p.productModel), image: safeHomeMedia(p.mainImgUrl),
    langCode: str(p.langCode), productTypes: str(p.productTypes),
    productPrice: positive(p.productPrice), activityPrice: positive(p.activityPrice),
    activityId: str(record(p.activityVo).id), isPrivate: str(p.isPrivate) === '1',
  }]
})
const option = (signal: AbortSignal, withToken: boolean): ApiRequestConfig => ({
  withToken, timeout: HOME_CONTENT_TIMEOUT_MS,
  // ofetch skips its own timeout when a caller supplies a signal. Compose both deadlines.
  fetchOptions: { retry: 0, signal: createApiDeadline(HOME_CONTENT_TIMEOUT_MS, signal) },
})
type Api = Pick<ApiClient, 'get' | 'post'>

// The homepage renders after hydration; backend data is kept in the page instance,
// never in a shared SSR cache. Legacy prices are integer cents, not dollars.
export const homeActivityIds = (siteId: HomeSiteId): number[] => siteId === 1 ? [19, 15] : [1, 2, 3, 15]
export const HOME_PC_PAGE_SIZES = [10, 20, 30, 50] as const
export const homeRecommendationPageSize = (device: HomeBannerDevice) => device === 'pc' ? 10 : 20
export const homeNewsIds = (device: HomeBannerDevice): string[] => device === 'pc' ? ['2', '1'] : ['2']
export const homeActivityTarget = (activity: HomeActivity) => activity.id === 2
  ? { path: '/ce-product' }
  : activity.id === 3
    ? { path: '/fda-product' }
    : { path: '/product', query: { pageFlag: 'index', flag: 'index', id: String(activity.id === 19 ? 1 : activity.id), titleName: activity.title, breadcrumbStr: activity.title } }

export async function fetchHomeActivity(api: Api, scope: HomeContentScope, id: number, signal: AbortSignal): Promise<HomeActivity> {
  const raw = record(homeResponseData(await api.get(HOME_CONTENT_API.activity, {
    ...option(signal, true), query: { id, exNation: String(scope.siteId) },
  })))
  return { id, title: str(raw.activityName), description: str(raw.description), discount: positive(raw.discount), products: products(raw.productVoList) }
}
export async function fetchHomeSolutions(api: Api, signal: AbortSignal): Promise<HomeSolution[]> {
  const raw = await api.post(HOME_CONTENT_API.solution, {}, option(signal, false))
  return list(raw).flatMap(value => {
    const row = record(value)
    const id = str(row.solutionId)
    if (!id) return []
    return [{ id, name: str(row.solutionName), image: safeHomeMedia(row.imgUrl),
      categories: list(row.categoryVoList).map(x => str(record(x).categoryName)).filter(Boolean).slice(0, 3),
      products: products(row.productVoList).slice(0, 3) }]
  }).slice(0, 8)
}
export async function fetchHomeBrands(api: Api, scope: HomeContentScope, signal: AbortSignal): Promise<HomeBrand[]> {
  const limit = scope.device === 'pc' ? 12 : 6
  const raw = await api.post(HOME_CONTENT_API.brand, { type: 1, pageNum: 1, pageSize: limit, status: '1', exNation: String(scope.siteId) }, option(signal, true))
  return list(raw).flatMap(value => {
    const row = record(value)
    const id = str(row.id)
    return id ? [{ id, name: str(row.name), image: safeHomeMedia(row.logoUrl) }] : []
  }).slice(0, limit)
}
export async function fetchHomeRecommendations(api: Api, scope: HomeContentScope, pageNum: number, signal: AbortSignal, requestedSize = homeRecommendationPageSize(scope.device)): Promise<HomePage<HomeProduct>> {
  const pageSize = scope.device === 'pc' && HOME_PC_PAGE_SIZES.some(size => size === requestedSize) ? requestedSize : homeRecommendationPageSize(scope.device)
  const raw = await api.post(HOME_CONTENT_API.product, { pageNum, pageSize, userId: '', exNation: String(scope.siteId) }, option(signal, true))
  const items = products(raw).slice(0, pageSize)
  const total = positive(record(raw).total ?? record(homeResponseData(raw)).total) ?? items.length
  return { items, total }
}
export async function fetchHomeNews(api: Api, scope: HomeContentScope, articleType: string, signal: AbortSignal): Promise<HomeNews[]> {
  const pageSize = scope.device === 'pc' ? 8 : 6
  const raw = await api.post(HOME_CONTENT_API.news, { pageNum: 1, pageSize, articleType }, option(signal, false))
  return list(raw).flatMap(value => {
    const row = record(value)
    const id = str(row.articleId) || str(row.id)
    return id ? [{ id, title: str(row.title), image: safeHomeMedia(row.mainImgUrl), langCode: str(row.langCode), webUrl: safeHomeMedia(row.webUrl) }] : []
  }).slice(0, pageSize)
}
export async function fetchHomeCertificates(api: Api, kind: 'index_join' | 'index_join_sp', signal: AbortSignal): Promise<HomeCertificate[]> {
  const raw = await api.get(HOME_CONTENT_API.dict + kind, option(signal, true))
  return list(raw).flatMap(value => {
    const row = record(value)
    const image = safeHomeMedia(row.dictLabel)
    return image ? [{ id: str(row.dictValue) || image, image, url: safeHomeMedia(row.remark) }] : []
  })
}
