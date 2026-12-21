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
      <LayoutLogo />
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
  text-align: center;
}

.head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 80px;
  padding: 18px 64px;
}

.right-cont {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.badge-icon-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}

.badge-icon-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 48px;
  height: 45px;
  padding: 4px 6px;
  border-radius: 4px;
  color: #ffffff;
}

.badge-icon-box:hover {
  background: rgba(255, 255, 255, 0.12);
}

.badge-img {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
}

.badge-img img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.badge-info {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.2;
}

.com-head-perch {
  width: 100%;
  height: 116px;
}

@media (max-width: 1280px) {
  .head-top {
    padding-left: 3%;
    padding-right: 3%;
  }
}

@media (max-width: 1100px) {
  .head-top {
    height: 116px;
    flex-wrap: wrap;
    align-content: center;
    gap: 8px;
    padding-top: 12px;
    padding-bottom: 12px;
  }

  .com-head-perch {
    height: 152px;
  }

  .badge-icon-box {
    min-width: 42px;
    padding: 4px 2px;
  }

  .badge-info {
    font-size: 11px;
  }
}
</style>
