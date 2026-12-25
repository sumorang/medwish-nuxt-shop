import type { SiteCode } from '~/types'
import type { SupportedCurrency } from '~/types/shop'
import { useAppStore } from '~/stores/app'
import { fetchLatestExchangeRate } from '~/api/shop/exchange'
import {
  CURRENCY_COOKIE_PATH,
  SITE_CURRENCY_COOKIE,
  readCookieValueSafely,
  resolveSiteCurrency
} from '~/utils/price'
import { useSite } from '~/composables/useSite'

const isSupportedCurrency = (value: unknown): value is SupportedCurrency =>
  value === 'USD' || value === 'MXN'

/** 读取站点币种 Cookie（SSR 基于请求上下文 / 客户端基于 document.cookie），非法编码安全回退 null */
const readSiteCurrencyCookie = (siteCode: SiteCode): string | null => {
  const name = SITE_CURRENCY_COOKIE[siteCode]
  if (import.meta.server) {
    const headers = useRequestHeaders(['cookie'])
    return readCookieValueSafely(headers.cookie, name)
  }
  if (typeof document === 'undefined') return null
  return readCookieValueSafely(document.cookie, name)
}

/** 写入站点币种 Cookie（path '/'），不设置 Domain */
const writeSiteCurrencyCookie = (siteCode: SiteCode, currency: SupportedCurrency) => {
  if (typeof document === 'undefined') return
  document.cookie = `${SITE_CURRENCY_COOKIE[siteCode]}=${encodeURIComponent(currency)}; path=${CURRENCY_COOKIE_PATH}`
}

/**
 * B1.5 站点币种协调 composable：
 * - SSR 首渲染直接读请求 Cookie，Hydration 与 SSR 一致，无币种闪烁；
 * - 切换币种写入当前站点独立 Cookie（显式 path:'/'），不触碰另一站点 Cookie；
 * - Main/MX 切换时各自恢复自己的 Cookie 偏好，缺失/非法回退站点默认币种；
 * - Store 自身不读写 Cookie，保持 SSR 安全。
 */
export function useSiteCurrency() {
  const { site } = useSite()
  const appStore = useAppStore()
  const { $api } = useNuxtApp()

  const currentSiteCode = computed(() => site.value.siteCode as SiteCode)

  const initializeCurrencyForSite = (
    siteCode: SiteCode = currentSiteCode.value,
    preferred?: SupportedCurrency | null
  ): SupportedCurrency => {
    const cookieValue = preferred ?? readSiteCurrencyCookie(siteCode)
    const currency = resolveSiteCurrency(siteCode, cookieValue)
    appStore.ensureCurrencyForSite(siteCode, currency)
    appStore.markCurrencyPersisted(siteCode, currency)
    return currency
  }

  const changeSiteCurrency = (currency: SupportedCurrency): boolean => {
    if (!isSupportedCurrency(currency)) return false
    appStore.changeCurrency(currency)
    appStore.markCurrencyTouched(currentSiteCode.value, currency)
    // 写入当前站点对应 Cookie（path '/'），另一站点 Cookie 保持不变
    writeSiteCurrencyCookie(currentSiteCode.value, currency)
    appStore.markCurrencyPersisted(currentSiteCode.value, currency)
    return true
  }

  /** 客户端挂载后拉取一次汇率（withToken 默认），失败静默保留兜底 20 */
  const refreshExchangeRate = async (
    baseCurrency: SupportedCurrency = 'USD',
    targetCurrency: SupportedCurrency = 'MXN'
  ): Promise<boolean> => {
    if (import.meta.server) return false
    if (appStore.exchangeRateLoading || appStore.exchangeRateLoaded) return appStore.exchangeRateLoaded
    appStore.setExchangeRateLoading(true)
    try {
      const rate = await fetchLatestExchangeRate($api, baseCurrency, targetCurrency)
      const applied = rate !== null ? appStore.applyExchangeRate(targetCurrency, rate) : false
      if (applied) appStore.setExchangeRateLoaded(true)
      return applied
    } finally {
      appStore.setExchangeRateLoading(false)
    }
  }

  return {
    initializeCurrencyForSite,
    changeSiteCurrency,
    refreshExchangeRate,
  }
}
