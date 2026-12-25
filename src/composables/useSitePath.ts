import { useRequestEvent } from '#app'

const EXTERNAL_SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:/
const PROTOCOL_RELATIVE_MX_RE = /^\/\/+(?=mx(?:[/?#]|$))/

/**
 * 按站点请求前缀生成站内路径（纯函数，供 SSR / CSR / 单测共用）
 *
 * 规则：
 * 1. 外部 URL（http://、https://、//cdn、mailto:、tel: 等）与纯 hash（#section）原样返回，不添加 /mx；
 *    但 //mx、//mx/...（段边界为 mx）视为误写的站内 MX 路径，剥离多余前导斜杠后走站内归一化
 * 2. 空路径或根路径 '/'：主站 / MX 独立域名为 '/'，MX 子路径为 '/mx/'
 * 3. query-only 输入（如 '?id=8'、'?id=8#spec'）：定位到【站点根路径】（'/?id=8' 或 '/mx/?id=8'），
 *    不会保留当前页面路径！若需在当前页面上仅修改 query，请使用 useRoute() + useRouter().replace({ query })
 * 4. 站内路径自动补齐当前入口前缀（MX 子路径为 /mx），已带 /mx 或 /mx/... 段前缀时不重复添加（/mxshop 不算）
 * 5. 完整保留 query 与 hash；MX 根前缀统一为 '/mx/'，其余非根路径去除末尾多余斜杠
 */
export const resolveSitePath = (requestBasePath: '' | '/mx', input: string): string => {
  const trimmed = (input || '').trim()
  if (!trimmed) {
    return requestBasePath ? `${requestBasePath}/` : '/'
  }
  const isMxDoubleSlash = PROTOCOL_RELATIVE_MX_RE.test(trimmed)
  const raw = isMxDoubleSlash ? trimmed.replace(PROTOCOL_RELATIVE_MX_RE, '/') : trimmed
  if (raw.startsWith('#') || (!isMxDoubleSlash && raw.startsWith('//')) || EXTERNAL_SCHEME_RE.test(raw)) {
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
  if (normalized === '/mx') {
    return `/mx/${suffix}`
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
  // 全局上下文已由 useSite()（app.vue）在 SSR 统一初始化；此处兜底调用确保单独使用时亦能取得同一状态
  const { requestContext: payloadContext } = useSite()
  const requestEvent = import.meta.server ? useRequestEvent() : undefined
  const serverBasePath: '' | '/mx' = requestEvent?.context?.site?.requestBasePath ?? ''

  const sitePath = (input: string): string => {
    const basePath = import.meta.server
      ? serverBasePath
      : (payloadContext.value?.requestBasePath ?? serverBasePath)
    return resolveSitePath(basePath, input)
  }

  return { sitePath }
}
