import { getRequestHeader, getRequestURL, sendRedirect, setHeader } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  assertDevMxHosts,
  isNuxtInternalPath,
  normalizeSiteEnvironment,
  parseMxHosts,
  resolveSiteContext
} from '~/utils/site'

/**
 * NUXT_MX_HOSTS 与兼容别名 NUXT_SITE_ENV 在 Nitro 进程启动加载本模块时解析一次（部署环境在启动前设置即可生效，无需重新 build），
 * 避免每次请求重复解析环境变量；模块内无常量以外的可变状态。
 * 注意：NUXT_PUBLIC_SITE_ENV 由 Nitro useRuntimeConfig(event) 在启动时读取，这里仅保留 NUXT_SITE_ENV 兼容别名，
 * 并确保未设置 NUXT_SITE_ENV 时不以构建期默认值覆盖启动时的 NUXT_PUBLIC_SITE_ENV。
 */
const STARTUP_ENV = process.env.NUXT_SITE_ENV?.trim()
  ? normalizeSiteEnvironment(process.env.NUXT_SITE_ENV)
  : undefined
const STARTUP_MX_HOSTS = parseMxHosts(
  process.env.NUXT_PUBLIC_MX_ALLOWED_HOSTS
  || process.env.NUXT_MX_HOSTS
  || process.env.NUXT_MX_ALLOWED_HOSTS
)
if (STARTUP_ENV) {
  assertDevMxHosts(STARTUP_MX_HOSTS, STARTUP_ENV)
}

/**
 * 站点识别中间件（服务端，每请求独立执行）
 *
 * 数据流：
 * 1. 读取 Nginx 入口已按 server_name 匹配并覆盖的 Host 头（默认不信任客户端可伪造的 X-Forwarded-Host）
 * 2. 使用 useRuntimeConfig(event) 读取当前请求的运行时配置，合并启动时解析的 NUXT_SITE_ENV / NUXT_MX_HOSTS
 *    与 NUXT_PUBLIC_SITE_ENV / NUXT_PUBLIC_MX_ALLOWED_HOSTS，确保 SSR 与客户端 SPA 环境判断一致
 * 3. 调用 resolveSiteContext 计算请求级上下文，写入 event.context.site 与 event.context.mxAllowedHosts
 *    （Nuxt 404/500 内部子请求 /__nuxt_error?url=... 会还原原始路径计算上下文，且不重复输出响应头）
 * 4. 页面请求（GET/HEAD）：主站 /mx 路径入口 308 规范化到 /mx/；staging / 未知 Host 输出 X-Robots-Tag: noindex, nofollow
 * 5. 静态资源 / _nuxt / api / dev-api / 非 GET/HEAD：仅挂载只读上下文，不输出页面 SEO / noindex / 重定向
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

  const config = useRuntimeConfig(event)
  const method = event.method.toUpperCase()
  // 可信入口代理（Nginx）已通过 server_name 匹配并用 proxy_set_header Host $host 覆盖 Host
  const host = getRequestHeader(event, 'host')

  // 优先使用启动时注入的 NUXT_PUBLIC_SITE_ENV（经 useRuntimeConfig(event) 解析），
  // 未设置时回退启动时的 NUXT_SITE_ENV 兼容别名，最后回退 runtimeConfig.public.siteEnv
  const siteEnv = normalizeSiteEnvironment(
    process.env.NUXT_PUBLIC_SITE_ENV || STARTUP_ENV || config.public.siteEnv
  )
  // useRuntimeConfig(event) 返回当前请求独立克隆的配置（未冻结），同步后 Nuxt SSR payload.config.public.siteEnv 与客户端 SPA 读取一致
  config.public.siteEnv = siteEnv
  const envMxHosts = parseMxHosts(
    process.env.NUXT_PUBLIC_MX_ALLOWED_HOSTS
    || process.env.NUXT_MX_HOSTS
    || process.env.NUXT_MX_ALLOWED_HOSTS
  )
  const effectiveMxHosts = [
    ...new Set([...parseMxHosts(config.public.mxAllowedHosts as unknown as string | string[]), ...STARTUP_MX_HOSTS, ...envMxHosts])
  ]

  const resolved = resolveSiteContext({
    host,
    url: effectiveUrl,
    environment: siteEnv,
    canonicalOrigin: config.public.siteOrigin,
    extraMxHosts: effectiveMxHosts
  })

  // 将运行时生效的 MX 独立域名白名单随首屏 payload 下发，供客户端 SPA 路由切换识别独立域名（数组在 public runtimeConfig 中会被构建期内联）
  event.context.mxAllowedHosts = effectiveMxHosts

  event.context.site = isErrorSubRequest ? { ...resolved, isPageRequest: true } : resolved

  // Nuxt 内部子请求、非页面请求（/_nuxt、/api、/dev-api、robots.txt、favicon、图片/JS/CSS 等）不输出跳转或 SEO 响应头
  if (isErrorSubRequest || isNuxtInternalPath(url.pathname) || !resolved.isPageRequest || (method !== 'GET' && method !== 'HEAD')) {
    return
  }

  // 仅主站 /mx 子路径入口（matchedBy === 'mx-path'）308 到 /mx/；独立域名根路径 / 绝不重定向
  if (resolved.matchedBy === 'mx-path' && resolved.requestPath === '/mx') {
    return sendRedirect(event, `/mx/${url.search}`, 308)
  }

  if (resolved.robotsDirective) {
    setHeader(event, 'X-Robots-Tag', resolved.robotsDirective)
  }
})
