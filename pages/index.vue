<template>
  <div
    class="home-page"
    :class="{ 'is-pc': isPc, 'is-mobile': !isPc }"
    data-testid="home-above-fold"
    :data-site-code="currentSiteCode"
    :data-device="isPc ? 'pc' : 'mobile'"
    :data-banners-status="bannersStatus"
    :data-ad-status="adStatus"
  >
    <!-- PC 首屏：左侧分类栏 + 中央轮播与四大快捷入口 + 右侧顶部广告与切站卡 -->
    <section v-if="isPc" class="home-top-pc" data-testid="home-top-pc">
      <div class="home-container">
        <div class="pc-grid">
          <HomeCategorySidebar :categories="navTreeList" />

          <div class="pc-center-col">
            <HomeHeroCarousel
              :banners="banners"
              :status="bannersStatus"
              :site-code="currentSiteCode"
              :is-pc="true"
            />
            <HomeQuickEntries :is-pc="true" />
          </div>

          <div class="pc-right-col">
            <HomeTopAd
              :advertisement="advertisement"
              :status="adStatus"
              :is-pc="true"
            />
            <HomeSiteSwitchCard :is-pc="true" />
          </div>
        </div>

      </div>
    </section>

    <!-- H5 首屏：顶部轮播 + 四大快捷入口 + 切站横幅 + 顶部广告 + 资讯分类 -->
    <section v-else class="home-top-h5" data-testid="home-top-h5">
      <HomeHeroCarousel
        :banners="banners"
        :status="bannersStatus"
        :site-code="currentSiteCode"
        :is-pc="false"
      />
      <HomeQuickEntries :is-pc="false" />
      <HomeSiteSwitchCard :is-pc="false" />
      <HomeTopAd
        :advertisement="advertisement"
        :status="adStatus"
        :is-pc="false"
      />
    </section>
    <HomeBelowFold />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SiteCode } from '~/types'
import { useDevice } from '~/composables/useDevice'
import { useSite } from '~/composables/useSite'
import { useShopCategories } from '~/composables/useShopCategories'
import { useHomeAboveFold } from '~/composables/useHomeAboveFold'
import HomeBelowFold from '~/components/home/HomeBelowFold.vue'

// / 与 /index 均指向主站首页（与旧站 URL 保持一致）；首页完整固定标题与 SEO 由全局 useSiteSeo() 输出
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

const { isPc } = useDevice()
const { site } = useSite()
const { navTreeList } = useShopCategories()
const { banners, advertisement, bannersStatus, adStatus, asyncData } = useHomeAboveFold()

await asyncData

const currentSiteCode = computed<SiteCode>(() => (site.value.siteCode === 'mx' ? 'mx' : 'main'))
</script>

<style scoped>
.home-page {
  width: 100%;
  box-sizing: border-box;
  font-family: 'Helvetica Neue', Helvetica, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', Arial, sans-serif;
}

.home-top-pc {
  padding: 25px 0 18px;
  background: #f4f7fb;
}

.home-container {
  width: 1370px;
  max-width: 100%;
  margin: 0 auto;
  padding: 18px 20px;
  box-sizing: border-box;
  background: #fff;
}

.pc-grid {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.pc-center-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.pc-right-col {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.home-top-h5 {
  background: #fff;
  padding-bottom: 0.21rem;
}

@media (max-width: 1580px) {
  .home-container { width: 87%; }
}

/* Keep the legacy breakpoint: the navigation is available in the header on narrow PC. */
@media (max-width: 1290px) {
  .pc-grid > :deep(.home-category-sidebar) { display: none; }
}

/* Protect the existing 751px PC breakpoint even on unusually narrow desktop windows. */
@media (min-width: 751px) and (max-width: 900px) {
  .pc-right-col { width: min(240px, 30%); }
}
</style>
