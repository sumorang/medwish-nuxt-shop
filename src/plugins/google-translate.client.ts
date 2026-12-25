import { useSite } from '~/composables/useSite'
import type { SiteCode } from '~/types'
import {
  GT_CONTAINER_ID,
  createGoogleTranslateLoader,
  type GoogleTranslateWindow
} from '~/utils/google-translate-core'

/**
 * Google Translate 客户端插件（B1.5，验收修正版）：
 * - 业务核心在 utils/google-translate-core.ts（可注入 DOM/时钟，单测直接驱动真实实现）；
 * - 此处仅负责把真实 window/document 适配进核心工厂，并在 app:mounted 同步站点语言；
 * - 保持旧站产品方案，Main/MX 站点切换与 SPA 路由切换复用同一实例，不重复加载。
 */
export default defineNuxtPlugin((nuxtApp) => {
  const win = () => window as unknown as GoogleTranslateWindow

  const loader = createGoogleTranslateLoader(
    win(),
    {
      getElementById: (id: string) => (typeof document === 'undefined' ? null : document.getElementById(id)),
      createElement: (tag: string) =>
        document.createElement(tag) as unknown as {
          id: string
          src: string
          async: boolean
          onload: (() => void) | null
          onerror: (() => void) | null
        },
      querySelector: (selector: string) => document.querySelector(selector),
      bodyAppendChild: (el: unknown) => {
        document.body.appendChild(el as Node)
      },
      cookie: typeof document === 'undefined' ? '' : document.cookie
    },
    { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) }
  )

  nuxtApp.hooks.hook('app:mounted', () => {
    const { site } = useSite()
    // 首次进入：Cookie 优先，缺失时按当前站点默认语言同步（Main en / MX es）
    void useGoogleTranslate()
      .syncLanguageForSite(site.value.siteCode as SiteCode)
      .catch(() => undefined)
  })

  return {
    provide: {
      googleTranslateLoader: loader
    }
  }
})

// 供 app.vue / 布局校验容器 id 与核心模块保持一致
export { GT_CONTAINER_ID }
