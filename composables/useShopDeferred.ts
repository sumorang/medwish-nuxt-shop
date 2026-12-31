import { useNuxtApp } from '#app'
import { useSite } from '~/composables/useSite'
import type { ShopDeferredPayload, ShopRouteTarget } from '~/types/shop'
import { loadHandoffManifest, makeLegacyDocument } from '~/config/hybrid-handoff.mjs'

// Client-only latch: parallel button events cannot schedule two document navigations.
let handoffPending = false

/**
 * 未迁移入口统一处理器（D4）：
 * 唯一派发 Nuxt Hook `shop:deferred`，由 LayoutDeferredFeatureHost 统一展示一次轻提示。
 * 禁止在此调用 navigateTo 跳转未迁移路由，也不弹出任何本地重复提示。
 */
export function useShopDeferred() {
  const nuxtApp = useNuxtApp()
  const { site, requestContext } = useSite()
  const config = useRuntimeConfig()

  async function notifyDeferred(
    feature: ShopDeferredPayload['feature'],
    target?: ShopRouteTarget,
    allowDynamic = false
  ): Promise<void> {
    if (import.meta.server) return
    if (config.public.hybridHandoffEnabled === true && !(site.value.siteCode === 'mx' && requestContext.value?.requestBasePath !== '/mx')) {
      const base = site.value.siteCode === 'mx' ? '/mx' : ''
      const defaults: Partial<Record<ShopDeferredPayload['feature'], string>> = {
        auth: '/login', register: '/profiles-add', cart: '/cart', favourite: '/my', order: '/order', account: '/my',
      }
      const targetPath = target?.path === '/annualcard' ? '/grade' : target?.path || defaults[feature]
      if (targetPath) {
        const suffix = target?.rawSuffix ?? (target?.query ? `?${new URLSearchParams(target.query)}` : '')
        if (handoffPending) return
        handoffPending = true
        try {
          const manifest = await loadHandoffManifest()
          const here = window.location.pathname.slice(base.length) + window.location.search + window.location.hash
          const documentPath = makeLegacyDocument(targetPath + suffix, { base, manifest, allowDynamic, returnTo: here })
          if (documentPath) { window.location.assign(documentPath); return }
        } finally { handoffPending = false }
      }
    }
    const payload: ShopDeferredPayload = {
      feature,
      siteCode: site.value.siteCode as ShopDeferredPayload['siteCode'],
      ...(target?.path ? { path: target.path } : {}),
      ...(target?.query ? { query: { ...target.query } } : {}),
    }
    await nuxtApp.hooks.callHook('shop:deferred', payload)
  }

  return {
    notifyDeferred,
  }
}
