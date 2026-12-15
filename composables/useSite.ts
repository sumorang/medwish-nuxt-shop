import { useRequestEvent, useState } from '#app'
import { computed } from 'vue'
import { SITE_DEFINITIONS } from '~/config/sites'
import { normalizeSiteEnvironment } from '~/utils/site'
import type { RequestSiteContext, SiteConfig, SiteEnvironment } from '~/types'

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
 * 全局站点上下文初始化（唯一入口）
 *
 * SSR 时从 server/middleware/site.ts 写入的 event.context.site / siteEnv / mxAllowedHosts 读取同一请求上下文，
 * 同步初始化 'site'、'request-site-context'、'site-env'、'mx-allowed-hosts' 四个 useState（不修改 runtimeConfig）。
 * 不依赖任何业务页面是否调用 useSitePath()；未调用 useSite() 的纯静态组件页面也会由 app.vue 触发初始化。
 */
export const useSite = () => {
  const config = useRuntimeConfig()
  const requestContext = useState<RequestSiteContext | null>('request-site-context', () => null)
  const mxAllowedHosts = useState<string[]>('mx-allowed-hosts', () => [])
  const siteEnv = useState<SiteEnvironment>(
    'site-env',
    () => normalizeSiteEnvironment(config.public.siteEnv)
  )
  const site = useState<SiteConfig>('site', () => createFallbackContext())

  if (import.meta.server) {
    const event = useRequestEvent()
    const context = event?.context?.site
    if (context) {
      requestContext.value = context
      site.value = toSiteConfig(context)
    }
    if (event?.context?.siteEnv) {
      siteEnv.value = event.context.siteEnv
    }
    mxAllowedHosts.value = [...(event?.context?.mxAllowedHosts ?? [])]
  }

  const isMain = computed(() => site.value.siteId === 0)
  const isMx = computed(() => site.value.siteId === 1)

  return { site, siteEnv, isMain, isMx, requestContext, mxAllowedHosts }
}
