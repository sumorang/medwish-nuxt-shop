<template>
  <SiteInfoCard title="Medwish 主站（Nuxt SSR 基础框架）" />
</template>

<script setup lang="ts">
// / 与 /index 均指向主站首页（与旧站 URL 保持一致）
definePageMeta({
  alias: ['/index']
})
useHead({ title: 'Medwish 主站 - Nuxt SSR' })
</script>
