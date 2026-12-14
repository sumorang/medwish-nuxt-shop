import type { FetchOptions } from 'ofetch'

declare module '#app' {
  interface NuxtApp {
    $api: ApiClient
    $apiRequest: ApiRequester
  }
}

// 后端统一响应包装（RuoYi-Vue-Plus）
export interface ApiResponse<T = unknown> {
  code: number
  msg: string
  data: T
}

// 请求自定义配置项（不进入 HTTP 请求头）
export interface ApiRequestConfig<T = unknown> {
  /** URL 查询参数 */
  query?: Record<string, unknown>
  /** @deprecated 请使用 query（兼容旧项目 axios 命名） */
  params?: Record<string, unknown>
  /** 请求体：普通对象自动按 JSON 序列化；FormData / Blob / 字符串原样发送 */
  body?: T | FormData | Blob | string | null
  /** 是否携带 Token（默认 true；设为 false 时不自动附加 Authorization） */
  withToken?: boolean
  /** 是否校验后端业务状态码 code（默认 true；设为 false 时直接返回响应体） */
  checkBusinessCode?: boolean
  /** 请求超时时间（毫秒），默认读取 runtimeConfig.public.apiTimeout */
  timeout?: number
  /** 自定义请求头（每次请求独立合并，不写入全局状态） */
  headers?: Record<string, string | undefined>
  /** 透传给 ofetch 的其他配置（如 credentials / signal / responseType） */
  fetchOptions?: Omit<FetchOptions<'json'>, 'method' | 'query' | 'params' | 'body' | 'headers' | 'baseURL' | 'timeout'>
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'

export type ApiRequester = <T = unknown>(
  url: string,
  method: HttpMethod,
  data?: unknown,
  config?: Omit<ApiRequestConfig, 'body'>
) => Promise<T>

export type ApiGet = <T = unknown>(url: string, config?: ApiRequestConfig) => Promise<T>
export type ApiPost = <T = unknown>(url: string, data?: unknown, config?: Omit<ApiRequestConfig, 'body'>) => Promise<T>
export type ApiPut = <T = unknown>(url: string, data?: unknown, config?: Omit<ApiRequestConfig, 'body'>) => Promise<T>
export type ApiDelete = <T = unknown>(url: string, config?: ApiRequestConfig) => Promise<T>
export type ApiUpload = <T = unknown>(url: string, formData: FormData, config?: Omit<ApiRequestConfig, 'body'>) => Promise<T>

export interface ApiClient {
  request: ApiRequester
  get: ApiGet
  post: ApiPost
  put: ApiPut
  delete: ApiDelete
  upload: ApiUpload
}

export type ApiErrorKind = 'http' | 'business' | 'timeout' | 'network' | 'abort'

/** 统一 API 异常对象 */
export class ApiError<T = unknown> extends Error {
  readonly kind: ApiErrorKind
  /** HTTP 状态码（业务错误时为 HTTP 状态码，通常为 200） */
  readonly status: number
  /** 后端业务状态码（非业务错误时为 undefined） */
  readonly code?: number
  readonly data?: T

  constructor(options: {
    kind: ApiErrorKind
    message: string
    status?: number
    code?: number
    data?: T
    cause?: unknown
  }) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'ApiError'
    this.kind = options.kind
    this.status = options.status ?? 0
    this.code = options.code
    this.data = options.data
  }
}
