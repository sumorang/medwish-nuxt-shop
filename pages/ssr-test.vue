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

    <div class="nav-links">
      <NuxtLink to="/">主站 /</NuxtLink>
      <NuxtLink to="/mx/">墨西哥站 /mx/</NuxtLink>
      <NuxtLink to="/non-exist-page-test">测试 404</NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: 'SSR 测试页' })

const route = useRoute()
const { site } = useSite()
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
</script>
