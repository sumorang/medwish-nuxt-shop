import type { SiteConfig } from '~/types'

const DEFAULT_SITE: SiteConfig = {
  siteId: 0,
  siteCode: 'main',
  siteName: 'Medwish',
  basePath: '/',
  language: 'en',
  currency: 'USD'
}

/**
 * 站点信息 composable
 * SSR：从请求上下文读取；CSR：从 payload 反序列化的 useState 读取（同一值）。
 * 保证 SSR 与客户端水合站点信息一致。
 */
export const useSite = () => {
  const site = useState<SiteConfig>('site', () => {
    if (import.meta.server) {
      const event = useRequestEvent()
      return event?.context?.site ?? DEFAULT_SITE
    }
    return DEFAULT_SITE
  })

  const isMain = computed(() => site.value.siteId === 0)
  const isMx = computed(() => site.value.siteId === 1)

  return { site, isMain, isMx }
}
