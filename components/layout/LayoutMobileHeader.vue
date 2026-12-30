<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { SHOP_LINKS } from '~/config/shop-links'
import { trackWhatsAppClick } from '~/utils/track'
import type { NavTreeNode, ShopLayoutMeta } from '~/types/shop'

const props = withDefaults(
  defineProps<{
    layoutMeta: ShopLayoutMeta
    categories?: NavTreeNode[]
  }>(),
  {
    categories: () => [],
  }
)

const { goHome, goBack, goSearch, goCategory, goAllCategories, openExternal } = useShopNavigation()
const { notifyDeferred } = useShopDeferred()

const drawerVisible = ref(false)
const scrollY = ref(0)

function onScroll() {
  scrollY.value = window.scrollY || 0
}

function openWhatsApp() {
  trackWhatsAppClick('mobile_header')
  openExternal(SHOP_LINKS.whatsapp)
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <div class="com-head-warp" :class="{ 'is-transparent': layoutMeta.homeFlag && scrollY === 0 }">
    <div class="head-top">
      <button
        v-if="layoutMeta.backBtnShow"
        type="button"
        class="icon-head-item"
        aria-label="Back"
        @click="goBack()"
      >
        <img src="~/assets/images/layout/wrap/pc_icon_arrow_lift@2x.png" alt="" />
      </button>
      <button
        v-if="layoutMeta.navStairShow"
        type="button"
        class="icon-head-item"
        data-testid="mobile-category-trigger"
        aria-label="Open categories"
        @click="drawerVisible = true"
      >
        <img src="~/assets/images/layout/wrap/icon_category@2x.png" alt="" />
      </button>
      <button
        v-if="layoutMeta.wathsappBtnShow"
        type="button"
        class="icon-head-item"
        aria-label="WhatsApp"
        @click="openWhatsApp"
      >
        <img src="~/assets/images/layout/wrap/icon_email@2x.png" alt="" />
      </button>

      <div class="logo-center">
        <LayoutLogo width="128px" height="28px" />
      </div>

      <div class="right-icons">
        <LayoutLanguageSwitcher variant="mobile" />
        <LayoutCurrencySwitcher variant="mobile" />
        <button
          type="button"
          class="icon-head-item"
          data-testid="mobile-search-trigger"
          aria-label="Search"
          @click="notifyDeferred('search', { path: '/search' })"
        >
          <img src="~/assets/images/layout/wrap/icon_search@2x.png" alt="" />
        </button>
      </div>
    </div>

    <div v-if="layoutMeta.navBtnShow" class="nav-box">
      <button type="button" class="nav-item all" @click="goAllCategories">All</button>
      <button
        v-for="item in categories"
        :key="item.id"
        type="button"
        class="nav-item"
        @click="goCategory(item)"
      >
        {{ item.label }}
      </button>
    </div>
  </div>

  <div
    v-if="layoutMeta.headWrapPerch"
    class="com-head-warp-perch"
    :class="{ 'nav-show': layoutMeta.navBtnShow }"
    aria-hidden="true"
  />

  <LayoutCategoryDrawer v-model:visible="drawerVisible" :items="categories" />
</template>

<style scoped>
.com-head-warp {
  position: fixed;
  z-index: 1999;
  top: env(safe-area-inset-top, 0px);
  left: 0;
  width: 100%;
  background: var(--theme-green);
  transition: background-color 0.2s ease;
}

.com-head-warp.is-transparent {
  background-color: transparent;
}

.head-top {
  position: relative;
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 12px;
}

.logo-center {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}

.icon-head-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 2px;
  border: 0;
  background: transparent;
}

.icon-head-item img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}

.right-icons {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.nav-box {
  display: flex;
  gap: 18px;
  height: 36px;
  padding: 0 14px;
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
}

.nav-box::-webkit-scrollbar {
  display: none;
}

.nav-item {
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.92);
  font-size: 14px;
}

.nav-item.all {
  font-weight: 700;
}

.com-head-warp-perch {
  height: calc(env(safe-area-inset-top, 0px) + 44px);
}

.com-head-warp-perch.nav-show {
  height: calc(env(safe-area-inset-top, 0px) + 80px);
}
</style>
