import { computed, readonly, ref } from 'vue'
import { useNuxtApp, useState } from '#app'
import { useSite } from '~/composables/useSite'
import { SITE_DEFINITIONS } from '~/config/sites'
import { SHOP_LANGUAGES } from '~/config/shop-links'
import { trackLanguageSwitch } from '~/utils/track'
import type { SiteCode } from '~/types'
import type { Gglang, GoogleTranslateController } from '~/types/shop'

const SUPPORTED_LANGS = new Set<Gglang>(SHOP_LANGUAGES.map((item) => item.value))
const GT_COOKIE_NAME = 'googtrans'
const COMBO_SELECTOR = '.goog-te-combo'
/** 有界重试：每 200ms 一次，最多 25 次（最长 5 秒），找到即停 */
const COMBO_POLL_INTERVAL_MS = 200
const COMBO_POLL_MAX_ATTEMPTS = 25

const readGoogtransTarget = (): Gglang | null => {
  if (typeof document === 'undefined') return null
  const prefix = `${encodeURIComponent(GT_COOKIE_NAME)}=`
  const item = document.cookie.split('; ').find((row) => row.startsWith(prefix))
  if (!item) return null
  let raw = ''
  try {
    raw = decodeURIComponent(item.slice(prefix.length))
  } catch {
    return null
  }
  const parts = raw.split('/').filter(Boolean)
  const target = parts[parts.length - 1]
  return SUPPORTED_LANGS.has(target as Gglang) ? (target as Gglang) : null
}

const queryCombo = (): HTMLSelectElement | null => {
  if (typeof document === 'undefined') return null
  return document.querySelector<HTMLSelectElement>(COMBO_SELECTOR)
}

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

  const applyLanguageToCombo = async (lang: Gglang): Promise<boolean> => {
    pendingApplyLang.value = lang
    try {
      for (let attempt = 0; attempt < COMBO_POLL_MAX_ATTEMPTS; attempt++) {
        // 仅最后一次调用的等待生效，避免并发轮询叠加
        if (pendingApplyLang.value !== lang) return false
        const combo = queryCombo()
        if (combo) {
          combo.value = lang
          combo.dispatchEvent(new Event('change'))
          currentLang.value = lang
          return true
        }
        await new Promise((resolve) => setTimeout(resolve, COMBO_POLL_INTERVAL_MS))
      }
      // 控件超时未出现：静默降级，仅同步菜单高亮
      currentLang.value = lang
      return false
    } finally {
      if (pendingApplyLang.value === lang) pendingApplyLang.value = null
    }
  }

  /**
   * 同步站点语言：googtrans Cookie 合法时 Cookie 优先，否则使用站点默认语言（Main en / MX es）。
   * Cookie 目标语言尚未应用到页面时，等控件可用后补发一次 change（有界重试）。
   */
  async function syncLanguageForSite(targetSite: SiteCode): Promise<Gglang> {
    const cookieLang = readGoogtransTarget()
    const target = cookieLang ?? (SITE_DEFINITIONS[targetSite].translate.defaultTargetLanguage as Gglang)
    if (import.meta.server || !nuxtApp.$googleTranslateLoader) {
      currentLang.value = target
      initializedSiteCode.value = null
      return currentLang.value
    }
    initializedSiteCode.value = targetSite
    // 等待真实翻译控件可用（单例加载，失败静默降级为 false）
    isReady.value = await nuxtApp.$googleTranslateLoader.ensureLoaded()
    if (!isReady.value) {
      currentLang.value = target
      return currentLang.value
    }
    await applyLanguageToCombo(target)
    return currentLang.value
  }

  async function switchLanguage(lang: Gglang): Promise<boolean> {
    if (!SUPPORTED_LANGS.has(lang)) return false
    if (import.meta.server || !nuxtApp.$googleTranslateLoader) {
      currentLang.value = lang
      return false
    }
    isReady.value = await nuxtApp.$googleTranslateLoader.ensureLoaded()
    if (!isReady.value) {
      currentLang.value = lang
      return false
    }
    const applied = await applyLanguageToCombo(lang)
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
