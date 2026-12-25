import type { ShopDeferredListener } from '~/types/shop'

/**
 * 请求级事件注册表：通过 Nuxt Plugin provide 挂载到每个 Nuxt App 实例，
 * 绝不使用模块级可变状态，保证 SSR 并发请求之间完全隔离。
 */
export function createShopDeferredRegistry() {
  const listeners = new Set<ShopDeferredListener>()

  return {
    on(listener: ShopDeferredListener): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async emit(payload: Parameters<ShopDeferredListener>[0]): Promise<void> {
      const snapshot = Array.from(listeners)
      await Promise.all(snapshot.map((listener) => listener(payload)))
    },
    clear(): void {
      listeners.clear()
    },
  }
}

export type ShopDeferredRegistry = ReturnType<typeof createShopDeferredRegistry>
