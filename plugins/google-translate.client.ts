import { useSite } from '~/composables/useSite'
import type { SiteCode } from '~/types'

const SCRIPT_ID = 'mw-google-translate-script'
const SCRIPT_SRC = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit'
const INIT_TIMEOUT_MS = 8000
const CONTAINER_ID = 'google_translate_element'

type GoogleTranslateWindow = Window & {
  google?: {
    translate?: {
      TranslateElement?: new (options: Record<string, unknown>, containerId: string) => unknown
    }
  }
  googleTranslateElementInit?: () => void
}

/**
 * Google Translate 客户端插件（B1.5）：
 * - 保持旧站产品方案（pageLanguage 'en'、includedLanguages 'en,es,fr,pt,zh-CN'、autoDisplay false）；
 * - 单例 Promise 管理脚本注入与 TranslateElement 一次性实例化；
 * - 脚本失败 / 超时 / Google 对象不可用时静默降级（isReady=false），不产生未捕获异常；
 * - Main/MX 站点切换与 SPA 路由切换复用同一实例，不重复加载。
 */
export default defineNuxtPlugin((nuxtApp) => {
  let initPromise: Promise<boolean> | null = null

  const containerAvailable = (): boolean =>
    typeof document !== 'undefined' && !!document.getElementById(CONTAINER_ID)

  const initOnce = (): boolean => {
    if (typeof window === 'undefined') return false
    const w = window as GoogleTranslateWindow
    const TranslateElement = w.google?.translate?.TranslateElement
    if (!TranslateElement || !containerAvailable()) return false
    try {
      new TranslateElement(
        {
          pageLanguage: 'en',
          includedLanguages: 'en,es,fr,pt,zh-CN',
          autoDisplay: false
        },
        CONTAINER_ID
      )
      return true
    } catch {
      return false
    }
  }

  const injectScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (typeof document === 'undefined') return resolve(false)
      if (document.getElementById(SCRIPT_ID)) return resolve(true)
      let settled = false
      const settle = (value: boolean) => {
        if (settled) return
        settled = true
        resolve(value)
      }
      const w = window as GoogleTranslateWindow
      // 脚本加载前先注册全局回调，避免 Google 脚本先于回调执行
      w.googleTranslateElementInit = () => {
        settle(initOnce())
      }
      const script = document.createElement('script')
      script.id = SCRIPT_ID
      script.async = true
      script.src = SCRIPT_SRC
      script.onload = () => {
        // Google 正常通过全局回调 resolve；此处兜底防回调未触发
        setTimeout(() => settle(initOnce()), 0)
      }
      script.onerror = () => settle(false)
      document.body.appendChild(script)
      setTimeout(() => settle(initOnce()), INIT_TIMEOUT_MS)
    })

  const ensureLoaded = (): Promise<boolean> => {
    if (typeof window === 'undefined') return Promise.resolve(false)
    if (!initPromise) {
      initPromise = (async () => {
        if (!containerAvailable()) return false
        if ((window as GoogleTranslateWindow).google?.translate?.TranslateElement) {
          return initOnce()
        }
        return injectScript()
      })().catch(() => false)
    }
    return initPromise
  }

  nuxtApp.hooks.hook('app:mounted', () => {
    const { site } = useSite()
    // 首次进入：Cookie 优先，缺失时按当前站点默认语言同步（Main en / MX es）
    void useGoogleTranslate()
      .syncLanguageForSite(site.value.siteCode as SiteCode)
      .catch(() => undefined)
  })

  return {
    provide: {
      googleTranslateLoader: { ensureLoaded }
    }
  }
})
