<template>
  <div class="test-page">
    <div class="test-card">
      <h1>仅 useSite 测试页</h1>
      <p>本页面只调用 useSite()，不调用 useSitePath()，用于验证全局站点上下文初始化与 SPA 同步。</p>
      <div class="info-row">
        <span class="label">站点上下文</span>
        <span class="value" data-testid="site-only-state">{{ siteOnlyState }}</span>
      </div>
      <div class="info-row">
        <span class="label">运行时环境</span>
        <span class="value" data-testid="site-only-env">{{ siteEnv }}</span>
      </div>
      <div class="nav-links">
        <NuxtLink data-testid="site-only-home" :to="homeLink">当前站点首页</NuxtLink>
        <NuxtLink data-testid="site-only-ssr" :to="ssrLink">SSR 测试页</NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SiteConfig } from '~/types'

definePageMeta({
  seo: {
    title: '仅 useSite 测试页',
    noindex: true
  }
})

const { site, siteEnv, requestContext, mxAllowedHosts } = useSite()
const legacySite = useState<SiteConfig>('site', () => site.value)

const siteOnlyState = computed(() => JSON.stringify({
  siteId: site.value.siteId,
  siteCode: site.value.siteCode,
  language: site.value.language,
  currency: site.value.currency,
  requestBasePath: requestContext.value?.requestBasePath ?? null,
  matchedBy: requestContext.value?.matchedBy ?? null,
  siteEnv: siteEnv.value,
  mxAllowedHosts: mxAllowedHosts.value,
  legacySite: legacySite.value
}))

const basePath = computed(() => requestContext.value?.requestBasePath ?? '')
const homeLink = computed(() => basePath.value ? `${basePath.value}/` : '/')
const ssrLink = computed(() => `${basePath.value}/ssr-test`)
</script>
