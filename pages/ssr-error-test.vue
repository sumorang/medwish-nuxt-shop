<template>
  <div class="test-page">
    <div class="test-card">
      <h1>SSR 可控 500 测试页</h1>
      <p>默认返回 200；仅当启动时开启 NUXT_SEO_TEST_ROUTES_ENABLED 且携带 ?boom=1 时触发测试用 500。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRuntimeConfig } from '#app'

definePageMeta({
  seo: {
    title: 'SSR 错误测试页',
    noindex: true
  }
})

const config = useRuntimeConfig()
const route = useRoute()

// 安全边界：
// 1. 必须在 SSR 且 Nitro 启动时显式设置 NUXT_SEO_TEST_ROUTES_ENABLED=true（默认 false），否则一律按 404 处理，生产公众无法触发故意 500。
// 2. 抛出的测试错误消息为固定常量，不包含服务器路径、堆栈或敏感信息；error.vue 亦不渲染 error.message / stack / data。
if (import.meta.server) {
  if (config.seoTestRoutesEnabled !== true) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  }
  if (route.query.boom === '1') {
    throw createError({
      statusCode: 500,
      statusMessage: 'Controlled SSR Test Error',
      message: 'Controlled SSR test failure'
    })
  }
}
</script>
