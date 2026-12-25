import { useRuntimeConfig } from 'nitropack/runtime'
import { getRequestHeader, setHeader } from 'h3'
import { normalizeSiteEnvironment } from '~/utils/site'

/**
 * 动态 /robots.txt（唯一来源，无 public/robots.txt 静态文件）
 * - staging 或未知 Host（未信任）：禁止全部抓取 Disallow: /
 * - 正式主站与 MX（子路径 / 独立域名）：允许公开页面与 /_nuxt/ 静态资源抓取（供搜索引擎 WRS 渲染），
 *   仅限制 /api/ 与 /dev-api/ 接口；不屏蔽私人页面（由页面级 HTML noindex 控制，避免爬虫无法读取 noindex）；
 *   当前尚无 /sitemap.xml，不输出 Sitemap 指令。
 */
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const env = normalizeSiteEnvironment(
    event.context.siteEnv || config.public.siteEnv,
    'prod'
  )
  const host = getRequestHeader(event, 'host')
  const isProdTrusted = event.context.site?.isTrustedHost === true && env !== 'staging' && !event.context.site?.isStagingHost

  setHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  setHeader(event, 'Cache-Control', 'no-cache')

  if (!isProdTrusted || !host) {
    return 'User-agent: *\nDisallow: /\n'
  }

  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /dev-api/',
    ''
  ].join('\n')
})
