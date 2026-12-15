import type { Router, RouteLocationNormalizedLoaded, RouteRecordNormalized } from 'vue-router'
import { useRuntimeConfig } from '#app'
import { resolveClientSiteContext } from '~/utils/site'
import { toSiteConfig, useSite } from '~/composables/useSite'

const isMxRouteRecord = (route: RouteLocationNormalizedLoaded): boolean =>
  route.matched.some((record: RouteRecordNormalized) => record.meta?.site === 'mx')

/**
 * 客户端 SPA 路由切换站点上下文同步插件
 *
 * 机制：
 * 1. 插件启动时主动调用 useSite()，确保 SSR 序列化的完整上下文（request-site-context / site-env / mx-allowed-hosts / site）
 *    在首次执行时即完成初始化，不再因上下文为空直接退出，也不依赖业务页面是否调用 useSitePath()。
 * 2. 在 router.afterEach 中且仅当导航未失败（!failure）时提交目标站点上下文，避免被取消/失败导航污染当前状态。
 * 3. 保留 page:finish 作为浏览器前进/后退与异步 chunk 加载完成后的必要兜底。
 * 4. siteEnv 与 MX 独立域名白名单统一读取 SSR 下发的 useState('site-env') 与 useState('mx-allowed-hosts')，与服务端同源。
 */
export default defineNuxtPlugin((nuxtApp) => {
  const { site, siteEnv, requestContext, mxAllowedHosts } = useSite()
  const router = nuxtApp.$router as unknown as Router

  const syncContext = (fullPath: string, isMxRoute: boolean) => {
    const current = requestContext.value
    if (!current) return

    const effectiveMxHosts = mxAllowedHosts.value
    const environment = siteEnv.value

    const next = resolveClientSiteContext({
      host: window.location.host,
      fullPath,
      isMxRoute,
      currentContext: current,
      environment,
      extraMxHosts: effectiveMxHosts
    })

    requestContext.value = next
    site.value = toSiteConfig(next)
  }

  // 仅在导航成功完成后提交站点上下文；被取消、重复或出错的导航（failure）不更新
  router.afterEach((to, _from, failure) => {
    if (failure) return
    syncContext(to.fullPath, isMxRouteRecord(to))
  })

  // 兜底：浏览器前进/后退或动态 chunk 加载完成后，确保当前路由与上下文一致
  nuxtApp.hooks.hook('page:finish', () => {
    const route = router.currentRoute.value
    syncContext(route.fullPath, isMxRouteRecord(route))
  })
})
