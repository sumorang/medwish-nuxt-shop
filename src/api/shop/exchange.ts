import type { ApiClient, ApiRequestConfig } from '~/types/api'
import type { SupportedCurrency } from '~/types/shop'
import { unwrapApiData } from '~/stores/app'

export const EXCHANGE_RATE_URL = '/shop/pm/rates/getLatest'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/**
 * 最新汇率（旧站 api/shop/common.ts getExchangerate，第 1042-1048 行）：
 * GET /shop/pm/rates/getLatest?baseCurrency=USD&targetCurrency=MXN
 * 旧站该函数未声明 headers（无 isToken 标记），request 默认不附加 Token 头；
 * 已批准方案接口表亦写明 withToken:false，故显式关闭带 token。
 * 不传 exNation。返回 null 表示失败 / 字段非法，调用方保留兜底汇率。
 */
export const fetchLatestExchangeRate = async (
  api: Pick<ApiClient, 'get'>,
  baseCurrency: SupportedCurrency = 'USD',
  targetCurrency: SupportedCurrency = 'MXN',
  options: Omit<ApiRequestConfig, 'query' | 'params' | 'body'> = {}
): Promise<number | null> => {
  try {
    const response = await api.get(EXCHANGE_RATE_URL, {
      query: { baseCurrency, targetCurrency },
      withToken: false,
      ...options
    })
    const data = unwrapApiData(response)
    if (!isRecord(data)) return null
    const rate = data.exchangeRate
    if (typeof rate === 'number') return Number.isFinite(rate) && rate > 0 ? rate : null
    if (typeof rate === 'string' && rate.trim() !== '') {
      const parsed = Number(rate)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    }
    return null
  } catch {
    return null
  }
}
