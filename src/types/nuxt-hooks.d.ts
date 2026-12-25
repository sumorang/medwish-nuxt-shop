import type { ShopDeferredPayload } from './shop'

declare module 'nuxt/app' {
  interface RuntimeNuxtHooks {
    'shop:deferred': (payload: ShopDeferredPayload) => void | Promise<void>
  }
}

export {}
