import { defineStore } from 'pinia'

/**
 * 最小化 app Store（测试用）
 * Nuxt SSR 下每个请求独立 Pinia 实例，状态隔离。
 */
export const useAppStore = defineStore('app', () => {
  // 请求计数（测试 SSR 状态序列化/水合）
  const requestCount = ref(0)
  // 随机标识（验证不同请求状态隔离）
  const instanceId = ref('')

  const initInstance = () => {
    if (!instanceId.value) {
      instanceId.value = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    }
  }

  const increment = () => {
    requestCount.value++
  }

  return { requestCount, instanceId, initInstance, increment }
})
