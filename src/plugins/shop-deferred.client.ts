import { useNuxtApp } from '#app'
import { createShopDeferredRegistry } from '~/utils/shop-deferred'

export default defineNuxtPlugin((nuxtApp) => {
  const registry = createShopDeferredRegistry()

  nuxtApp.hooks.hook('shop:deferred', async (payload) => {
    await registry.emit(payload)
  })

  return {
    provide: {
      shopDeferredRegistry: registry,
    },
  }
})
