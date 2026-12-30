<script setup lang="ts">
import { SHOP_LINKS } from '~/config/shop-links'
import { trackWhatsAppClick } from '~/utils/track'
import type { NavTreeNode } from '~/types/shop'

withDefaults(
  defineProps<{
    categories?: NavTreeNode[]
    activeCategoryId?: string | number | null
  }>(),
  {
    categories: () => [],
    activeCategoryId: null,
  }
)

const { openExternal } = useShopNavigation()

function openWhatsApp() {
  trackWhatsAppClick('pc_header')
  openExternal(SHOP_LINKS.whatsapp)
}
</script>

<template>
  <header class="com-head">
    <div class="head-top">
      <LayoutLogo width="230px" height="36px" />
      <LayoutSearchBox />
      <div class="right-cont">
        <LayoutUserEntry />
        <LayoutCartEntry />
        <LayoutFavEntry />
        <button
          type="button"
          class="badge-icon-btn"
          title="WhatsApp"
          aria-label="WhatsApp customer service"
          @click="openWhatsApp"
        >
          <span class="badge-icon-box">
            <span class="badge-img"><img src="~/assets/images/layout/pc_icon_service.png" alt="" /></span>
            <span class="badge-info">service</span>
          </span>
        </button>
        <LayoutCurrencySwitcher variant="pc" />
        <LayoutLanguageSwitcher variant="pc" />
      </div>
    </div>
    <LayoutCategoryNav :items="categories" :active-id="activeCategoryId" />
  </header>
  <div class="com-head-perch" aria-hidden="true" />
</template>

<style scoped>
.com-head {
  position: fixed;
  z-index: 1999;
  top: 0;
  left: 0;
  width: 100%;
  background-color: var(--theme-green);
  font-family: "Helvetica Neue", Helvetica, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Arial, sans-serif;
  text-align: center;
}

.head-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  height: 81px;
  padding: 18px 64px;
}

.head-top :deep(.layout-logo) {
  justify-content: center;
}

.head-top :deep(.layout-logo img) {
  width: auto;
  height: 29px;
}

.right-cont {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 2px;
  flex-shrink: 0;
}

.badge-icon-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}

.right-cont :deep(.badge-icon-box) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 60px;
  height: 45px;
  padding: 0;
  border-radius: 4px;
  color: #fff;
  background: transparent;
}

.right-cont :deep(.badge-icon-box:hover),
.right-cont :deep(.layout-dropdown.open .badge-icon-box) {
  background-color: rgba(0, 0, 0, 0.3);
}

.right-cont :deep(.badge-img) {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 24px;
  width: auto;
  height: 24px;
}

.right-cont :deep(.badge-img img) {
  width: auto;
  height: 24px;
  object-fit: contain;
}

.right-cont :deep(.badge-img svg) {
  width: 22px;
  height: 22px;
}

.right-cont :deep(.badge-info) {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  text-align: center;
  text-transform: capitalize;
  white-space: nowrap;
}

.right-cont :deep(.layout-dropdown.open .badge-info) {
  color: #fee893;
}

.right-cont :deep(.dropdown-item) {
  display: block;
  width: 100%;
  padding: 5px 0;
  color: #000;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.6;
  text-align: center;
  border-radius: 0;
}

.right-cont :deep(.dropdown-item:hover),
.right-cont :deep(.dropdown-item.active) {
  background: transparent;
  color: var(--theme-green);
  font-weight: 400;
}

.com-head-perch {
  width: 100%;
  height: 117px;
}

@media (max-width: 1380px) {
  .head-top {
    padding-left: 3%;
    padding-right: 3%;
  }
}

@media (max-width: 1000px) {
  .head-top {
    height: 118px;
    position: relative;
    align-items: flex-start;
    padding-bottom: 50px;
    gap: 8px;
    padding-top: 12px;
  }

  .head-top :deep(.layout-search-box) {
    position: absolute;
    bottom: 5px;
    left: 5%;
    width: calc(100% - 280px);
    max-width: none;
  }

  .com-head-perch {
    height: 154px;
  }

}
</style>
