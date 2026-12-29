import type { SiteCode } from '~/types'
import type { ApiClient } from '~/types/api'
import type {
  HomeAboveFoldData,
  HomeBannerDevice,
  HomeBannerItem,
  HomeBannerType,
  HomeSectionFetchStatus,
} from '~/types/home'
import { unwrapApiData } from '~/stores/app'

export const HOME_BANNER_LIST_URL = '/shop/pm/banner/list'

/**
 * 首页首屏并行请求预算（约 3 秒目标内留出渲染余量）：
 * - GET 重试次数显式设为 0（不重试，避免慢响应翻倍拖垮 SSR TTFB）；
 * - POST 永不自动重试（首页首屏无 POST 请求）。
 */
export const HOME_ABOVE_FOLD_TIMEOUT_MS = 2800
export const HOME_GET_MAX_RETRIES = 0

export interface FetchHomeBannersParams {
  type: HomeBannerType
  device: HomeBannerDevice
  exNation: '0' | '1'
  timeoutMs?: number
  signal?: AbortSignal
}

export interface FetchHomeBannersResult {
  items: HomeBannerItem[]
  status: HomeSectionFetchStatus
  error?: string
}

export const normalizeBannerItem = (raw: unknown, fallbackIndex: number): HomeBannerItem | null => {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  const imgUrl = typeof rec.imgUrl === 'string' ? rec.imgUrl.trim() : ''
  if (!imgUrl) return null
  const url = typeof rec.url === 'string' ? rec.url.trim() : ''
  const pagePlusImage = typeof rec.pagePlusImage === 'string' && rec.pagePlusImage.trim()
    ? rec.pagePlusImage.trim()
    : undefined
  const title = typeof rec.title === 'string' && rec.title.trim()
    ? rec.title.trim()
    : (typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : undefined)
  const alt = typeof rec.alt === 'string' && rec.alt.trim() ? rec.alt.trim() : title
  const rawId = rec.id
  const id = typeof rawId === 'string' || typeof rawId === 'number'
    ? rawId
    : `banner-${fallbackIndex}`
  return {
    id,
    imgUrl,
    url,
    ...(pagePlusImage ? { pagePlusImage } : {}),
    ...(title ? { title } : {}),
    ...(alt ? { alt } : {}),
  }
}

export const unwrapBannerRawList = (raw: unknown): unknown[] => {
  const unwrapped = unwrapApiData(raw)
  if (Array.isArray(unwrapped)) return unwrapped
  if (unwrapped && typeof unwrapped === 'object' && Array.isArray((unwrapped as { rows?: unknown }).rows)) {
    return (unwrapped as { rows: unknown[] }).rows
  }
  return []
}

export const normalizeBannerList = (raw: unknown): HomeBannerItem[] => {
  const list = unwrapBannerRawList(raw)
  const out: HomeBannerItem[] = []
  for (let i = 0; i < list.length; i += 1) {
    const item = normalizeBannerItem(list[i], i)
    if (item) out.push(item)
  }
  return out
}

/**
 * 严格按旧站广告逻辑（src/views/index.vue）：type=2 先取原始数组第 1 项，
 * 若首项缺失或 imgUrl 为空，返回 null，绝不用第 2 项补位。
 */
export const normalizeFirstAdItem = (raw: unknown): HomeBannerItem | null => {
  const list = unwrapBannerRawList(raw)
  if (list.length === 0) return null
  return normalizeBannerItem(list[0], 0)
}

/**
 * 对照旧站 src/api/shop/common.ts getBannerListIndex：
 * GET /shop/pm/banner/list，isToken: false，query 传 type (1|2)、device (pc|mobile)、exNation ("0"|"1")。
 * 单侧失败不抛未捕获异常，返回 status='error' 以便并行另一侧继续展示。
 * type=1 返回有效轮播数组；type=2 严格仅取原始第 1 项（首项无图则为空降级，不拿第 2 项补位）。
 */
export const fetchHomeBanners = async (
  api: Pick<ApiClient, 'get'>,
  params: FetchHomeBannersParams
): Promise<FetchHomeBannersResult> => {
  const timeoutMs = params.timeoutMs ?? HOME_ABOVE_FOLD_TIMEOUT_MS
  try {
    const response = await api.get(HOME_BANNER_LIST_URL, {
      withToken: false,
      query: {
        type: params.type,
        device: params.device,
        exNation: params.exNation,
      },
      timeout: timeoutMs,
      fetchOptions: {
        retry: HOME_GET_MAX_RETRIES,
        ...(params.signal ? { signal: params.signal } : {}),
      },
    })
    if (params.type === 2) {
      const firstAd = normalizeFirstAdItem(response)
      return {
        items: firstAd ? [firstAd] : [],
        status: firstAd ? 'ok' : 'empty',
      }
    }
    const items = normalizeBannerList(response)
    return {
      items,
      status: items.length > 0 ? 'ok' : 'empty',
    }
  } catch (err: unknown) {
    return {
      items: [],
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

export interface FetchHomeAboveFoldParams {
  siteCode: SiteCode
  siteId: 0 | 1
  device: HomeBannerDevice
  timeoutMs?: number
  signal?: AbortSignal
}

/**
 * 并行拉取首页顶部轮播（type=1，取数组）与顶部广告（type=2，取首项）。
 * 使用统一 AbortController 管控总等待预算，单侧失败保留另一侧结果。
 */
export const fetchHomeAboveFold = async (
  api: Pick<ApiClient, 'get'>,
  params: FetchHomeAboveFoldParams
): Promise<HomeAboveFoldData> => {
  const timeoutMs = params.timeoutMs ?? HOME_ABOVE_FOLD_TIMEOUT_MS
  const exNation: '0' | '1' = params.siteId === 1 ? '1' : '0'
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (params.signal) {
    if (params.signal.aborted) controller.abort()
    else params.signal.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const [bannerRes, adRes] = await Promise.all([
      fetchHomeBanners(api, {
        type: 1,
        device: params.device,
        exNation,
        timeoutMs,
        signal: controller.signal,
      }),
      fetchHomeBanners(api, {
        type: 2,
        device: params.device,
        exNation,
        timeoutMs,
        signal: controller.signal,
      }),
    ])

    return {
      siteCode: params.siteCode,
      siteId: params.siteId,
      device: params.device,
      banners: bannerRes.items,
      advertisement: adRes.items[0] ?? null,
      bannersStatus: bannerRes.status,
      adStatus: adRes.status,
    }
  } finally {
    clearTimeout(timer)
    if (params.signal) {
      params.signal.removeEventListener('abort', onExternalAbort)
    }
  }
}
