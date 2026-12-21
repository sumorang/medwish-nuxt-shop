import { computed, readonly, ref } from 'vue'
import { useState } from '#app'
import { useSite } from '~/composables/useSite'
import { SITE_DEFINITIONS } from '~/config/sites'
import { SHOP_LANGUAGES } from '~/config/shop-links'
import type { SiteCode } from '~/types'
import type { Gglang, GoogleTranslateController } from '~/types/shop'

const SUPPORTED_LANGS = new Set<Gglang>(SHOP_LANGUAGES.map((item) => item.value))

/**
 * Google Translate 接口契约（B1.1）：
 * - 仅提供响应式语言状态、站点默认语言初始化与菜单状态同步契约。
 * - 不注入 translate.google.com 脚本、不实例化 TranslateElement、不派发 DOM change。
 * - B1.5 将在此契约内接入真实脚本、有界重试、googtrans Cookie 与站点切换同步。
 */
export function useGoogleTranslate(): GoogleTranslateController {
  const { site } = useSite()
  const currentSiteCode = computed(() => site.value.siteCode as SiteCode)
  const currentLang = useState<Gglang>('gt-lang', () => {
    const initialCode = currentSiteCode.value
    return SITE_DEFINITIONS[initialCode].translate.defaultTargetLanguage as Gglang
  })
  const isReady = ref(false)
  const initializedSiteCode = useState<SiteCode | null>('gt-synced-site', () => null)

  async function syncLanguageForSite(targetSite: SiteCode): Promise<Gglang> {
    if (targetSite === currentSiteCode.value) {
      currentLang.value = SITE_DEFINITIONS[targetSite].translate.defaultTargetLanguage as Gglang
    }
    initializedSiteCode.value = null
    isReady.value = false
    return currentLang.value
  }

  async function switchLanguage(lang: Gglang): Promise<boolean> {
    if (!SUPPORTED_LANGS.has(lang)) return false
    currentLang.value = lang
    return false
  }

  return {
    currentLang: readonly(currentLang) as GoogleTranslateController['currentLang'],
    isReady: readonly(isReady) as GoogleTranslateController['isReady'],
    syncLanguageForSite,
    switchLanguage,
  }
}
