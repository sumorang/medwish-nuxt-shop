<template>
  <div class="test-page">
    <div class="test-card">
      <h1>{{ statusCode }} - {{ isNotFound ? '页面不存在' : '服务器出现错误' }}</h1>
      <p style="color:#6b7280; margin-bottom:16px;">
        {{ isNotFound ? '您访问的页面不存在。' : '服务器出现错误。' }}
      </p>
      <div class="info-row">
        <span class="label">状态码</span>
        <span class="value">{{ statusCode }}</span>
      </div>
      <div class="info-row">
        <span class="label">请求路径</span>
        <span class="value">{{ error?.url || route.path }}</span>
      </div>
      <div class="info-row">
        <span class="label">当前站点上下文</span>
        <span class="value" data-testid="error-site-context">{{ siteContextText }}</span>
      </div>
      <div class="nav-links">
        <NuxtLink :to="sitePath('/')">返回站点首页</NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app'
import { computed } from 'vue'
import { SITE_DEFINITIONS } from '~/config/sites'
import { resolvePageSeoTitle, resolveSiteLogicalPath } from '~/utils/site'
import type { SiteCode } from '~/types'

// 错误页不经过 app.vue（NuxtRoot 在 error 非空时直接渲染 error.vue），必须独立实现 SEO；
// 不读取、不渲染 error.message / error.statusText / error.stack / error.data，避免泄露内部异常信息。
const props = defineProps<{ error: NuxtError }>()
const route = useRoute()
const { site, requestContext } = useSite()
const { sitePath } = useSitePath()

const statusCode = computed(() => Number(props.error?.statusCode) || 404)
const isNotFound = computed(() => statusCode.value === 404)
const currentSiteCode = computed<SiteCode>(() => requestContext.value?.siteCode ?? (site.value.siteCode === 'mx' ? 'mx' : 'main'))
const siteSeo = computed(() => SITE_DEFINITIONS[currentSiteCode.value].seo)

const rawErrorTitle = computed(() => isNotFound.value ? '404 - Page Not Found' : '500 - Server Error')
const errorDescription = computed(() => isNotFound.value
  ? 'The page you requested could not be found.'
  : 'The server encountered an error. Please try again later.'
)

const resolvedTitle = computed(() => {
  const logicalPath = requestContext.value?.logicalPath ?? resolveSiteLogicalPath(route.path, currentSiteCode.value)
  return resolvePageSeoTitle({
    siteCode: currentSiteCode.value,
    logicalPath,
    rawTitle: rawErrorTitle.value
  })
})

useHead({
  titleTemplate: (title) => title ?? '',
  htmlAttrs: {
    lang: computed(() => siteSeo.value.htmlLang)
  },
  link: []
})

useSeoMeta({
  title: resolvedTitle,
  description: errorDescription,
  robots: 'noindex, nofollow',
  ogTitle: resolvedTitle,
  ogDescription: errorDescription,
  ogUrl: undefined,
  ogType: 'website',
  ogSiteName: computed(() => siteSeo.value.ogSiteName),
  ogLocale: computed(() => siteSeo.value.ogLocale),
  twitterCard: 'summary',
  twitterTitle: resolvedTitle,
  twitterDescription: errorDescription
})

const requestSiteContext = import.meta.server ? useRequestEvent()?.context?.site : undefined
const siteContextText = requestSiteContext
  ? JSON.stringify({
      siteId: requestSiteContext.siteId,
      siteCode: requestSiteContext.siteCode,
      matchedBy: requestSiteContext.matchedBy,
      requestBasePath: requestSiteContext.requestBasePath,
      logicalPath: requestSiteContext.logicalPath,
      isTrustedHost: requestSiteContext.isTrustedHost,
      canonicalUrl: requestSiteContext.canonicalUrl,
      robotsDirective: requestSiteContext.robotsDirective ?? null,
      legacyBasePath: site.value.basePath
    })
  : '（SSR 阶段输出）'
</script>
