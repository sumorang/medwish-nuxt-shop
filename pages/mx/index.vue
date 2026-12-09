<template>
  <SiteInfoCard title="Medwish 墨西哥站（Nuxt SSR 基础框架）" />
</template>

<script setup lang="ts">
// /mx 与 /mx/index 均指向 MX 站首页（与旧站 URL 保持一致）
definePageMeta({
  alias: ['/mx/index']
})
useHead({ title: 'Medwish Mexico - Nuxt SSR' })
</script>
