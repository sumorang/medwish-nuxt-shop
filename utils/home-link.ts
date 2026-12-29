import { SITE_DEFINITIONS } from '~/config/sites'
import { normalizeLogicalPath, stripBasePath } from '~/utils/site'
import { createMigratedRouteMatcher, toShopPath } from '~/utils/shop-navigation'
import type { SiteCode } from '~/types'
import type { DeferredFeatureKey } from '~/types/shop'

export interface ResolveHomeLinkContext {
  siteCode: SiteCode
  requestBasePath: '' | '/mx'
  requestHost?: string | null
  sitePath: (path: string) => string
  pagePlusImage?: string
  defaultDeferredFeature?: DeferredFeatureKey
}

export type ResolvedHomeLink =
  | { kind: 'none'; href: undefined }
  | {
      kind: 'internal'
      path: string
      query?: Record<string, string>
      hash?: string
      href: string
    }
  | {
      kind: 'deferred'
      path: string
      query?: Record<string, string>
      hash?: string
      feature: DeferredFeatureKey
      href: undefined
    }
  | {
      kind: 'external'
      href: string
    }

const normalizeHostname = (host: string | null | undefined): string =>
  String(host || '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')

const KNOWN_INTERNAL_HOSTS = new Set<string>([
  ...SITE_DEFINITIONS.main.allowedHosts.prod,
  ...SITE_DEFINITIONS.main.allowedHosts.staging,
  ...SITE_DEFINITIONS.main.allowedHosts.dev,
  ...SITE_DEFINITIONS.mx.allowedHosts.prod,
  ...SITE_DEFINITIONS.mx.allowedHosts.staging,
  ...SITE_DEFINITIONS.mx.allowedHosts.dev,
].map(normalizeHostname).filter(Boolean))

const isInternalHostname = (hostname: string, requestHost?: string | null): boolean => {
  const norm = normalizeHostname(hostname)
  if (!norm) return false
  if (KNOWN_INTERNAL_HOSTS.has(norm)) return true
  const reqNorm = normalizeHostname(requestHost)
  return Boolean(reqNorm && norm === reqNorm)
}

const searchParamsToRecord = (params: URLSearchParams): Record<string, string> | undefined => {
  const out: Record<string, string> = {}
  let hasAny = false
  for (const [k, v] of params.entries()) {
    out[k] = v
    hasAny = true
  }
  return hasAny ? out : undefined
}

const buildHrefWithQueryAndHash = (
  basePath: string,
  searchParams: URLSearchParams,
  hash: string
): string => {
  const qs = searchParams.toString()
  return `${basePath}${qs ? `?${qs}` : ''}${hash || ''}`
}

/**
 * 统一首页轮播与广告目标解析：
 * - 'annualcard' 走延后提示（绝不绕过登录），不输出可直达 href；
 * - 站内相对地址与站内绝对地址（按 SITE_DEFINITIONS 与当前 requestHost 识别）统一复用 createMigratedRouteMatcher：
 *   - 未迁移目标（如 /solution、https://www.medwish.com/solution）不输出 href，点击走一次 shop:deferred；
 *   - 已迁移目标保留 pathname、query、hash，并按主站 / MX 子路径 / MX 独立 Host 输出真实站点落点；
 * - 真实外链保持外链行为；若存在非空 pagePlusImage，按旧站约定编码并插入到 #hash 之前。
 */
export const resolveHomeLinkTarget = (
  rawUrl: string | null | undefined,
  ctx: ResolveHomeLinkContext
): ResolvedHomeLink => {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) return { kind: 'none', href: undefined }

  if (trimmed === 'annualcard') {
    return {
      kind: 'deferred',
      path: '/annualcard',
      feature: 'account',
      href: undefined,
    }
  }

  const isAbsoluteHttp = /^https?:\/\//i.test(trimmed)
  const isRelativePath = trimmed.startsWith('/') && !trimmed.startsWith('//')
  if (!isAbsoluteHttp && !isRelativePath) {
    return { kind: 'none', href: undefined }
  }

  let parsed: URL
  try {
    parsed = isAbsoluteHttp ? new URL(trimmed) : new URL(trimmed, 'https://www.medwish.com')
  } catch {
    return { kind: 'none', href: undefined }
  }

  if (isAbsoluteHttp && !isInternalHostname(parsed.hostname, ctx.requestHost)) {
    const pagePlus = typeof ctx.pagePlusImage === 'string' ? ctx.pagePlusImage.trim() : ''
    if (pagePlus) {
      parsed.searchParams.set('pagePlusImage', pagePlus)
    }
    return {
      kind: 'external',
      href: parsed.toString(),
    }
  }

  // 站内目标（相对地址或站内绝对地址）
  const physicalPath = toShopPath(parsed.pathname, ctx.requestBasePath, ctx.siteCode)
  const isMigrated = createMigratedRouteMatcher(ctx.requestBasePath, ctx.siteCode)(physicalPath)
  const query = searchParamsToRecord(parsed.searchParams)
  const hash = parsed.hash || undefined

  if (!isMigrated) {
    return {
      kind: 'deferred',
      path: parsed.pathname,
      ...(query ? { query } : {}),
      ...(hash ? { hash } : {}),
      feature: ctx.defaultDeferredFeature ?? 'category',
      href: undefined,
    }
  }

  // 公开 href 使用当前入口的逻辑路径 + sitePath（主站 /contact-us，MX 子路径 /mx/contact-us，MX 独立域名 /contact-us）
  // 客户端 navigateTo 使用物理路由路径（MX 独立域名为 /mx/contact-us，供 Vue Router 正确命中）
  const logicalPath = normalizeLogicalPath(stripBasePath(physicalPath, '/mx'))
  const publicPath = ctx.sitePath(logicalPath)
  const routePath = ctx.sitePath(physicalPath)
  const href = buildHrefWithQueryAndHash(publicPath, parsed.searchParams, parsed.hash)
  return {
    kind: 'internal',
    path: routePath,
    ...(query ? { query } : {}),
    ...(hash ? { hash } : {}),
    href,
  }
}
