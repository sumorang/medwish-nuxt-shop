<template>
  <div class="test-page">
    <div class="ssr-flag">
      ✓ SSR 测试页：以下内容由服务端实际输出，可通过查看 HTTP 返回 HTML 源码验证。
    </div>

    <div class="test-card">
      <h1>SSR 测试页</h1>

      <h2>请求与站点</h2>
      <div class="info-row">
        <span class="label">当前请求路径</span>
        <span class="value">{{ route.path }}</span>
      </div>
      <div class="info-row">
        <span class="label">站点</span>
        <span class="value">{{ site.siteName }}（{{ site.siteCode }} / id={{ site.siteId }}）</span>
      </div>
      <div class="info-row">
        <span class="label">语言 / 币种</span>
        <span class="value">{{ site.language }} / {{ site.currency }}</span>
      </div>
      <div class="info-row">
        <span class="label">请求级站点上下文（M2）</span>
        <span class="value" data-testid="site-context">{{ siteContextText }}</span>
      </div>

      <h2 style="margin-top:20px;">设备识别</h2>
      <div class="info-row">
        <span class="label">服务端识别设备类型</span>
        <span class="value">
          <span class="badge" :class="device.type === 'pc' ? 'badge-pc' : 'badge-mobile'">{{ device.type }}</span>
        </span>
      </div>
      <div class="info-row">
        <span class="label">服务端预估宽度</span>
        <span class="value">{{ device.estimatedWidth }}px（来源 {{ device.source }}）</span>
      </div>
      <div class="info-row">
        <span class="label">水合时初始设备类型</span>
        <span class="value">{{ initialType }}</span>
      </div>
      <div class="info-row">
        <span class="label">当前窗口宽度（mounted 后）</span>
        <span class="value">{{ realWidth > 0 ? realWidth + 'px' : '（SSR/未 mounted）' }}</span>
      </div>
      <div class="info-row">
        <span class="label">当前是否 PC（winW&gt;750）</span>
        <span class="value">{{ isPc ? '是' : '否' }}</span>
      </div>
      <div class="info-row">
        <span class="label">mounted 后设备状态是否变化</span>
        <span class="value">{{ changedAfterMount ? '是（SSR 估算与真实宽度不一致）' : '否（一致）' }}</span>
      </div>

      <h2 style="margin-top:20px;">Pinia 状态</h2>
      <div class="info-row">
        <span class="label">Store 实例 ID</span>
        <span class="value">{{ appStore.instanceId }}</span>
      </div>
      <div class="info-row">
        <span class="label">请求计数</span>
        <span class="value">{{ appStore.requestCount }}</span>
      </div>
      <div class="info-row">
        <span class="label">SSR 完成标记</span>
        <span class="value">{{ ssrDone }}</span>
      </div>
    </div>

    <div class="test-card">
      <h2>Java 后端联调（/shop/pm/productType/44）</h2>
      <div class="info-row">
        <span class="label">SSR 直连后端</span>
        <span class="value" data-testid="ssr-api-result">{{ ssrApiText }}</span>
      </div>
      <div class="info-row">
        <span class="label">CSR /dev-api 代理</span>
        <span class="value" data-testid="csr-api-result">{{ csrApiText }}</span>
      </div>
      <button
        type="button"
        data-testid="csr-fetch-btn"
        :disabled="csrLoading"
        style="margin-top:12px;padding:6px 14px;border:1px solid #d1d5db;border-radius:6px;background:#fff;cursor:pointer;"
        @click="fetchByCsr"
      >
        {{ csrLoading ? '请求中...' : 'CSR 请求 /dev-api' }}
      </button>
    </div>

    <div class="nav-links">
      <NuxtLink :to="sitePath('/')">站点首页</NuxtLink>
      <NuxtLink :to="sitePath('/non-exist-page-test')">测试 404</NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ApiResponse } from '~/types/api'

interface CategoryInfo {
  typeId: number
  typeName: string
  langCode: string
}

definePageMeta({
  seo: {
    title: 'SSR 测试页',
    noindex: true
  }
})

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
      robotsDirective: requestSiteContext.robotsDirective ?? null
    })
  : '（SSR 阶段输出）'
const { device, realWidth, isPc, initialType, changedAfterMount } = useDevice()
const appStore = useAppStore()

// SSR 阶段初始化 store 并递增（验证状态序列化）
if (import.meta.server) {
  appStore.initInstance()
  appStore.increment()
}

const ssrDone = ref('否')
if (import.meta.server) {
  ssrDone.value = '是（服务端渲染完成）'
}
onMounted(() => {
  ssrDone.value = '已完成水合（客户端）'
})

const { $api } = useNuxtApp()

const { data: ssrCategory } = await useAsyncData<ApiResponse<CategoryInfo>>(
  'ssr-test-category-44',
  () => $api.get<ApiResponse<CategoryInfo>>('/shop/pm/productType/44', { withToken: false }),
  { server: true }
)

const ssrApiText = computed(() =>
  ssrCategory.value?.data
    ? `成功：code=${ssrCategory.value.code} ${ssrCategory.value.data.typeName} (#${ssrCategory.value.data.typeId})`
    : '未获取到数据'
)

const csrCategory = ref<ApiResponse<CategoryInfo> | null>(null)
const csrError = ref('')
const csrLoading = ref(false)
const csrRequested = ref(false)

const csrApiText = computed(() => {
  if (csrError.value) return `失败：${csrError.value}`
  if (csrCategory.value?.data) {
    return `成功：code=${csrCategory.value.code} ${csrCategory.value.data.typeName} (#${csrCategory.value.data.typeId})`
  }
  return csrRequested.value ? '请求中...' : '点击按钮发起 CSR 请求'
})

const fetchByCsr = async () => {
  csrRequested.value = true
  csrLoading.value = true
  csrError.value = ''
  try {
    csrCategory.value = await $api.get<ApiResponse<CategoryInfo>>('/shop/pm/productType/44', {
      withToken: false
    })
  } catch (err) {
    csrError.value = err instanceof Error ? err.message : String(err)
  } finally {
    csrLoading.value = false
  }
}
</script>
