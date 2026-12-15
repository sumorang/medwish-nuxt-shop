<template>
  <div class="test-page">
    <div class="test-card">
      <h1>{{ error?.statusCode || 404 }} - 页面不存在</h1>
      <p style="color:#6b7280; margin-bottom:16px;">
        {{ error?.statusCode === 404 ? '您访问的页面不存在。' : '服务器出现错误。' }}
      </p>
      <div class="info-row">
        <span class="label">状态码</span>
        <span class="value">{{ error?.statusCode }}</span>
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
const props = defineProps<{ error: any }>()
const route = useRoute()
const { site } = useSite()
const { sitePath } = useSitePath()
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

useHead({
  title: `${props.error?.statusCode || 404} - Medwish`
})
</script>
