import type {
  ApiClient,
  ApiErrorKind,
  ApiRequestConfig,
  ApiRequester,
  HttpMethod
} from '~/types/api'
import { ApiError } from '~/types/api'
import { createApiDeadline, DEFAULT_API_TIMEOUT_MS } from '~/config/api'
import { readLegacyToken } from '~/config/hybrid-handoff.mjs'

const TOKEN_COOKIE_NAME = 'shop_Admin-Token'
const API_PROXY_PREFIX = '/dev-api'

const hasOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key)

const isApiResponse = (value: unknown): value is { code: number; msg?: string; data?: unknown } =>
  typeof value === 'object' &&
  value !== null &&
  'code' in value &&
  typeof (value as { code: unknown }).code === 'number'

const toSingleHeader = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value.join('; ') : value

const normalizeTimeoutError = (err: unknown): { kind: ApiErrorKind; message: string } => {
  if (err instanceof Error) {
    if (err.name === 'AbortError') {
      return { kind: 'timeout', message: 'The system interface request timed out' }
    }
    if (/timed?\s*out|timeout/i.test(err.message)) {
      return { kind: 'timeout', message: 'The system interface request timed out' }
    }
  }
  return { kind: 'network', message: 'The back-end interface is improperly connected.' }
}

/**
 * API 请求层插件
 * - SSR：直连服务端私有 runtimeConfig.apiInternalBase，并透传当前请求的 Cookie / Authorization
 * - CSR：统一走相对路径 runtimeConfig.public.apiBase（/dev-api），由开发代理或 Nginx 剥离前缀后转发
 * - 所有请求上下文（Cookie / Token / Headers）均在单次请求内构建，禁止模块级缓存用户态，避免并发串号
 */
export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig()
  const publicApiBase = config.public.apiBase || API_PROXY_PREFIX
  const hybrid = config.public.hybridHandoffEnabled === true
  // Capture only this Nuxt application's request event during setup. Async
  // service chains may resume outside the composable context. No module state.
  const requestEvent = import.meta.server ? nuxtApp.ssrContext?.event : undefined

  const request: ApiRequester = async <T = unknown>(
    url: string,
    method: HttpMethod,
    data?: unknown,
    options: Omit<ApiRequestConfig, 'body'> = {}
  ): Promise<T> => {
    const {
      query,
      params,
      withToken = true,
      checkBusinessCode = true,
      headers: customHeaders,
      fetchOptions,
      timeout = Number(config.public.apiTimeout) || DEFAULT_API_TIMEOUT_MS
    } = options

    if (!url.startsWith('/') || url.startsWith('//')) {
      throw new ApiError({
        kind: 'http',
        status: 0,
        message: `[api] url must be a relative path starting with "/", got "${url}"`
      })
    }

    const headers = new Headers()
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData

    // 仅在发送 JSON 请求体时显式声明 Content-Type；FormData 由浏览器/undici 自动生成带 boundary 的 Content-Type
    if (data !== undefined && data !== null && !isFormData && typeof data !== 'string' && !(data instanceof Blob)) {
      headers.set('Content-Type', 'application/json;charset=utf-8')
    }
    headers.set('Accept', 'application/json')

    // 语言头与原项目保持一致（当前 ADR-3：英文原文，后端按 en 处理）
    headers.set('Content-Language', 'en_US')
    headers.set('Db-Language', 'en')

    // Read credentials from the captured per-request event, never a later composable.
    if (import.meta.server && !hybrid) {
      const reqHeaders = requestEvent?.node.req.headers
      const cookie = toSingleHeader(reqHeaders?.cookie)
      const authorization = toSingleHeader(reqHeaders?.authorization)
      if (!hybrid && cookie) headers.set('Cookie', cookie)
      if (!hybrid && withToken && authorization) headers.set('Authorization', authorization)
    }

    if (withToken) {
      let token = ''
      if (!hybrid && import.meta.client) {
        // 过渡期兼容旧站 sessionStorage；后续 user store Cookie 化完成后统一从 Cookie 读取
        const rawToken = sessionStorage.getItem(TOKEN_COOKIE_NAME)
        if (rawToken) {
          try {
            token = JSON.parse(rawToken) as string
          } catch {
            token = rawToken
          }
        }
      }
      if (!hybrid && !token) {
        const cookieToken = documentCookieValue(TOKEN_COOKIE_NAME)
        if (cookieToken) token = cookieToken
      }
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', token)
      }
    }

    if (customHeaders) {
      for (const [key, value] of Object.entries(customHeaders)) {
        if (value !== undefined) headers.set(key, value)
      }
    }

    // 开发代理 / Nginx 统一将 /dev-api/xxx 剥离为 /xxx，因此 CSR 拼上 /dev-api，SSR 直连 Java 根路径
    if (hybrid) {
      headers.delete('Authorization')
      headers.delete('Cookie')
      if (import.meta.client && withToken) {
        try {
          const token = readLegacyToken(window.localStorage)
          if (token) headers.set('Authorization', token)
        } catch { /* storage blocked */ }
      }
    }
    const baseURL = import.meta.server
      ? String(config.apiInternalBase || '').replace(/\/+$/, '')
      : publicApiBase.replace(/\/+$/, '')

    const mergedQuery = { ...(params || {}), ...(query || {}) }

    try {
      const res = await $fetch.raw<unknown>(url, {
        ...fetchOptions,
        // A caller-provided signal must not disable the timeout in ofetch.
        signal: createApiDeadline(timeout, fetchOptions?.signal),
        baseURL,
        method,
        query: Object.keys(mergedQuery).length > 0 ? mergedQuery : undefined,
        body: data as BodyInit | Record<string, unknown> | null | undefined,
        headers,
        timeout,
        credentials: hybrid && (import.meta.server || !withToken) ? 'omit' : (fetchOptions?.credentials ?? (import.meta.client ? 'same-origin' : undefined)),
        onRequestError({ error }) {
          throw new ApiError({
            ...normalizeTimeoutError(error),
            cause: error
          })
        }
      })

      // 后端业务状态码处理（RuoYi-Vue-Plus 约定 code === 200 为成功）
      if (checkBusinessCode && isApiResponse(res._data) && res._data.code !== 200) {
        const code = res._data.code
        const msg = res._data.msg || (code === 401 ? '认证失败，无法访问系统资源' : `Business error (code: ${code})`)
        throw new ApiError({
          kind: 'business',
          status: res.status,
          code,
          message: msg,
          data: res._data
        })
      }

      // 非 JSON / 无 code 字段的响应原样返回，由调用方类型约束
      return res._data as T
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        throw err
      }

      // ofetch FetchError：有 response 说明后端/代理返回了非 2xx HTTP 状态
      if (typeof err === 'object' && err !== null && 'response' in err) {
        const fetchErr = err as {
          status?: number
          statusCode?: number
          statusMessage?: string
          message?: string
          data?: unknown
          response?: { status?: number; _data?: unknown }
        }
        const status = fetchErr.response?.status ?? fetchErr.status ?? fetchErr.statusCode ?? 500
        const body = fetchErr.response?._data ?? fetchErr.data
        const bizMsg = isApiResponse(body) ? body.msg : undefined
        throw new ApiError({
          kind: status === 408 || status === 504 ? 'timeout' : 'http',
          status,
          code: isApiResponse(body) ? body.code : undefined,
          message: bizMsg || fetchErr.statusMessage || fetchErr.message || `HTTP ${status}`,
          data: body,
          cause: err
        })
      }

      const normalized = normalizeTimeoutError(err)
      throw new ApiError({ ...normalized, cause: err })
    }
  }

  // 仅在客户端提供读取非 HttpOnly Cookie 的能力（SSR 直接从请求头透传完整 Cookie）
  const documentCookieValue = (name: string): string => {
    if (import.meta.server) return ''
    const prefix = `${encodeURIComponent(name)}=`
    const item = document.cookie.split('; ').find((row) => row.startsWith(prefix))
    return item ? decodeURIComponent(item.slice(prefix.length)) : ''
  }

  const client: ApiClient = {
    request,
    get: <T = unknown>(url: string, options?: ApiRequestConfig) =>
      request<T>(url, 'GET', undefined, options),
    post: <T = unknown>(url: string, data?: unknown, options?: Omit<ApiRequestConfig, 'body'>) =>
      request<T>(url, 'POST', data, options),
    put: <T = unknown>(url: string, data?: unknown, options?: Omit<ApiRequestConfig, 'body'>) =>
      request<T>(url, 'PUT', data, options),
    delete: <T = unknown>(url: string, options?: ApiRequestConfig) =>
      request<T>(url, 'DELETE', undefined, options),
    upload: <T = unknown>(url: string, formData: FormData, options?: Omit<ApiRequestConfig, 'body'>) =>
      request<T>(url, 'POST', formData, options)
  }

  // 同时提供 $api 快捷方法与底层 request，兼容不同调用习惯
  return {
    provide: {
      api: client,
      apiRequest: request
    }
  }
})
