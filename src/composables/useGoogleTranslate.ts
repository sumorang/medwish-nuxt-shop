import { computed, readonly, ref } from 'vue'
import { useNuxtApp, useState } from '#app'
import { useSite } from '~/composables/useSite'
import { SITE_DEFINITIONS } from '~/config/sites'
import { SHOP_LANGUAGES } from '~/config/shop-links'
import { trackLanguageSwitch } from '~/utils/track'
import type { SiteCode } from '~/types'
import type { Gglang, GoogleTranslateController } from '~/types/shop'
import {
  GT_COMBO_POLL_INTERVAL_MS,
  GT_COMBO_POLL_MAX_ATTEMPTS,
  applyLanguageToCombo,
  readGoogtransTarget,
  type GoogleTranslateLoader
} from '~/utils/google-translate-core'

const SUPPORTED_LANGS = new Set<Gglang>(SHOP_LANGUAGES.map((item) => item.value))

export function useGoogleTranslate(): GoogleTranslateController {
  const nuxtApp = useNuxtApp()
  const { site } = useSite()
  const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
  const currentLang = useState<Gglang>('gt-lang', () => {
    const initialCode = currentSiteCode.value
    return SITE_DEFINITIONS[initialCode].translate.defaultTargetLanguage as Gglang
  })
  const isReady = useState<boolean>('gt-ready', () => false)
  const initializedSiteCode = useState<SiteCode | null>('gt-synced-site', () => null)
  /** 并发开关语言 / 站点同步时只保留最后一次等待，避免多组重复轮询 */
  const pendingApplyLang = ref<Gglang | null>(null)

  const loader = (): GoogleTranslateLoader | undefined =>
    (nuxtApp as unknown as { $googleTranslateLoader?: GoogleTranslateLoader }).$googleTranslateLoader

  const queryCombo = (): HTMLSelectElement | null => {
    if (typeof document === 'undefined') return null
    return document.querySelector<HTMLSelectElement>('.goog-te-combo')
  }

  const applyWithRetry = async (lang: Gglang): Promise<boolean> => {
    pendingApplyLang.value = lang
    try {
      return await applyLanguageToCombo(lang, {
        queryCombo,
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        pollIntervalMs: GT_COMBO_POLL_INTERVAL_MS,
        pollMaxAttempts: GT_COMBO_POLL_MAX_ATTEMPTS,
        isStale: () => pendingApplyLang.value !== lang,
        onApplied: (applied) => {
          currentLang.value = applied
        }
      })
    } finally {
      if (pendingApplyLang.value === lang) pendingApplyLang.value = null
    }
  }

  /**
   * 同步站点语言：googtrans Cookie 合法时 Cookie 优先，否则使用站点默认语言（Main en / MX es）。
   * Cookie 目标语言尚未应用到页面时，等控件可用后补发一次 change（有界重试）。
   */
  async function syncLanguageForSite(targetSite: SiteCode): Promise<Gglang> {
    const cookie = typeof document === 'undefined' ? '' : document.cookie
    const cookieLang = readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie })
    const target = cookieLang ?? (SITE_DEFINITIONS[targetSite].translate.defaultTargetLanguage as Gglang)
    if (import.meta.server || !loader()) {
      currentLang.value = target
      initializedSiteCode.value = null
      return currentLang.value
    }
    initializedSiteCode.value = targetSite
    // 等待真实翻译控件可用（单例加载，失败静默降级为 false）
    isReady.value = await loader()!.ensureLoaded()
    if (!isReady.value) {
      currentLang.value = target
      return currentLang.value
    }
    await applyWithRetry(target)
    return currentLang.value
  }

  async function switchLanguage(lang: Gglang): Promise<boolean> {
    if (!SUPPORTED_LANGS.has(lang)) return false
    if (import.meta.server || !loader()) {
      currentLang.value = lang
      return false
    }
    isReady.value = await loader()!.ensureLoaded()
    if (!isReady.value) {
      currentLang.value = lang
      return false
    }
    const applied = await applyWithRetry(lang)
    if (applied) trackLanguageSwitch(lang)
    return applied
  }

  return {
    currentLang: readonly(currentLang) as GoogleTranslateController['currentLang'],
    isReady: readonly(isReady) as GoogleTranslateController['isReady'],
    initializedSiteCode: readonly(initializedSiteCode) as GoogleTranslateController['initializedSiteCode'],
    syncLanguageForSite,
    switchLanguage,
  }
}
