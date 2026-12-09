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
    </div>

    <div class="nav-links">
      <NuxtLink to="/">主站首页 /</NuxtLink>
      <NuxtLink to="/mx/">墨西哥站 /mx/</NuxtLink>
      <NuxtLink to="/ssr-test">SSR 测试页</NuxtLink>
      <a href="/api/health" target="_blank">健康检查 /api/health</a>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()

const { site, isMx } = useSite()
const { device } = useDevice()

const ssrStatus = import.meta.server ? '服务端渲染（SSR）' : '客户端水合（Hydrated）'
</script>
