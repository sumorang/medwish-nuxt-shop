import type { Gglang } from '~/types/shop'

export const GT_SCRIPT_ID = 'mw-google-translate-script'
export const GT_SCRIPT_SRC = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit'
export const GT_INIT_TIMEOUT_MS = 8000
export const GT_CONTAINER_ID = 'google_translate_element'
export const GT_COMBO_SELECTOR = '.goog-te-combo'
/** 有界重试：每 200ms 一次，最多 25 次（最长 5 秒），找到即停 */
export const GT_COMBO_POLL_INTERVAL_MS = 200
export const GT_COMBO_POLL_MAX_ATTEMPTS = 25
export const GT_COOKIE_NAME = 'googtrans'

export interface GoogleTranslateWindow {
  google?: {
    translate?: {
      TranslateElement?: new (options: Record<string, unknown>, containerId: string) => unknown
    }
  }
  googleTranslateElementInit?: () => void
}

export interface GoogleTranslateLoader {
  ensureLoaded: () => Promise<boolean>
}

export interface GoogleTranslateDom {
  getElementById: (id: string) => unknown
  createElement: (tag: string) => {
    id: string
    src: string
    async: boolean
    onload: (() => void) | null
    onerror: (() => void) | null
  }
  querySelector: (selector: string) => unknown
  bodyAppendChild: (el: unknown) => void
  cookie: string
}

export interface GoogleTranslateClock {
  setTimeout: (fn: () => void, ms: number) => unknown
}

const DEFAULT_OPTIONS = {
  pageLanguage: 'en',
  includedLanguages: 'en,es,fr,pt,zh-CN',
  autoDisplay: false
} as const

/**
 * Google Translate Loader 核心（可注入 DOM 依赖，client 插件与单测共用同一实现）：
 * - 单例 Promise 控制脚本只注入一次（SCRIPT_ID 去重）、TranslateElement 只实例化一次；
 * - 脚本 append 前先注册 googleTranslateElementInit 全局回调；
 * - onerror / 8s 初始化超时 / Google 对象缺失均静默降级为 false，不产生未捕获异常；
 * - 不整页刷新、不重复初始化。
 */
export const createGoogleTranslateLoader = (
  win: GoogleTranslateWindow,
  dom: GoogleTranslateDom,
  clock: GoogleTranslateClock,
  timeoutMs: number = GT_INIT_TIMEOUT_MS
): GoogleTranslateLoader => {
  let initPromise: Promise<boolean> | null = null
  /** 成功初始化标记：构造成功才置位，供 initOnce 短路返回 true */
  let initExecuted = false
  /** 尝试标记：执行 new TranslateElement(...) 前置位，无论成败整个 Loader 生命周期只尝试一次 */
  let initAttempted = false

  const containerAvailable = (): boolean => !!dom.getElementById(GT_CONTAINER_ID)

  /**
   * 初始化副作用守卫：无论哪个回调路径触发，TranslateElement 构造函数最多尝试一次。
   * - 已尝试（成功或抛异常）均直接返回当前成功状态，绝不重复构造；
   * - 仅在构造条件齐备、即将真正调用构造函数时才置位 initAttempted；
   *   构造条件不满足（构造函数/容器未就绪）不算已尝试，后续仍可正常初始化；
   * - 构造异常保持失败状态、不自动重试、静默降级。
   */
  const initOnce = (): boolean => {
    if (initAttempted) return initExecuted
    const TranslateElement = win.google?.translate?.TranslateElement
    if (!TranslateElement || !containerAvailable()) return false
    initAttempted = true
    try {
      new TranslateElement({ ...DEFAULT_OPTIONS }, GT_CONTAINER_ID)
      initExecuted = true
      return true
    } catch {
      return false
    }
  }

  const injectScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (dom.getElementById(GT_SCRIPT_ID)) return resolve(true)
      let settled = false
      const settle = (value: boolean) => {
        if (settled) return
        settled = true
        resolve(value)
      }
      const w = win
      // 脚本加载前先注册全局回调，避免 Google 脚本先于回调执行
      w.googleTranslateElementInit = () => {
        settle(initOnce())
      }
      const script = dom.createElement('script')
      script.id = GT_SCRIPT_ID
      script.async = true
      script.src = GT_SCRIPT_SRC
      script.onload = () => {
        // Google 正常通过全局回调 resolve；此处兜底防回调未触发
        clock.setTimeout(() => settle(initOnce()), 0)
      }
      script.onerror = () => settle(false)
      dom.bodyAppendChild(script)
      clock.setTimeout(() => settle(initOnce()), timeoutMs)
    })

  const ensureLoaded = (): Promise<boolean> => {
    if (!initPromise) {
      initPromise = (async () => {
        if (!containerAvailable()) return false
        if (win.google?.translate?.TranslateElement) {
          return initOnce()
        }
        return injectScript()
      })().catch(() => false)
    }
    return initPromise
  }

  return { ensureLoaded }
}

export interface ReadGoogtransOptions {
  supportedLangs: ReadonlySet<Gglang>
  cookie: string
}

/** 安全读取 googtrans Cookie 的目标语言；编码非法（如不完整百分号）返回 null，绝不抛异常 */
export const readGoogtransTarget = ({ supportedLangs, cookie }: ReadGoogtransOptions): Gglang | null => {
  const prefix = `${encodeURIComponent(GT_COOKIE_NAME)}=`
  const item = cookie.split('; ').find((row) => row.startsWith(prefix))
  if (!item) return null
  let raw = ''
  try {
    raw = decodeURIComponent(item.slice(prefix.length))
  } catch {
    return null
  }
  const parts = raw.split('/').filter(Boolean)
  const target = parts[parts.length - 1]
  return supportedLangs.has(target as Gglang) ? (target as Gglang) : null
}

export interface ApplyLanguageOptions {
  queryCombo: () => HTMLSelectElement | null
  setTimeout: (fn: () => void, ms: number) => unknown
  pollIntervalMs?: number
  pollMaxAttempts?: number
  /** 并发守卫：返回 false 表示已有更新的语言切换在进行，本次等待作废 */
  isStale?: () => boolean
  onApplied?: (lang: Gglang) => void
}

/**
 * 将目标语言写入 .goog-te-combo 并派发 change（真实被测重试机制）：
 * 控件延迟出现时按 interval 轮询（最多 maxAttempts 次），找到即设置并派发 change；
 * 始终不出现时停止轮询返回 false（静默降级），绝不无限轮询。
 */
export const applyLanguageToCombo = async (
  lang: Gglang,
  options: ApplyLanguageOptions
): Promise<boolean> => {
  const { queryCombo, setTimeout, pollIntervalMs = GT_COMBO_POLL_INTERVAL_MS, pollMaxAttempts = GT_COMBO_POLL_MAX_ATTEMPTS, isStale, onApplied } = options
  for (let attempt = 0; attempt < pollMaxAttempts; attempt++) {
    if (isStale?.()) return false
    const combo = queryCombo()
    if (combo) {
      combo.value = lang
      combo.dispatchEvent(new Event('change'))
      onApplied?.(lang)
      return true
    }
    await new Promise<void>((resolve) => {
      void setTimeout(resolve, pollIntervalMs)
    })
  }
  return false
}
