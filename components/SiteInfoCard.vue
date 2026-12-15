<template>
  <div class="test-page">
    <div class="ssr-flag">
      ✓ 本页面内容由服务端渲染（SSR）输出，查看网页源代码（View Source）可见完整 HTML。
    </div>

    <div class="test-card">
      <h1>{{ title }}</h1>
      <div class="info-row">
        <span class="label">当前站点</span>
        <span class="value">
          <span class="badge" :class="isMx ? 'badge-mx' : 'badge-main'">{{ site.siteName }}</span>
        </span>
      </div>
      <div class="info-row">
        <span class="label">站点代码 siteCode</span>
        <span class="value">{{ site.siteCode }}</span>
      </div>
      <div class="info-row">
        <span class="label">站点 ID siteId</span>
        <span class="value">{{ site.siteId }}</span>
      </div>
      <div class="info-row">
        <span class="label">当前语言 language</span>
        <span class="value">{{ site.language }}</span>
      </div>
      <div class="info-row">
        <span class="label">币种 currency</span>
        <span class="value">{{ site.currency }}</span>
      </div>
      <div class="info-row">
        <span class="label">SSR 状态</span>
        <span class="value">{{ ssrStatus }}</span>
      </div>
      <div class="info-row">
        <span class="label">设备类型（服务端识别）</span>
        <span class="value">
          <span class="badge" :class="device.type === 'pc' ? 'badge-pc' : 'badge-mobile'">{{ device.type }}</span>
          （预估宽度 {{ device.estimatedWidth }}px，来源 {{ device.source }}）
        </span>
      </div>
      <div class="info-row">
        <span class="label">请求级站点上下文（SSR / CSR 同步）</span>
        <span class="value" data-testid="site-state">{{ siteStateText }}</span>
      </div>
      <div class="info-row">
        <span class="label">运行时环境 siteEnv</span>
        <span class="value" data-testid="site-env">{{ siteEnv }}</span>
      </div>
    </div>

    <div class="nav-links">
      <NuxtLink :to="sitePath('/')">站点首页</NuxtLink>
      <NuxtLink to="/ssr-test">SSR 测试页</NuxtLink>
      <button v-if="!isMx" type="button" data-testid="goto-mx-btn" @click="router.push('/mx/')">router.push('/mx/')</button>
      <a href="/api/health" target="_blank">健康检查 /api/health</a>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()

const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const { site, isMx } = useSite()
const { sitePath } = useSitePath()
const { device } = useDevice()

const siteEnv = computed(() => config.public.siteEnv)

const requestContext = useState('request-site-context', () => null)
const siteStateText = computed(() => JSON.stringify({
  siteId: site.value.siteId,
  siteCode: site.value.siteCode,
  language: site.value.language,
  currency: site.value.currency,
  requestBasePath: requestContext.value?.requestBasePath ?? '',
  matchedBy: requestContext.value?.matchedBy ?? '',
  routeName: route.name ?? '',
  homeLink: sitePath('/')
}))

// 与 ssr-test.vue 的 ssrDone 一致：SSR 与水合首帧输出同一值，mounted 后再切换为客户端状态，避免 hydration mismatch
const ssrStatus = ref('服务端渲染（SSR）')
onMounted(() => {
  ssrStatus.value = '已完成水合（客户端）'
})
</script>
