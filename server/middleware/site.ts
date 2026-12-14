import { getRequestHeader, getRequestURL, sendRedirect, setHeader } from 'h3'
import { isNuxtInternalPath, resolveSiteContext } from '~/utils/site'
import type { SiteEnvironment } from '~/types'

/**
 * 站点识别中间件（服务端，每请求独立执行）
 *
 * 数据流：
 * 1. 读取 Nginx 入口已按 server_name 匹配并覆盖的 Host 头（默认不信任客户端可伪造的 X-Forwarded-Host）
 * 2. 读取服务端私有 runtimeConfig.siteEnv 与 mxAllowedHosts，以及公开的 siteOrigin
 * 3. 调用 resolveSiteContext 计算请求级上下文，写入 event.context.site
 *    （Nuxt 404/500 内部子请求 /__nuxt_error?url=... 会还原原始路径计算上下文，且不重复输出响应头）
 * 4. 页面请求（GET/HEAD）：/mx 308 规范化到 /mx/；staging / 未知 Host 输出 X-Robots-Tag: noindex, nofollow
 * 5. 静态资源 / _nuxt / api / dev-api / 非 GET/HEAD：仅挂载只读上下文，不输出页面 SEO / noindex / 重定向
 *
 * 注意：本模块无任何模块级可变请求状态，并发请求互不污染。
 */
export default defineEventHandler((event) => {
  const url = getRequestURL(event)

  // Nuxt 3 在 SSR 渲染 404/500 时，会通过内部子请求 /__nuxt_error?url=<原始URL> 重新渲染 error.vue，
  // 该子请求拥有独立的 event.context，需从 query.url 还原原始路径，避免错误页被识别为主站 /__nuxt_error。
  const isErrorSubRequest = url.pathname === '/__nuxt_error'
  const originalUrl = isErrorSubRequest ? url.searchParams.get('url') : null
  const effectiveUrl = originalUrl && originalUrl.startsWith('/')
    ? originalUrl
    : url.pathname + url.search

  const config = useRuntimeConfig()
  const method = event.method.toUpperCase()
  // 可信入口代理（Nginx）已通过 server_name 匹配并用 proxy_set_header Host $host 覆盖 Host
  const host = getRequestHeader(event, 'host')

  const envMxHosts = (process.env.NUXT_MX_HOSTS || '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean)

  const resolved = resolveSiteContext({
    host,
    url: effectiveUrl,
    environment: config.siteEnv as SiteEnvironment,
    canonicalOrigin: config.public.siteOrigin,
    extraMxHosts: [...config.mxAllowedHosts, ...envMxHosts]
  })

  event.context.site = isErrorSubRequest ? { ...resolved, isPageRequest: true } : resolved

  // Nuxt 内部子请求、非页面请求（/_nuxt、/api、/dev-api、robots.txt、favicon、图片/JS/CSS 等）不输出跳转或 SEO 响应头
  if (isErrorSubRequest || isNuxtInternalPath(url.pathname) || !resolved.isPageRequest || (method !== 'GET' && method !== 'HEAD')) {
    return
  }

  // /mx 统一 308 到 /mx/（与 Vue Router 尾斜杠规范一致，避免双 200 重复 URL）
  if (resolved.siteCode === 'mx' && resolved.requestPath === '/mx') {
    return sendRedirect(event, `/mx/${url.search}`, 308)
  }

  if (resolved.robotsDirective) {
    setHeader(event, 'X-Robots-Tag', resolved.robotsDirective)
  }
})
