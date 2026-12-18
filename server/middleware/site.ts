import { getRequestHeader, getRequestURL, sendRedirect, setHeader } from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import {
  assertMxHostConfig,
  isNuxtInternalPath,
  normalizeSiteEnvironment,
  parseMxHosts,
  resolveSiteContext
} from '~/utils/site'
import type { SiteEnvironment } from '~/types'

/**
 * Nitro 进程启动时解析一次运行时配置（useRuntimeConfig() 在模块初始化时已完成 applyEnv 并深冻结）：
 * - NUXT_PUBLIC_SITE_ENV 优先；兼容别名 NUXT_SITE_ENV 仅在启动时显式设置时生效，不覆盖首选变量
 * - 完整 MX Host 白名单合并 runtimeConfig.public.mxAllowedHosts（Nitro 会将启动环境变量赋入）与所有 MX 环境变量别名
 * - 统一依据最终 siteEnv 执行 assertMxHostConfig：dev 注入正式 MX 域名，或 staging/prod 中 MX Host 与主站白名单冲突时直接抛错，进程启动失败（fail-fast）
 */
const STARTUP_CONFIG = useRuntimeConfig()
const STARTUP_SITE_ENV: SiteEnvironment = normalizeSiteEnvironment(
  process.env.NUXT_PUBLIC_SITE_ENV || process.env.NUXT_SITE_ENV || STARTUP_CONFIG.public.siteEnv
)
const STARTUP_MX_HOSTS: string[] = [
  ...new Set([
    ...parseMxHosts(STARTUP_CONFIG.public.mxAllowedHosts as unknown as string | string[]),
    ...parseMxHosts(process.env.NUXT_PUBLIC_MX_ALLOWED_HOSTS),
    ...parseMxHosts(process.env.NUXT_MX_HOSTS),
    ...parseMxHosts(process.env.NUXT_MX_ALLOWED_HOSTS)
  ])
]
assertMxHostConfig({
  environment: STARTUP_SITE_ENV,
  mxAllowedHosts: STARTUP_MX_HOSTS
})

/**
 * 站点识别中间件（服务端，每请求独立执行）
 *
 * 数据流：
 * 1. 读取 Nginx 入口已按 server_name 匹配并覆盖的 Host 头（默认不信任客户端可伪造的 X-Forwarded-Host）
 * 2. 使用启动时校验通过的 STARTUP_SITE_ENV 与 STARTUP_MX_HOSTS（模块级只读常量），不修改 runtimeConfig
 * 3. 调用 resolveSiteContext 计算请求级上下文，写入 event.context.site、event.context.siteEnv 与 event.context.mxAllowedHosts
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

  const resolved = resolveSiteContext({
    host,
    url: effectiveUrl,
    environment: STARTUP_SITE_ENV,
    canonicalOrigin: config.public.siteOrigin,
    extraMxHosts: STARTUP_MX_HOSTS
  })

  // 运行时环境与白名单通过 event.context 随首屏 payload 下发（useSite 写入 useState），客户端 SPA 与 SSR 同源且不修改 runtimeConfig
  event.context.siteEnv = STARTUP_SITE_ENV
  event.context.mxAllowedHosts = STARTUP_MX_HOSTS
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
