<template>
  <SiteInfoCard title="Medwish 主站（Nuxt SSR 基础框架）" />
</template>

<script setup lang="ts">
// / 与 /index 均指向主站首页（与旧站 URL 保持一致）；首页完整固定标题由全局 useSiteSeo() 输出
definePageMeta({
  alias: ['/index'],
  // B1.1 公共布局：与旧站首页 headWrap / headWrapObj 保持一致
  shopLayout: {
    headWrap: true,
    headWrapObj: {
      headWrapPerch: false,
      homeFlag: true,
      backBtnShow: false,
      navStairShow: true,
      wathsappBtnShow: true,
      navBtnShow: true,
      moreMenuShow: false,
      crumbsTitle: '',
    },
  },
})
</script>
