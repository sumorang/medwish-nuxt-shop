import type { CurrencyCode, SiteCode } from '~/types'

export type ShopDevice = 'pc' | 'mobile'

export interface ShopLayoutHeadWrapObj {
  headWrapPerch?: boolean
  homeFlag?: boolean
  backBtnShow?: boolean
  navStairShow?: boolean
  wathsappBtnShow?: boolean
  navBtnShow?: boolean
  moreMenuShow?: boolean
  crumbsTitle?: string
}

export interface ShopPageMeta {
  headWrap?: boolean
  headWrapPerch?: boolean
  homeFlag?: boolean
  backBtnShow?: boolean
  navStairShow?: boolean
  wathsappBtnShow?: boolean
  navBtnShow?: boolean
  moreMenuShow?: boolean
  navBarTitle?: string
  crumbsTitle?: string
  layoutBg?: string
  bgColor?: string
  scrollTopOffset?: boolean
  bubbleFlag?: boolean
  headWrapObj?: ShopLayoutHeadWrapObj
}

export type ShopLayoutMeta = Required<Omit<ShopPageMeta, 'headWrapObj'>>

export type DeferredFeatureKey =
  | 'auth'
  | 'cart'
  | 'order'
  | 'account'
  | 'favourite'
  | 'search'
  | 'category'
  | 'article'
  | 'financing'
  | 'register'
  | 'subscription'

export interface ShopRouteTarget {
  path: string
  query?: Record<string, string>
  /** Exact encoded query/hash for backend-provided link targets at a document handoff. */
  rawSuffix?: string
}

export interface ShopDeferredPayload {
  feature: DeferredFeatureKey
  siteCode: SiteCode
  path?: string
  query?: Record<string, string>
}

export type ShopDeferredListener = (payload: ShopDeferredPayload) => void | Promise<void>

export interface NavTreeNode {
  id: string | number
  label: string
  langCode?: string
  imgUrl?: string
  pic?: string
  children?: NavTreeNode[]
}

export interface ArticleCategory {
  id: string | number
  label: string
  langCode?: string
  pic?: string
}

export type Gglang = 'en' | 'es' | 'fr' | 'pt' | 'zh-CN'

export interface GoogleTranslateController {
  currentLang: import('vue').Ref<Gglang>
  isReady: import('vue').Ref<boolean>
  /** 记录已按站点完成语言同步的站点（SSR 为 null，客户端同步后写入） */
  initializedSiteCode: import('vue').Ref<SiteCode | null>
  syncLanguageForSite: (siteCode: SiteCode) => Promise<Gglang>
  switchLanguage: (lang: Gglang) => Promise<boolean>
}

export type SupportedCurrency = CurrencyCode
export type { SiteCode }

export type CommonDialogType = 'privacy' | 'terms'

export type StaticPageJsonLdType = 'WebPage' | 'AboutPage' | 'ContactPage'

export interface StaticPageJsonLdInput {
  /** JSON-LD 页面节点 @type（默认 WebPage；About/Contact 分别为 AboutPage / ContactPage） */
  pageType?: StaticPageJsonLdType
  /** JSON-LD 页面节点 name 与 keywords（与旧站 metaName / keyWords 逐字一致） */
  name: string
  description: string
  /** 可选页面节点 url 覆盖；默认取 requestContext.canonicalUrl（SPA 未同步时回退当前逻辑路径规范 URL） */
  url?: string
}
