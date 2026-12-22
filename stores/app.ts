import { defineStore } from 'pinia'
import { SITE_DEFINITIONS } from '~/config/sites'
import type { SiteCode, SupportedCurrency } from '~/types/shop'

/** 分类树节点（与旧站 store navTreeObj* 索引保持一致） */
export interface NavTreeNode {
  id: string | number
  label: string
  langCode?: string
  imgUrl?: string
  pic?: string
  children?: NavTreeNode[]
  /** 祖先链 ID（旧站 crumbsArr 字段语义），由索引构建时附加 */
  crumbsArr?: Array<string | number>
}

/** Footer 文章分类节点 */
export interface ArticleCategory {
  id: string | number
  label: string
  langCode?: string
  pic?: string
}

/** 汇率状态（相对美元）：USD 恒为 1，MXN 兜底 20，成功后由接口更新 */
export interface CurrencyRateState {
  USD: number
  MXN: number
}

export interface NavIndexedNode extends NavTreeNode {
  crumbsArr: Array<string | number>
}

const FALLBACK_RATES: CurrencyRateState = { USD: 1, MXN: 20 }
const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = ['USD', 'MXN']

const isSupportedCurrency = (value: unknown): value is SupportedCurrency =>
  typeof value === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(value)

const keepSegment = (value: string): boolean => value !== '' && value !== '0'

/** 旧站 store/modules/app.ts fnGetLable：label 规范化索引键 */
export const normalizeNavLabel = (label: unknown): string => {
  if (typeof label !== 'string') return ''
  const joined = label
    .split(' ')
    .filter(keepSegment)
    .join('-')
    .split('&')
    .join('and')
  return joined
    .split('/')
    .filter(keepSegment)
    .join('-')
    .toLowerCase()
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** 旧站将后端 children 字段同时输出为 children / childList，Nuxt 仅保留 children */
const readChildren = (value: unknown): NavTreeNode[] | undefined => {
  if (!Array.isArray(value)) return undefined
  const nodes: NavTreeNode[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    const node = normalizeNavTreeNode(item)
    if (node) nodes.push(node)
  }
  return nodes.length > 0 ? nodes : undefined
}

/** 将后端分类树节点规范化为 NavTreeNode，保留层级 / id / slug(langCode) / 图片字段 */
export const normalizeNavTreeNode = (raw: unknown): NavTreeNode | null => {
  if (!isRecord(raw)) return null
  const id = raw.id ?? raw.productTypeId
  if (id === undefined || id === null || id === '') return null
  const idValue: string | number = typeof id === 'string' || typeof id === 'number' ? id : String(id)
  const label = typeof raw.label === 'string' ? raw.label : String(raw.label ?? '')
  const langCode = typeof raw.langCode === 'string' ? raw.langCode : undefined
  const imgUrl = typeof raw.imgUrl === 'string' ? raw.imgUrl : undefined
  const pic = typeof raw.pic === 'string' ? raw.pic : undefined
  const children = readChildren(raw.children ?? raw.childList)
  const node: NavTreeNode = { id: idValue, label }
  if (langCode) node.langCode = langCode
  if (imgUrl) node.imgUrl = imgUrl
  if (pic) node.pic = pic
  if (children) node.children = children
  return node
}

/** 旧站 fnArrDisposeTree：递归构建 id 索引（含 crumbsArr 祖先链）、label 索引、图片索引 */
export const buildNavIndexes = (list: readonly NavTreeNode[]) => {
  const byId: Record<string, NavIndexedNode> = {}
  const byLabel: Record<string, NavIndexedNode> = {}
  const img: Record<string, { imgSrc?: string; pic?: string; label?: string }> = {}
  const walk = (nodes: readonly NavTreeNode[], crumbs: Array<string | number>) => {
    for (const node of nodes) {
      const crumbsArr = [...crumbs, node.id]
      const indexed: NavIndexedNode = { ...node, crumbsArr }
      byId[String(node.id)] = indexed
      const key = normalizeNavLabel(node.label)
      if (key) byLabel[key] = indexed
      const imgSrc = node.imgUrl || node.pic
      if (imgSrc) {
        img[String(node.id)] = { imgSrc, ...(node.pic ? { pic: node.pic } : {}), label: node.label }
      }
      if (node.children?.length) walk(node.children, crumbsArr)
    }
  }
  walk(list, [])
  return { byId, byLabel, img }
}

const normalizeArticleCategory = (raw: unknown): ArticleCategory | null => {
  if (!isRecord(raw)) return null
  const id = raw.id ?? raw.articleCategoryId
  if (id === undefined || id === null || id === '') return null
  const idValue: string | number = typeof id === 'string' || typeof id === 'number' ? id : String(id)
  const label = typeof raw.label === 'string' ? raw.label : String(raw.label ?? '')
  const langCode = typeof raw.langCode === 'string' ? raw.langCode : undefined
  const pic = typeof raw.pic === 'string' ? raw.pic : undefined
  const node: ArticleCategory = { id: idValue, label }
  if (langCode) node.langCode = langCode
  if (pic) node.pic = pic
  return node
}

export const normalizeNavTreeList = (raw: unknown): NavTreeNode[] => {
  if (!Array.isArray(raw)) return []
  const list: NavTreeNode[] = []
  for (const item of raw) {
    const node = normalizeNavTreeNode(item)
    if (node) list.push(node)
  }
  return list
}

export const normalizeArticleCategoryList = (raw: unknown): ArticleCategory[] => {
  if (!Array.isArray(raw)) return []
  const list: ArticleCategory[] = []
  for (const item of raw) {
    const node = normalizeArticleCategory(item)
    if (node) list.push(node)
  }
  return list
}

/**
 * 从统一 ApiResponse 包装中读取业务 data（接口失败时抛 ApiError，由调用方降级）。
 * 兼容直接返回数组 / 裸对象的测试替身。
 */
export const unwrapApiData = (response: unknown): unknown => {
  if (isRecord(response) && 'data' in response) return response.data
  return response
}

interface AppState {
  // 以下字段供 M3.4.x SSR 隔离测试夹具使用
  count: number
  requestCount: number
  instanceId: string
  siteCode: SiteCode | null
  // B1.5 币种：内存状态由 useSiteCurrency composable 与站点 Cookie 协调持久化
  currency: SupportedCurrency
  currencyInitializedForSite: SiteCode | null
  // SPA 会话内用户主动切换过币种时，跨站点切换后切回该站点恢复其选择（内存会话语义，不落 Cookie）
  currencyTouched: boolean
  currencyTouchedSite: SiteCode | null
  currencyTouchedValue: SupportedCurrency | null
  // B1.5 汇率：相对美元，USD 恒为 1，MXN 兜底 20
  currencyRateObj: CurrencyRateState
  exchangeRateLoaded: boolean
  exchangeRateLoading: boolean
  // B1.5 分类导航与 Footer 文章分类（当前站点）
  navTreeList: NavTreeNode[]
  navTreeObj: Record<string, NavIndexedNode>
  navTreeObjId: Record<string, NavIndexedNode>
  navImgObj: Record<string, { imgSrc?: string; pic?: string; label?: string }>
  articleCategoryList: ArticleCategory[]
  navLoadedForSite: SiteCode | null
  navLoading: boolean
  articleCategoryLoadedForSite: SiteCode | null
  articleCategoryLoading: boolean
}

export const useAppStore = defineStore('app', {
  state: (): AppState => ({
    count: 0,
    requestCount: 0,
    instanceId: '',
    siteCode: null,
    currency: 'USD',
    currencyInitializedForSite: null,
    currencyTouched: false,
    currencyTouchedSite: null,
    currencyTouchedValue: null,
    currencyRateObj: { ...FALLBACK_RATES },
    exchangeRateLoaded: false,
    exchangeRateLoading: false,
    navTreeList: [],
    navTreeObj: {},
    navTreeObjId: {},
    navImgObj: {},
    articleCategoryList: [],
    navLoadedForSite: null,
    navLoading: false,
    articleCategoryLoadedForSite: null,
    articleCategoryLoading: false,
  }),

  actions: {
    increment() {
      this.count += 1
      this.requestCount += 1
    },
    initInstance() {
      this.instanceId = `instance-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    },
    /**
     * 按站点初始化内存币种（默认 USD/MXN）。
     * Cookie 持久化由 useSiteCurrency 在同一调用点协调，Store 自身不读写 Cookie，保持 SSR 安全。
     * 同一站点重复调用不覆盖当前会话内的用户选择（SPA 同站导航保留已选币种）；
     * 跨站点切换时将目标站点币种重置为该站点 Cookie 值或站点默认。
     */
    ensureCurrencyForSite(siteCode: SiteCode, preferred?: unknown) {
      if (this.currencyInitializedForSite === siteCode) return
      const currency = isSupportedCurrency(preferred)
        ? preferred
        : SITE_DEFINITIONS[siteCode].currency
      this.currency = currency
      this.currencyInitializedForSite = siteCode
      this.siteCode = siteCode
    },
    changeCurrency(currency: SupportedCurrency) {
      if (isSupportedCurrency(currency)) {
        this.currency = currency
      }
    },
    /** 记录本会话内用户对当前站点币种做过主动切换（用于切回该站点时恢复其选择） */
    markCurrencyTouched(siteCode: SiteCode, currency: SupportedCurrency) {
      if (!isSupportedCurrency(currency)) return
      this.currencyTouched = true
      this.currencyTouchedSite = siteCode
      this.currencyTouchedValue = currency
    },
    /** 记录当前站点币种已持久化到站点 Cookie（供 SSR 首渲染无闪烁复用） */
    markCurrencyPersisted(siteCode: SiteCode, currency: SupportedCurrency) {
      this.currencyInitializedForSite = siteCode
      this.siteCode = siteCode
      this.currency = currency
    },
    /** 旧站 fnGetExchangeRate 语义：仅接受正数汇率，失败/非法值保留兜底 */
    applyExchangeRate(target: string, rawRate: unknown): boolean {
      if (target !== 'MXN') return false
      const rate = typeof rawRate === 'number' ? rawRate : Number(rawRate)
      if (!Number.isFinite(rate) || rate <= 0) return false
      this.currencyRateObj.MXN = rate
      return true
    },
    setExchangeRateLoading(loading: boolean) {
      this.exchangeRateLoading = loading
    },
    setExchangeRateLoaded(loaded: boolean) {
      this.exchangeRateLoaded = loaded
    },
    /** 分类树数据落地：列表 + 三个索引同步重建（递归）；客户端从 SSR payload 恢复时同步 loaded 标记 */
    setNavTree(siteCode: SiteCode, list: readonly NavTreeNode[]) {
      const safeList = Array.isArray(list) ? list : []
      const indexes = buildNavIndexes(safeList)
      this.navTreeList = safeList
      this.navTreeObjId = indexes.byId
      this.navTreeObj = indexes.byLabel
      this.navImgObj = indexes.img
      this.navLoadedForSite = siteCode
      this.navLoading = false
    },
    restoreNavLoaded(siteCode: SiteCode) {
      this.navLoadedForSite = siteCode
      this.navLoading = false
    },
    setNavLoading(loading: boolean) {
      this.navLoading = loading
    },
    setArticleCategories(siteCode: SiteCode, list: readonly ArticleCategory[]) {
      this.articleCategoryList = Array.isArray(list) ? list : []
      this.articleCategoryLoadedForSite = siteCode
      this.articleCategoryLoading = false
    },
    restoreArticleCategoryLoaded(siteCode: SiteCode) {
      this.articleCategoryLoadedForSite = siteCode
      this.articleCategoryLoading = false
    },
    setArticleCategoryLoading(loading: boolean) {
      this.articleCategoryLoading = loading
    },
  },
})
