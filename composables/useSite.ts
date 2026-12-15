import type { RequestSiteContext, SiteConfig } from '~/types'
import { SITE_DEFINITIONS } from '~/config/sites'

/**
 * 新旧模型兼容边界（唯一转换函数）：
 * RequestSiteContext 是服务端每请求计算的唯一事实源；
 * SiteConfig 仅保留旧页面需要的只读子集，所有字段直接来自同一个 RequestSiteContext，不独立维护状态。
 */
export const toSiteConfig = (context: RequestSiteContext): SiteConfig => ({
  siteId: context.siteId,
  siteCode: context.siteCode,
  siteName: context.siteName,
  basePath: context.requestBasePath,
  language: context.language,
  currency: context.currency
})

const createFallbackContext = (): SiteConfig => {
  const main = SITE_DEFINITIONS.main
  return {
    siteId: main.siteId,
    siteCode: main.siteCode,
    siteName: main.siteName,
    basePath: main.routePrefix,
    language: main.language,
    currency: main.currency
  }
}

/**
 * 站点信息 composable
 * SSR：从 event.context.site（RequestSiteContext）派生；CSR：从 payload 反序列化的 useState 读取同一值。
 */
export const useSite = () => {
  const site = useState<SiteConfig>('site', () => {
    if (import.meta.server) {
      const context = useRequestEvent()?.context?.site
      return context ? toSiteConfig(context) : createFallbackContext()
    }
    return createFallbackContext()
  })

  // SSR 首屏下发运行时 MX 独立域名白名单，供客户端插件在 SPA 路由切换时识别独立域名
  if (import.meta.server) {
    const mxHosts = useRequestEvent()?.context?.mxAllowedHosts
    if (mxHosts) {
      useState<string[]>('mx-allowed-hosts', () => mxHosts).value = mxHosts
    }
  }

  const isMain = computed(() => site.value.siteId === 0)
  const isMx = computed(() => site.value.siteId === 1)

  return { site, isMain, isMx }
}
