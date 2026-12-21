import { defineStore } from 'pinia'
import { SITE_DEFINITIONS } from '~/config/sites'
import type { SiteCode, SupportedCurrency } from '~/types/shop'

interface AppState {
  // 以下字段供 M3.4.x SSR 隔离测试夹具使用
  count: number
  requestCount: number
  instanceId: string
  siteCode: SiteCode | null
  // B1.1 币种基础内存状态（B1.5 接入 Cookie 持久化与汇率）
  currency: SupportedCurrency
  currencyInitializedForSite: SiteCode | null
}

export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    count: 0,
    requestCount: 0,
    instanceId: '',
    siteCode: null,
    currency: 'USD',
    currencyInitializedForSite: null,
  }),

  actions: {
    increment() {
      this.count += 1
      this.requestCount += 1
    },
    initInstance() {
      this.instanceId = `instance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    },
    /**
     * B1.1：按站点初始化默认币种（仅内存状态，不读写 Cookie）。
     * 同一站点重复调用不会覆盖用户当前会话内的选择；切换站点时重置为新站点默认币种。
     */
    ensureCurrencyForSite(siteCode: SiteCode) {
      if (this.currencyInitializedForSite !== siteCode) {
        this.currency = SITE_DEFINITIONS[siteCode].currency
        this.currencyInitializedForSite = siteCode
        this.siteCode = siteCode
      }
    },
    changeCurrency(currency: SupportedCurrency) {
      if (currency === 'USD' || currency === 'MXN') {
        this.currency = currency
      }
    },
  },
})
