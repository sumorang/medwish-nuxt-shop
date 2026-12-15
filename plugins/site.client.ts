import { parseMxHosts, resolveClientSiteContext } from '~/utils/site'
import { toSiteConfig } from '~/composables/useSite'
import type { RequestSiteContext, SiteConfig, SiteEnvironment } from '~/types'

/**
 * 客户端 SPA 路由切换站点上下文同步插件
 *
 * 背景：
 * SSR 时 server/middleware/site.ts 每请求计算 event.context.site 并序列化到 useState；
 * 但客户端 NuxtLink / router.push() 无刷新切换路由时不会重新执行服务端中间件，
 * 若仅依赖首次 SSR 的 useState，从主站 / 进入 /mx/（或反向返回）会导致站点上下文滞留。
 *
 * 机制：
 * 1. pages:extend 克隆 MX 路由时写入 meta.site = 'mx'（含全部子路由），不修改业务页面源码
 * 2. 客户端 router.beforeResolve 在导航确认前同步触发，读取目标路由 to.matched 中的 meta.site
 * 3. 根据目标路由 meta.site 与当前浏览器真实 Host 调用纯函数 resolveClientSiteContext：
 *    - 主站 / → /mx/：siteId 0→1，requestBasePath ''→'/mx'
 *    - MX /mx/ → 主站 /：siteId 1→0，requestBasePath '/mx'→''
 *    - MX 独立域名（mx.medwish.test/）：目标路由无 meta.site 时仍按 mx-host 保持 MX，requestBasePath=''
 * 4. 同步更新同一个 useState('request-site-context') 与 useState('site')，useSite() / useSitePath() 立即响应更新
 */
export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig()
  const requestContext = useState<RequestSiteContext | null>('request-site-context', () => null)
  const site = useState<SiteConfig | null>('site', () => null)
  const mxAllowedHosts = useState<string[]>('mx-allowed-hosts', () => [])
  // Nitro applyEnv 对数组类型直接赋环境变量字符串，统一用 parseMxHosts 规范化
  const runtimeMxHosts = parseMxHosts(config.public.mxAllowedHosts as unknown as string | string[])
  const effectiveMxHosts = [...new Set([...mxAllowedHosts.value, ...runtimeMxHosts])]

  const syncContext = (fullPath: string, isMxRoute: boolean) => {
    const current = requestContext.value
    if (!current) return

    const next = resolveClientSiteContext({
      host: window.location.host,
      fullPath,
      isMxRoute,
      currentContext: current,
      environment: config.public.siteEnv as SiteEnvironment,
      extraMxHosts: effectiveMxHosts
    })

    requestContext.value = next
    site.value = toSiteConfig(next)
  }

  // beforeResolve 在导航确认前执行（含目标路由 meta.site）
  nuxtApp.$router.beforeResolve((to) => {
    syncContext(to.fullPath, to.matched.some((record) => record.meta?.site === 'mx'))
  })

  // 兜底：浏览器前进/后退或动态 chunk 加载完成后，确保当前路由与上下文一致
  nuxtApp.hooks.hook('page:finish', () => {
    const route = nuxtApp.$router.currentRoute.value
    syncContext(route.fullPath, route.matched.some((record) => record.meta?.site === 'mx'))
  })
})
