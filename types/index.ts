export type SiteCode = 'main' | 'mx'
export type SiteId = 0 | 1
export type CurrencyCode = 'USD' | 'MXN'
export type SiteMatchSource = 'mx-host' | 'mx-path' | 'main-host' | 'fallback'
export type SiteEnvironment = 'prod' | 'staging' | 'dev'

/** Google Translate 语言配置（SSR 始终输出 originalLanguage 原文，水合后按目标语言翻译） */
export interface SiteTranslateConfig {
  /** 原始内容语言：主站与 MX 均为 en */
  readonly originalLanguage: 'en'
  /** Google Translate 默认目标语言：主站 en，MX es */
  readonly defaultTargetLanguage: 'en' | 'es'
  /** 与原 shop/index.html 一致的 includedLanguages */
  readonly includedLanguages: string
}

/** Host 白名单（小写、不含端口） */
export interface SiteAllowedHosts {
  readonly prod: readonly string[]
  readonly staging: readonly string[]
  readonly dev: readonly string[]
}

/** 站点静态 SEO 配置（只读，存放于 SITE_DEFINITIONS，不复制进请求级上下文） */
export interface SiteSeoConfig {
  /** 首页完整固定 Title（不追加品牌后缀） */
  readonly homeTitle: string
  /** 未声明标题时的内页默认标题 */
  readonly defaultTitle: string
  /** 默认 Description（原项目真实英文 metaDescription） */
  readonly defaultDescription: string
  /** 内页品牌后缀（主站 'Medwish'，MX 'Medwish Mexico'） */
  readonly titleSuffix: 'Medwish' | 'Medwish Mexico'
  readonly ogSiteName: string
  readonly htmlLang: 'en'
  readonly ogLocale: 'en_US'
}

/** 页面级 SEO 元信息（通过 definePageMeta({ seo: ... }) 声明，title 不含品牌后缀） */
export interface PageSeoMeta {
  title?: string
  description?: string
  noindex?: boolean
  ogType?: 'website' | 'article'
  ogImage?: string
  /** 旧站 vue-meta keywords；仅输出单条 meta[name="keywords"]，不影响全局 Title/Description/Canonical/OG 唯一入口 */
  keywords?: string
}

/** 静态站点定义（唯一数据源，不含任何请求级数据） */
export interface SiteDefinition {
  readonly siteCode: SiteCode
  readonly siteId: SiteId
  readonly siteName: string
  readonly language: string
  readonly currency: CurrencyCode
  /** 物理路由前缀：main='', mx='/mx' */
  readonly routePrefix: '' | '/mx'
  /** 主站域名下的子路径前缀：main='', mx='/mx' */
  readonly subPathPrefix: '' | '/mx'
  /** SEO 唯一规范 Origin（不随请求 Host 变化） */
  readonly canonicalOrigin: string
  /** SEO 唯一规范路径前缀：main='', mx='/mx' */
  readonly canonicalBasePath: '' | '/mx'
  readonly translate: SiteTranslateConfig
  readonly seo: SiteSeoConfig
  readonly allowedHosts: SiteAllowedHosts
}

/** 每次请求独立计算的站点上下文（挂载到 event.context.site 并序列化到客户端） */
export interface RequestSiteContext {
  readonly siteCode: SiteCode
  readonly siteId: SiteId
  readonly siteName: string
  readonly language: string
  readonly currency: CurrencyCode
  readonly translate: SiteTranslateConfig

  /** 本次请求实际生效的路径前缀：主站/独立域名为 ''，/mx 子路径入口为 '/mx' */
  readonly requestBasePath: '' | '/mx'
  /** 兼容旧 SiteConfig.basePath 的只读别名（与 requestBasePath 同值） */
  readonly basePath: '' | '/mx'
  /** 当前请求纯路径（以 / 开头，不含 query） */
  readonly requestPath: string
  /** 剥离站点物理路由前缀（routePrefix，MX 为 /mx）后的站点内逻辑路径（如 /、/cart、/product/abc） */
  readonly logicalPath: string

  readonly matchedBy: SiteMatchSource
  /** 规范化后的请求 Host（小写、去端口；仅用于审计，禁止用于生成 Canonical） */
  readonly requestHost: string
  readonly isTrustedHost: boolean
  readonly isStagingHost: boolean
  readonly isPageRequest: boolean

  /** 由静态配置 + logicalPath + 路由级 query 白名单计算出的唯一规范地址 */
  readonly canonicalUrl: string
  /** staging 或未信任 Host 时输出 noindex, nofollow（仅页面请求可能设置） */
  readonly robotsDirective?: 'noindex, nofollow'
}

/**
 * 兼容旧页面/组件的站点视图类型（M2/M3 切换完成后可收敛为 RequestSiteContext）
 * 注意：siteCode/siteId/currency/language/basePath 与 RequestSiteContext 完全一致，由唯一上下文派生
 */
export interface SiteConfig {
  siteId: number
  siteCode: string
  siteName: string
  basePath: string
  language: string
  currency: string
}

// 设备类型
export interface DeviceInfo {
  /** 设备类型：pc / mobile */
  type: 'pc' | 'mobile'
  /** 服务端预估宽度（用于 winW>750 判断，保证 SSR 与水合一致） */
  estimatedWidth: number
  /** 判断来源：ua / default */
  source: 'ua' | 'default'
}

// 扩展 H3 event context
declare module 'h3' {
  interface H3EventContext {
    site?: RequestSiteContext
    siteEnv?: SiteEnvironment
    mxAllowedHosts?: string[]
    device?: DeviceInfo
    productDetailSlug?: import('./product-detail').ProductSlugContextMatch
    blogSlug?: import('./blog').BlogSlugContextMatch
  }
}

// 扩展 vue-router 路由元信息（由 config/mx-routes.ts 在 pages:extend 克隆 MX 路由时写入）
declare module 'vue-router' {
  interface RouteMeta {
    site?: 'mx'
    seo?: PageSeoMeta
    shopLayout?: import('./shop').ShopPageMeta
    productSlugRoute?: boolean
    blogSlugRoute?: boolean
  }
}
