import { SITE_DEFINITIONS } from '../config/sites'
import type {
  RequestSiteContext,
  SiteCode,
  SiteDefinition,
  SiteEnvironment,
  SiteMatchSource
} from '../types'

/** 为 ResolveSiteInput.definitions 提供默认值，调用方可省略 */
export const DEFAULT_SITE_DEFINITIONS: Record<SiteCode, SiteDefinition> = SITE_DEFINITIONS

export interface ResolveSiteInput {
  /** 请求 Host 头（可含端口或大写，内部统一规范化） */
  host: string | undefined | null
  /** 请求路径（可带 query，内部只取 pathname） */
  url: string | undefined | null
  environment?: SiteEnvironment
  /** 默认取 SITE_DEFINITIONS，测试或覆盖配置时可显式传入 */
  definitions?: Record<SiteCode, SiteDefinition>
  /** 唯一 Canonical Origin 覆盖（来自 runtimeConfig.public.siteOrigin），不读取请求 Host */
  canonicalOrigin?: string
  /** 运行时追加的 MX 可信 Host（来自 runtimeConfig.public.mxAllowedHosts） */
  extraMxHosts?: readonly string[]
}

export interface BuildCanonicalInput {
  canonicalOrigin: string
  canonicalBasePath: '' | '/mx'
  logicalPath: string
  search?: string | URLSearchParams | null
}

export interface ResolvePageSeoTitleInput {
  siteCode: SiteCode
  logicalPath: string
  /** 页面 definePageMeta({ seo: { title } }) 声明的原始标题（不含品牌后缀） */
  rawTitle?: string | null
  /** 默认取 SITE_DEFINITIONS[siteCode].seo，测试可显式传入 */
  seo?: import('../types').SiteSeoConfig
}

/** 匹配前缀但排除以该前缀开头的相似路径（如 /mxshop 不属于 /mx） */
const matchesSegmentPrefix = (pathname: string, prefix: string): boolean => {
  if (!prefix) return false
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** 仅提取 pathname（忽略 ?query 与 #hash） */
export const extractPathname = (url: string | undefined | null): string => {
  const raw = (url || '/').trim()
  const withoutHash = raw.split('#')[0] || '/'
  const withoutQuery = withoutHash.split('?')[0] || '/'
  return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`
}

/**
 * 规范化 Host：
 * - 转小写、去首尾空格与尾部点
 * - IPv6 保留方括号（如 [::1]）
 * - 剥离端口（www.medwish.com:443 -> www.medwish.com）
 */
export const normalizeHost = (host: string | undefined | null): string => {
  if (!host) return ''
  const value = host.trim().toLowerCase()
  if (!value) return ''
  if (value.startsWith('[')) {
    const end = value.indexOf(']')
    return end >= 0 ? value.slice(0, end + 1) : value
  }
  const withoutPort = value.split(':')[0] || ''
  return withoutPort.replace(/\.$/, '')
}

const getAllowedHosts = (
  site: SiteDefinition,
  environment: SiteEnvironment,
  extraMxHosts: readonly string[] = []
): readonly string[] => {
  const staticHosts = environment === 'prod'
    ? site.allowedHosts.prod
    : environment === 'staging'
      ? site.allowedHosts.staging
      : site.allowedHosts.dev
  return site.siteCode === 'mx' ? [...staticHosts, ...extraMxHosts] : staticHosts
}

const isHostAllowed = (
  host: string,
  site: SiteDefinition,
  environment: SiteEnvironment,
  extraMxHosts: readonly string[] = []
): boolean => {
  if (!host) return false
  return getAllowedHosts(site, environment, extraMxHosts).some((item) => normalizeHost(item) === host)
}

/**
 * 剥离站点前缀，得到逻辑路径（始终以 / 开头）
 * - /mx 或 /mx/ -> /
 * - /mx/product/1 -> /product/1
 */
export const stripBasePath = (pathname: string, basePath: string): string => {
  const path = extractPathname(pathname)
  if (basePath && matchesSegmentPrefix(path, basePath)) {
    const rest = path.slice(basePath.length)
    return rest.startsWith('/') ? rest : `/${rest}`
  }
  return path
}

/** 拼接站点前缀与逻辑路径 */
export const joinBasePath = (basePath: string, logicalPath: string): string => {
  const normalizedLogical = extractPathname(logicalPath)
  if (!basePath) return normalizedLogical
  if (normalizedLogical === '/') return `${basePath}/`
  return `${basePath}${normalizedLogical}`
}

/** 路径规范化：合并重复斜杠、剥离 /index 与 /mx/index 尾页、内页去尾斜杠 */
export const normalizeLogicalPath = (logicalPath: string): string => {
  const collapsed = extractPathname(logicalPath).replace(/\/{2,}/g, '/')
  const withoutIndex = collapsed.replace(/\/index$/i, '') || '/'
  if (withoutIndex === '/') return '/'
  return withoutIndex.replace(/\/+$/, '') || '/'
}

/**
 * 按站点物理路由前缀剥离路径，得到站点内逻辑路径。
 * 与请求入口前缀 requestBasePath 无关：
 * - MX 站点（无论独立域名还是主站 /mx 子路径）：/mx 或 /mx/* -> / 或 /*
 * - 主站站点：原样返回
 */
export const resolveSiteLogicalPath = (
  pathname: string,
  siteCode: SiteCode,
  definitions: Record<SiteCode, SiteDefinition> = DEFAULT_SITE_DEFINITIONS
): string => {
  const routePrefix = definitions[siteCode].routePrefix
  return normalizeLogicalPath(stripBasePath(pathname, routePrefix))
}

/** 判断是否为站点首页逻辑路径（根路径 /，或 index 尾页归一化后的 /） */
export const isHomeLogicalPath = (logicalPath: string): boolean =>
  normalizeLogicalPath(logicalPath) === '/'

/**
 * 计算页面最终完整标题（纯函数，供 useSiteSeo 与 error.vue 复用）：
 * - 首页使用站点固定完整 Title，不追加品牌后缀
 * - 内页使用 `<rawTitle> | <站点品牌后缀>`（主站 ' | Medwish'，MX ' | Medwish Mexico'）
 * - rawTitle 为空时回退站点默认标题
 */
export const resolvePageSeoTitle = (input: ResolvePageSeoTitleInput): string => {
  const seo = input.seo ?? SITE_DEFINITIONS[input.siteCode].seo
  if (isHomeLogicalPath(input.logicalPath)) return seo.homeTitle
  const raw = input.rawTitle?.trim()
  return raw ? `${raw} | ${seo.titleSuffix}` : seo.defaultTitle
}

/** 判断是否为 Nuxt 内部子请求路径（如 404/错误页内部重渲染 /__nuxt_error、组件岛 /__nuxt_island） */
export const isNuxtInternalPath = (pathname: string): boolean => {
  const path = extractPathname(pathname)
  return path === '/__nuxt_error' || path.startsWith('/__nuxt_island')
}

/** 判断是否为页面请求（排除 Nuxt 内部路径、/_nuxt、/api、/dev-api 及其裸根路径、带扩展名的静态资源） */
export const isPageRequestPath = (pathname: string): boolean => {
  const path = extractPathname(pathname)
  if (isNuxtInternalPath(path)) return false
  if (
    path === '/_nuxt' || path.startsWith('/_nuxt/')
    || path === '/api' || path.startsWith('/api/')
    || path === '/dev-api' || path.startsWith('/dev-api/')
  ) {
    return false
  }
  return !/\.[a-zA-Z0-9]{1,10}$/.test(path)
}

/**
 * 规范化站点环境变量（优先 NUXT_PUBLIC_SITE_ENV，兼容启动时 NUXT_SITE_ENV 别名）
 */
export const normalizeSiteEnvironment = (
  raw: unknown,
  fallback: SiteEnvironment = process.env.NODE_ENV === 'production' ? 'prod' : 'dev'
): SiteEnvironment => {
  if (raw === undefined || raw === null || raw === '') return fallback
  if (raw === 'prod' || raw === 'staging' || raw === 'dev') return raw
  throw new Error(`[site] NUXT_PUBLIC_SITE_ENV must be "prod", "staging" or "dev", got "${String(raw)}"`)
}

/**
 * 解析 NUXT_MX_HOSTS / NUXT_MX_ALLOWED_HOSTS 环境变量
 * 兼容 JSON 数组字符串（如 ["mx.example.com"]）与逗号分隔字符串；统一小写、去端口与尾部点。
 */
const parseMxHostItem = (item: unknown): string => {
  if (typeof item !== 'string') {
    throw new Error(`[site] Invalid NUXT_MX_HOSTS entry (expected string): ${String(item)}`)
  }
  if (/:\/\/|[/\\]/.test(item)) {
    throw new Error(`[site] Invalid NUXT_MX_HOSTS entry (must be a hostname, not a URL): ${item}`)
  }
  return normalizeHost(item)
}

export const parseMxHosts = (raw: string | readonly unknown[] | undefined | null): string[] => {
  if (!raw) return []
  if (Array.isArray(raw)) {
    const hosts = new Set<string>()
    for (const item of raw) {
      const host = parseMxHostItem(item)
      if (host) hosts.add(host)
    }
    return [...hosts]
  }
  if (typeof raw !== 'string' || !raw.trim()) return []
  const trimmed = raw.trim()
  let items: unknown[]
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (!Array.isArray(parsed)) {
        throw new Error('expected a JSON array of host strings')
      }
      items = parsed
    } catch (error) {
      throw new Error(`[site] Invalid NUXT_MX_HOSTS JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
  } else {
    items = trimmed.split(',')
  }
  const hosts = new Set<string>()
  for (const item of items) {
    const host = parseMxHostItem(item)
    if (host) hosts.add(host)
  }
  return [...hosts]
}

const normalizeWildcardPattern = (host: string): RegExp => {
  const escaped = host.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+')
  return new RegExp(`^${escaped}$`, 'i')
}

const hostsOverlap = (normalizedMx: string, mainHost: string): boolean => {
  const normalizedMain = normalizeHost(mainHost)
  if (normalizedMx === normalizedMain) return true
  if (normalizedMx.includes('*') && normalizeWildcardPattern(normalizedMx).test(normalizedMain)) return true
  if (normalizedMain.includes('*') && normalizeWildcardPattern(normalizedMain).test(normalizedMx)) return true
  return false
}

const isDevLocalMxHost = (normalizedHost: string): boolean =>
  normalizedHost === 'localhost'
  || normalizedHost.endsWith('.localhost')
  || normalizedHost.endsWith('.test')

/**
 * 全环境（dev / staging / prod）校验 MX Host 配置：
 * - 允许为空（表示未启用 MX 独立域名，仅使用主站 /mx 子路径）；
 * - 非空时校验格式合法（拒绝 URL、非法字符，并规范化大小写/端口/尾部点）；
 * - dev 环境仅允许 localhost / *.localhost / *.test；
 * - 任何环境下 MX Host 均不得与主站白名单重叠（含精确匹配与通配符），防止配置错误静默劫持主站。
 */
export const assertMxHostConfig = (options: {
  environment: SiteEnvironment
  mainAllowedHosts?: readonly string[]
  mxAllowedHosts: readonly string[]
}): void => {
  const { environment, mxAllowedHosts } = options
  if (mxAllowedHosts.length === 0) return
  const normalizedHosts = parseMxHosts(mxAllowedHosts)
  if (environment === 'dev') {
    const invalid = normalizedHosts.filter((host) => !isDevLocalMxHost(host))
    if (invalid.length > 0) {
      throw new Error(
        `[site] NUXT_MX_HOSTS in dev environment only allows localhost, *.localhost or *.test hosts, got: ${invalid.join(', ')}`
      )
    }
  }
  const mainHosts = options.mainAllowedHosts
    ?? Object.values(DEFAULT_SITE_DEFINITIONS.main.allowedHosts).flat()
  const conflicts = normalizedHosts.filter((mxHost) =>
    mainHosts.some((mainHost) => hostsOverlap(mxHost, mainHost))
  )
  if (conflicts.length > 0) {
    throw new Error(
      `[site] NUXT_MX_HOSTS conflicts with main site allowed hosts in ${environment} environment: ${conflicts.join(', ')}`
    )
  }
}

/** 校验 dev 环境追加的 MX Host 白名单仅允许本地测试域名（localhost / *.localhost / *.test） */
export const assertDevMxHosts = (hosts: readonly string[], environment: SiteEnvironment): void => {
  if (environment !== 'dev') return
  assertMxHostConfig({ environment, mainAllowedHosts: [], mxAllowedHosts: hosts })
}

/**
 * 按路由类型决定 Canonical 保留的 Query 参数（基于原 shop 项目实际读取的 query 参数）
 * - 商品列表 /product：pageFlag（brand/search）、brandId、searchVal、flag、id（分类 id）、pageNum、pageSize
 * - 文章/新闻/博客详情：id
 * - 带分页的公开列表页：pageNum、pageSize
 * - 购物车、订单、结算、登录、个人中心、售后等非公开或私人页面：不保留任何 Query
 * - UTM / gclid / fbclid 等追踪参数：一律不进入 Canonical
 */
const PUBLIC_CONTENT_QUERY_KEYS: Readonly<Record<string, readonly string[]>> = {
  '/product': ['pageFlag', 'brandId', 'searchVal', 'flag', 'id', 'pageNum', 'pageSize'],
  '/product-detail': ['id'],
  '/news': ['id', 'pageNum', 'pageSize'],
  '/news-detail': ['id'],
  '/blog': ['id', 'pageNum', 'pageSize'],
  '/blog-detail': ['id']
}

const PAGINATED_LIST_PATHS: ReadonlySet<string> = new Set([
  '/product-solution',
  '/fda-product',
  '/ce-product'
])

/**
 * 私人/交易类一级路径段（精确匹配段边界，/cart/confirm 命中，/cartoon、/order-history 不误判）
 * 供 Canonical Query 剥离、页面级 HTML noindex 复用（不写入 robots.txt，避免爬虫无法读取页面 noindex）
 */
export const isPrivatePath = (logicalPath: string): boolean => {
  const firstSegment = `/${logicalPath.split('/').filter(Boolean)[0] || ''}`.toLowerCase()
  return PRIVATE_FIRST_SEGMENTS.has(firstSegment)
}

/** 私人/交易类一级路径段（精确匹配段边界，/cartoon、/order-history 不会误判） */
const PRIVATE_FIRST_SEGMENTS: ReadonlySet<string> = new Set([
  '/cart',
  '/cartshare',
  '/login',
  '/register',
  '/order',
  '/orderconfirm',
  '/confirm',
  '/pay',
  '/payres',
  '/settlement',
  '/after-sale',
  '/my',
  '/user',
  '/user-center',
  '/profile',
  '/withdraw',
  '/invite'
])

export const pickCanonicalSearch = (logicalPath: string, search?: string | URLSearchParams | null): string => {
  if (isPrivatePath(logicalPath)) return ''

  const allowedKeys = PUBLIC_CONTENT_QUERY_KEYS[logicalPath]
    ?? (PAGINATED_LIST_PATHS.has(logicalPath) ? ['pageNum', 'pageSize'] : undefined)

  // 动态 slug 路由（如 /product/<slug>、/news/<slug>）：路径本身已唯一标识内容，
  // 不保留 id 等冗余参数，仅保留分页参数，避免同一内容出现多个 Canonical
  const isDynamicContentRoute = logicalPath.startsWith('/product/') || logicalPath.startsWith('/news/')
  const effectiveKeys = allowedKeys ?? (isDynamicContentRoute ? ['pageNum', 'pageSize'] : [])
  if (effectiveKeys.length === 0 || !search) return ''

  const params = typeof search === 'string'
    ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    : search

  const picked = new URLSearchParams()
  // 按白名单声明顺序输出，保证同一内容生成稳定的 Canonical URL
  for (const key of effectiveKeys) {
    const value = params.get(key)
    if (value !== null && value !== '') {
      picked.set(key, value)
    }
  }
  const queryString = picked.toString()
  return queryString ? `?${queryString}` : ''
}

/** 生成唯一规范 Canonical URL（绝不使用请求 Host；站点根保留尾斜杠，如 /mx/） */
export const buildCanonicalUrl = (input: BuildCanonicalInput): string => {
  const origin = input.canonicalOrigin.replace(/\/+$/, '')
  const logical = normalizeLogicalPath(input.logicalPath)
  const path = joinBasePath(input.canonicalBasePath, logical)
  const search = pickCanonicalSearch(logical, input.search)
  return `${origin}${path}${search}`
}

/**
 * 站点识别（每次请求独立计算，无模块级可变状态）
 * 优先级：1. MX Host 白名单 -> 2. /mx 路径段 -> 3. 主站 Host 白名单 -> 4. 兜底主站（未信任）
 */
export const resolveSiteContext = (input: ResolveSiteInput): RequestSiteContext => {
  const { definitions = DEFAULT_SITE_DEFINITIONS, environment = 'dev', extraMxHosts = [] } = input
  const host = normalizeHost(input.host)
  const rawPath = extractPathname(input.url)
  const pageRequest = isPageRequestPath(rawPath)

  let site: SiteDefinition
  let matchedBy: SiteMatchSource
  let isTrustedHost: boolean

  if (isHostAllowed(host, definitions.mx, environment, extraMxHosts)) {
    site = definitions.mx
    matchedBy = 'mx-host'
    isTrustedHost = true
  } else if (matchesSegmentPrefix(rawPath, definitions.mx.routePrefix)) {
    site = definitions.mx
    matchedBy = 'mx-path'
    isTrustedHost = isHostAllowed(host, definitions.main, environment)
      || isHostAllowed(host, definitions.mx, environment, extraMxHosts)
  } else if (isHostAllowed(host, definitions.main, environment)) {
    site = definitions.main
    matchedBy = 'main-host'
    isTrustedHost = true
  } else {
    site = definitions.main
    matchedBy = 'fallback'
    isTrustedHost = false
  }

  const requestBasePath = matchedBy === 'mx-host'
    ? ''
    : (site.siteCode === 'mx' ? site.routePrefix : '')
  const logicalPath = resolveSiteLogicalPath(rawPath, site.siteCode, definitions)

  // 从原始 URL 提取 search（仅用于白名单筛选）
  const rawUrl = (input.url || '/').split('#')[0] || '/'
  const qIndex = rawUrl.indexOf('?')
  const search = qIndex >= 0 ? rawUrl.slice(qIndex + 1) : ''

  const canonicalUrl = buildCanonicalUrl({
    canonicalOrigin: input.canonicalOrigin || site.canonicalOrigin,
    canonicalBasePath: site.canonicalBasePath,
    logicalPath,
    search
  })

  // 注意：staging 判定只检查静态 staging 白名单，不能把当前环境的 extraMxHosts 误判为 staging
  const isStagingHost = environment === 'staging'
    || isHostAllowed(host, definitions.main, 'staging')
    || isHostAllowed(host, definitions.mx, 'staging')

  const shouldNoindex = pageRequest && (isStagingHost || !isTrustedHost)

  return {
    siteCode: site.siteCode,
    siteId: site.siteId,
    siteName: site.siteName,
    language: site.language,
    currency: site.currency,
    translate: site.translate,
    requestBasePath,
    basePath: requestBasePath,
    requestPath: rawPath,
    logicalPath,
    matchedBy,
    requestHost: host,
    isTrustedHost,
    isStagingHost,
    isPageRequest: pageRequest,
    canonicalUrl,
    ...(shouldNoindex ? { robotsDirective: 'noindex, nofollow' as const } : {})
  }
}

export interface ResolveClientSiteInput {
  /** 当前浏览器 window.location.host */
  host: string
  /** 目标路由完整路径（含 query / hash） */
  fullPath: string
  /** 目标路由是否位于克隆的 MX 命名空间（route.meta.site === 'mx'） */
  isMxRoute: boolean
  /** SSR 首屏序列化下来的请求上下文（提供 canonicalOrigin 与独立域名识别基线） */
  currentContext: RequestSiteContext | null
  environment?: SiteEnvironment
  extraMxHosts?: readonly string[]
}

/**
 * 客户端 SPA 路由切换时计算目标站点上下文（纯函数，与服务端共用 resolveSiteContext）
 *
 * 关键边界：
 * 1. 目标为克隆的 MX 路由（meta.site === 'mx'）时，targetUrl 规范化为 /mx/... 后统一走 resolveSiteContext：
 *    - 主站 Host：命中 mx-path，siteId=1, requestBasePath='/mx'，logicalPath 按 MX 物理路由前缀剥离
 *    - MX 独立域名 Host：命中 mx-host，siteId=1, requestBasePath=''，logicalPath 同样按 MX 物理路由前缀剥离
 * 2. 目标为主站路由时，沿用当前浏览器 Host 重新走 resolveSiteContext：
 *    - MX 独立域名（mx-host）：即使目标路由没有 meta.site，依然识别为 MX，requestBasePath=''，绝不误切主站
 *    - 主站 Host：恢复 siteId=0, requestBasePath=''
 * 3. canonicalOrigin 沿用 SSR 上下文中的值，不信任客户端伪造参数
 */
export const resolveClientSiteContext = (input: ResolveClientSiteInput): RequestSiteContext => {
  const environment = input.environment ?? 'prod'
  const extraMxHosts = input.extraMxHosts ?? []
  const definitions = DEFAULT_SITE_DEFINITIONS
  const normalizedHost = normalizeHost(input.host)
  const current = input.currentContext

  const targetUrl = input.isMxRoute
    ? joinBasePath(definitions.mx.routePrefix, stripBasePath(input.fullPath, definitions.mx.routePrefix))
    : input.fullPath

  return resolveSiteContext({
    host: normalizedHost,
    url: targetUrl,
    environment,
    definitions,
    canonicalOrigin: current?.canonicalUrl
      ? new URL(current.canonicalUrl).origin
      : undefined,
    extraMxHosts
  })
}
