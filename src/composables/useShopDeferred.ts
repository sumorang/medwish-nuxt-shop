import { useNuxtApp } from '#app'
import { useSite } from '~/composables/useSite'
import type { ShopDeferredPayload, ShopRouteTarget } from '~/types/shop'

/**
 * 未迁移入口统一处理器（D4）：
 * 唯一派发 Nuxt Hook `shop:deferred`，由 LayoutDeferredFeatureHost 统一展示一次轻提示。
 * 禁止在此调用 navigateTo 跳转未迁移路由，也不弹出任何本地重复提示。
 */
export function useShopDeferred() {
  const nuxtApp = useNuxtApp()
  const { site } = useSite()

  async function notifyDeferred(
    feature: ShopDeferredPayload['feature'],
    target?: ShopRouteTarget
  ): Promise<void> {
    if (import.meta.server) return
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
