/**
 * API 请求层插件
 * - 服务端：使用私有 runtimeConfig.apiInternalBase（内网地址，不暴露）
 * - 客户端：使用公开 runtimeConfig.public.apiBase（/prod-api 代理）
 * - 请求头按请求隔离，不使用模块级全局变量保存用户/Token
 */
export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()

  // SSR 用内网地址；CSR 用 /prod-api 相对路径
  const baseURL = import.meta.server ? config.apiInternalBase : config.public.apiBase

  /**
   * 统一请求方法
   * 基于 $fetch，每个请求独立创建，自动隔离请求头。
   */
  const apiFetch = async <T = any>(url: string, options: any = {}) => {
    // 按请求构建 headers（不从全局状态读取用户 Token）
    const headers: Record<string, string> = {
      'Content-Type': 'application/json;charset=utf-8',
      ...(options.headers || {})
    }

    // SSR 阶段透传当前请求的 cookie / authorization（如有）
    if (import.meta.server) {
      const event = useRequestEvent()
      const reqHeaders = event?.node.req.headers
      // 仅透传，不保存到任何全局状态
      if (reqHeaders?.cookie) headers['cookie'] = reqHeaders.cookie as string
      if (reqHeaders?.authorization) headers['Authorization'] = reqHeaders.authorization as string
    }

    try {
      const res = await $fetch<T>(url, {
        baseURL,
        ...options,
        headers
      })
      return res
    } catch (err: any) {
      // 统一异常处理（不泄露敏感信息）
      const status = err?.response?.status || err?.status || 500
      throw createError({
        statusCode: status,
        statusMessage: err?.message || 'API Request Error',
        fatal: false
      })
    }
  }

  return {
    provide: {
      api: apiFetch,
      apiBase: baseURL
    }
  }
})
