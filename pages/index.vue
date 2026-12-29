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

        <HomeArticleCategoriesStrip
          :article-categories="articleCategoryList"
          :is-pc="true"
        />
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
      <HomeArticleCategoriesStrip
        :article-categories="articleCategoryList"
        :is-pc="false"
      />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SiteCode } from '~/types'
import { useDevice } from '~/composables/useDevice'
import { useSite } from '~/composables/useSite'
import { useShopCategories } from '~/composables/useShopCategories'
import { useHomeAboveFold } from '~/composables/useHomeAboveFold'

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
const { navTreeList, articleCategoryList } = useShopCategories()
const { banners, advertisement, bannersStatus, adStatus, asyncData } = useHomeAboveFold()

await asyncData

const currentSiteCode = computed<SiteCode>(() => (site.value.siteCode === 'mx' ? 'mx' : 'main'))
</script>

<style scoped>
.home-page {
  width: 100%;
  box-sizing: border-box;
}

.home-top-pc {
  padding: 16px 0 32px;
  background: #f5f7f6;
}

.home-container {
  max-width: 1360px;
  margin: 0 auto;
  padding: 0 16px;
  box-sizing: border-box;
}

.pc-grid {
  display: flex;
  align-items: stretch;
  gap: 14px;
}

.pc-center-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.pc-right-col {
  width: 260px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.home-top-h5 {
  background: #f5f7f6;
  padding-bottom: 16px;
}
</style>
