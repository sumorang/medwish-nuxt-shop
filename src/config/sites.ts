import type { SiteDefinition } from '../types'

/**
 * 全局默认规范 Origin（唯一默认常量来源）
 * 运行时唯一有效值由 nuxt.config.ts 的 runtimeConfig.public.siteOrigin（NUXT_PUBLIC_SITE_ORIGIN）提供，
 * server/middleware/site.ts 将其传入 resolveSiteContext；此处常量仅作为构建默认值与兜底。
 */
export const DEFAULT_CANONICAL_ORIGIN = 'https://www.medwish.com'

/** 原 shop/src/views/index.vue L734 metaDescription 真实英文文案（主站与 MX 共用，无虚构西语文案） */
export const DEFAULT_HOME_DESCRIPTION = 'Medwish is a one-stop hospital project solutions provider connecting international healthcare buyers with medical equipment manufacturers and suppliers in China. Explore medical equipment, buy hospital furniture online, and source complete department packages through one platform. From equipment selection and procurement to international logistics, installation and after-sales support, Medwish helps simplify hospital projects worldwide. Submit your equipment list and request a quotation.'

/**
 * 静态站点定义（单一数据源）
 * 注意：
 * - 这里只放静态配置，不包含 requestBasePath / logicalPath / requestHost 等请求级数据
 * - 未来启用 MX 独立域名时，通过环境变量注入 MX_HOSTS（逗号分隔）或在此补充，禁止编造未确定域名
 */
export const SITE_DEFINITIONS: Record<'main' | 'mx', SiteDefinition> = {
  main: {
    siteCode: 'main',
    siteId: 0,
    siteName: 'Medwish',
    language: 'en',
    currency: 'USD',
    routePrefix: '',
    subPathPrefix: '',
    canonicalOrigin: DEFAULT_CANONICAL_ORIGIN,
    canonicalBasePath: '',
    translate: {
      originalLanguage: 'en',
      defaultTargetLanguage: 'en',
      includedLanguages: 'en,es,fr,pt,zh-CN'
    },
    seo: {
      // 原 shop/src/views/index.vue L732 pageTittle 真实英文文案
      homeTitle: 'One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform',
      defaultTitle: 'Medwish',
      defaultDescription: DEFAULT_HOME_DESCRIPTION,
      titleSuffix: 'Medwish',
      ogSiteName: 'Medwish',
      htmlLang: 'en',
      ogLocale: 'en_US'
    },
    allowedHosts: {
      prod: ['www.medwish.com', 'medwish.com'],
      staging: ['staging.medwish.com'],
      dev: ['localhost', '127.0.0.1', '[::1]']
    }
  },
  mx: {
    siteCode: 'mx',
    siteId: 1,
    siteName: 'Medwish Mexico',
    language: 'es',
    currency: 'MXN',
    routePrefix: '/mx',
    subPathPrefix: '/mx',
    canonicalOrigin: DEFAULT_CANONICAL_ORIGIN,
    canonicalBasePath: '/mx',
    translate: {
      originalLanguage: 'en',
      defaultTargetLanguage: 'es',
      includedLanguages: 'en,es,fr,pt,zh-CN'
    },
    seo: {
      homeTitle: 'Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture',
      defaultTitle: 'Medwish Mexico',
      defaultDescription: DEFAULT_HOME_DESCRIPTION,
      titleSuffix: 'Medwish Mexico',
      ogSiteName: 'Medwish Mexico',
      htmlLang: 'en',
      ogLocale: 'en_US'
    },
    allowedHosts: {
      // MX 独立域名尚未确定，默认空数组；通过 NUXT_MX_HOSTS 或后续审批后补充
      prod: [],
      staging: [],
      dev: ['mx.localhost']
    }
  }
}
