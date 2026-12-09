import type { SiteConfig } from '~/types'

// 站点配置表（单一数据源）
const SITES: Record<string, SiteConfig> = {
  main: {
    siteId: 0,
    siteCode: 'main',
    siteName: 'Medwish',
    basePath: '/',
    language: 'en',
    currency: 'USD'
  },
  mx: {
    siteId: 1,
    siteCode: 'mx',
    siteName: 'Medwish Mexico',
    basePath: '/mx',
    language: 'es',
    currency: 'MXN'
  }
}

/**
 * 站点识别中间件（服务端）
 * 按请求路径识别主站 / 墨西哥站，写入 event.context.site。
 * 每个请求独立，不使用模块级可变变量保存请求状态。
 */
export default defineEventHandler((event) => {
  const path = event.path || '/'
  // /mx 或 /mx/... 识别为墨西哥站
  const isMx = path === '/mx' || path.startsWith('/mx/')
  event.context.site = isMx ? SITES.mx : SITES.main
})
