import { useRequestEvent, useState } from '#app'
import type { RequestSiteContext } from '~/types'

const EXTERNAL_SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:/

/**
 * 按站点请求前缀生成站内路径（纯函数，供 SSR / CSR / 单测共用）
 *
 * 规则：
 * 1. 外部 URL（http://、https://、//cdn、mailto:、tel: 等）与纯 hash（#section）原样返回，不添加 /mx
 * 2. 空路径或根路径 '/'：主站 / MX 独立域名为 '/'，MX 子路径为 '/mx/'
 * 3. query-only 输入（如 '?id=8'、'?id=8#spec'）：定位到【站点根路径】（'/?id=8' 或 '/mx/?id=8'），
 *    不会保留当前页面路径！若需在当前页面上仅修改 query，请使用 useRoute() + useRouter().replace({ query })
 * 4. 站内路径自动补齐当前入口前缀（MX 子路径为 /mx），已带 /mx 或 /mx/... 段前缀时不重复添加（/mxshop 不算）
 * 5. 完整保留 query 与 hash；非根路径去除末尾多余斜杠
 */
export const resolveSitePath = (requestBasePath: '' | '/mx', input: string): string => {
  const raw = (input || '').trim()
  if (!raw) {
    return requestBasePath ? `${requestBasePath}/` : '/'
  }
  if (raw.startsWith('#') || raw.startsWith('//') || EXTERNAL_SCHEME_RE.test(raw)) {
    return raw
  }

  const base = requestBasePath === '/mx' ? '/mx' : ''
  if (raw.startsWith('?')) {
    return `${base || ''}/${raw}`
  }

  const match = raw.match(/^([^?#]*)([?#][\s\S]*)?$/)
  const pathname = match?.[1] || ''
  const suffix = match?.[2] || ''

  let normalized = pathname.replace(/\/{2,}/g, '/')
  if (!normalized.startsWith('/')) {
    normalized = `/${normalized}`
  }
  if (normalized === '/') {
    return `${base || ''}/${suffix}`
  }
  normalized = normalized.replace(/\/+$/, '')
  if (base && normalized === base) {
    return `${base}/${suffix}`
  }
  const alreadyPrefixed = normalized === '/mx' || normalized.startsWith('/mx/')
  const fullPath = base && !alreadyPrefixed ? `${base}${normalized}` : normalized
  return `${fullPath}${suffix}`
}

/**
 * 统一站内路径 composable
 *
 * 注意：sitePath('?id=8') 会定位到站点根路径（'/?id=8' 或 '/mx/?id=8'），
 * 若要在保留当前页面路径的前提下修改 query，请使用：
 *   const route = useRoute()
 *   const router = useRouter()
 *   router.replace({ path: route.path, query: { ...route.query, id: '8' } })
 */
export const useSitePath = () => {
  const requestEvent = import.meta.server ? useRequestEvent() : undefined
  const serverBasePath: '' | '/mx' = requestEvent?.context?.site?.requestBasePath ?? ''
  // 客户端从 Nuxt payload（__NUXT_DATA__ / useState）读取 SSR 序列化的同一上下文，避免 SSR/CSR 水合不一致
  const payloadContext = useState<RequestSiteContext | null>('request-site-context', () => null)
  if (import.meta.server && requestEvent?.context?.site) {
    payloadContext.value = requestEvent.context.site
  }

  const sitePath = (input: string): string => {
    const basePath = import.meta.server
      ? serverBasePath
      : (payloadContext.value?.requestBasePath ?? serverBasePath)
    return resolveSitePath(basePath, input)
  }

  return { sitePath }
}
