import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { SITE_DEFINITIONS } from '~/config/sites'
import type { SiteCode, StaticPageJsonLdInput } from '~/types/shop'
import { useSite } from '~/composables/useSite'
import { resolveSitePath } from '~/composables/useSitePath'
import { normalizeLogicalPath } from '~/utils/site'

/**
 * 与旧站 5 个政策页 dynamicSchema 完全一致的 Organization 节点（无虚构业务数据）
 */
export const STATIC_PAGE_ORGANIZATION_SCHEMA = Object.freeze({
  '@type': 'Organization',
  name: 'MedWish',
  url: 'https://www.medwish.com',
  logo: 'https://www.medwish.com/favicon.ico',
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+86-13073336659',
    email: 'info@medwish.com',
    availableLanguage: ['English', 'Chinese', 'Spanish'],
    contactType: 'customer service',
  },
  certification: ['CE', 'ISO 13485', 'FDA'],
  description:
    'MedWish is a leading global B2B supplier of medical devices, providing hospitals worldwide with one-stop solutions that include hospital furniture and medical equipment supply, logistics, payment, financing, hospital construction, and after-sales services. The company holds CE, ISO, and FDA certifications.',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Aoyang International Building',
    addressLocality: 'Zhangjiagang',
    addressRegion: 'Jiangsu',
    postalCode: '215600',
    addressCountry: 'CN',
  },
  sameAs: [
    'https://www.facebook.com/medicalequipmentmarketplace',
    'https://www.youtube.com/@medwishchina',
  ],
  industry: 'Medical Device Supply',
  foundingLocation: 'Suzhou, China',
})

/**
 * 构建政策页 JSON-LD（WebPage + Organization @graph）。
 * URL 优先使用请求级 requestContext.canonicalUrl（SSR 与水合一致），避免旧站 onMounted 才插入导致首屏缺失。
 */
export function buildStaticPageJsonLd(
  input: StaticPageJsonLdInput & { canonicalUrl?: string | null; logicalPath?: string; siteCode?: SiteCode }
) {
  const fallbackPath = input.logicalPath
    ? resolveSitePath(input.siteCode === 'mx' ? '/mx' : '', normalizeLogicalPath(input.logicalPath))
    : '/'
  const pageUrl = input.url || input.canonicalUrl || `${SITE_DEFINITIONS.main.canonicalOrigin}${fallbackPath}`

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': input.pageType ?? 'WebPage',
        url: pageUrl,
        name: input.name,
        keywords: input.name,
        description: input.description,
        isPartOf: {
          '@type': 'WebSite',
          name: 'Medwish.com',
          url: 'https://www.medwish.com',
        },
      },
      STATIC_PAGE_ORGANIZATION_SCHEMA,
    ],
  }
}

export function useStaticPageJsonLd(input: MaybeRefOrGetter<StaticPageJsonLdInput>) {
  const { site, requestContext } = useSite()

  const schemaJson = computed(() => {
    const resolved = toValue(input)
    const siteCode: SiteCode =
      (requestContext.value?.siteCode ?? site.value.siteCode) === 'mx' ? 'mx' : 'main'
    const schema = buildStaticPageJsonLd({
      ...resolved,
      canonicalUrl: requestContext.value?.canonicalUrl,
      logicalPath: requestContext.value?.logicalPath ?? site.value.basePath,
      siteCode,
    })
    // 转义 '<' 防止正文中的特殊字符提前闭合 script 标签，JSON.parse 可无损还原
    return JSON.stringify(schema).replace(/</g, '\\u003c')
  })

  useHead({
    script: [
      {
        key: 'jsonld-static-page',
        type: 'application/ld+json',
        innerHTML: schemaJson,
      },
    ],
  })
}
