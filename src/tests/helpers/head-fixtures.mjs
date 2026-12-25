/**
 * M3.3 单一期望源：12 类 SEO 标签定义、按页面类型的数量矩阵与各 Host/路由期望
 * 供 SSR HTTP 解析、浏览器 SPA 快照与 40 路并发测试共用。
 */

export const SEO_KEYS = [
  'title',
  'description',
  'robots',
  'canonical',
  'og:title',
  'og:description',
  'og:url',
  'og:site_name',
  'og:locale',
  'twitter:card',
  'twitter:title',
  'twitter:description'
]

export const MAIN_HOST = 'www.medwish.com'
export const MX_HOST = 'mx.medwish.test'
export const STAGING_HOST = 'staging.medwish.com'
export const UNKNOWN_HOST = 'unknown.example.com'

export const MAIN_HOME_TITLE = 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform'
export const MX_HOME_TITLE = 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture'
export const HOME_DESCRIPTION = 'Medwish is a one-stop hospital project solutions provider connecting international healthcare buyers with medical equipment manufacturers and suppliers in China. Explore medical equipment, buy hospital furniture online, and source complete department packages through one platform. From equipment selection and procurement to international logistics, installation and after-sales support, Medwish helps simplify hospital projects worldwide. Submit your equipment list and request a quotation.'
export const NOT_FOUND_DESCRIPTION = 'The page you requested could not be found.'
export const SERVER_ERROR_DESCRIPTION = 'The server encountered an error. Please try again later.'

const BASE_COUNTS = {
  title: 1,
  description: 1,
  robots: 0,
  canonical: 1,
  'og:title': 1,
  'og:description': 1,
  'og:url': 1,
  'og:site_name': 1,
  'og:locale': 1,
  'twitter:card': 1,
  'twitter:title': 1,
  'twitter:description': 1
}

export const PAGE_TYPE_COUNTS = {
  indexable: { ...BASE_COUNTS },
  noindex: { ...BASE_COUNTS, robots: 1, canonical: 0, 'og:url': 0 },
  'global-noindex': { ...BASE_COUNTS, robots: 1, canonical: 0, 'og:url': 0 },
  404: { ...BASE_COUNTS, robots: 1, canonical: 0, 'og:url': 0 },
  500: { ...BASE_COUNTS, robots: 1, canonical: 0, 'og:url': 0 }
}

export const resolvePageType = ({ siteCode = 'main', routeKind = 'home', globalNoindex = false } = {}) => {
  if (routeKind === '404') return '404'
  if (routeKind === '500') return '500'
  if (globalNoindex) return 'global-noindex'
  if (routeKind === 'home') return 'indexable'
  return 'noindex'
}

export const expectedCountsFor = (options) => PAGE_TYPE_COUNTS[resolvePageType(options)]

const innerSuffix = (siteCode) => (siteCode === 'mx' ? 'Medwish Mexico' : 'Medwish')

/**
 * 根据 Host、路径与路由类别生成唯一期望快照（12 类标签值 + counts + htmlLang）
 */
export const buildExpectedHead = ({
  host = MAIN_HOST,
  path = '/',
  siteCode = 'main',
  routeKind = 'home',
  statusCode = 200,
  staging = false,
  query = ''
} = {}) => {
  const pageType = resolvePageType({
    siteCode,
    routeKind,
    globalNoindex: staging || host === STAGING_HOST || host === UNKNOWN_HOST
  })
  const siteName = siteCode === 'mx' ? 'Medwish Mexico' : 'Medwish'
  let title
  let description = HOME_DESCRIPTION
  let canonical = null

  if (routeKind === 'home') {
    title = siteCode === 'mx' ? MX_HOME_TITLE : MAIN_HOME_TITLE
    canonical = pageType === 'indexable'
      ? (siteCode === 'mx' ? 'https://www.medwish.com/mx/' : 'https://www.medwish.com/')
      : null
  } else if (routeKind === 'ssr-test') {
    title = `SSR 测试页 | ${innerSuffix(siteCode)}`
  } else if (routeKind === 'site-only') {
    title = `仅 useSite 测试页 | ${innerSuffix(siteCode)}`
  } else if (routeKind === 'ssr-error-test') {
    title = `SSR 错误测试页 | ${innerSuffix(siteCode)}`
  } else if (routeKind === '404') {
    title = `404 - Page Not Found | ${innerSuffix(siteCode)}`
    description = NOT_FOUND_DESCRIPTION
  } else if (routeKind === '500') {
    title = `500 - Server Error | ${innerSuffix(siteCode)}`
    description = SERVER_ERROR_DESCRIPTION
  } else {
    throw new Error(`Unknown routeKind: ${routeKind}`)
  }

  return {
    pageType,
    statusCode,
    path,
    host,
    siteCode,
    htmlLang: 'en',
    counts: { ...PAGE_TYPE_COUNTS[pageType] },
    title,
    description,
    robots: pageType === 'indexable' ? null : 'noindex, nofollow',
    canonical,
    og: {
      title,
      description,
      url: canonical,
      type: 'website',
      site_name: siteName,
      locale: 'en_US'
    },
    twitter: {
      card: 'summary',
      title,
      description
    },
    query
  }
}
