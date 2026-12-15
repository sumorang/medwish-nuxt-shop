<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
// 全局初始化站点上下文（SSR 写入三个 useState），不依赖业务页面是否调用 useSitePath()
useSite()
// 普通页面全局唯一 SEO 派生（错误页由 error.vue 独立处理）
useSiteSeo()

// 客户端：mounted 后读取真实窗口宽度，按 winW>750 更新设备状态
const { device, realWidth, initialType, changedAfterMount } = useDevice()

if (import.meta.client) {
  onMounted(() => {
    const updateWidth = () => {
      realWidth.value = window.innerWidth
      // 按旧项目 winW>750 规则判断当前应为 PC 还是 mobile
      const shouldBePc = window.innerWidth > 750
      const currentIsPc = device.value.type === 'pc'
      // 若真实宽度判断与 SSR 估算不一致，记录变化（用于测试）
      if (shouldBePc !== currentIsPc) {
        changedAfterMount.value = true
      }
    }
    updateWidth()
    window.addEventListener('resize', updateWidth, { passive: true })
    onUnmounted(() => window.removeEventListener('resize', updateWidth))
  })
}
</script>
