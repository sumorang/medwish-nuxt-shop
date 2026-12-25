<script setup lang="ts">
import { computed } from 'vue'
import homeActive from '~/assets/images/layout/wrap/icon_home2@2x.png'
import homeInactive from '~/assets/images/layout/wrap/icon_home@2x.png'
import cartActive from '~/assets/images/layout/wrap/icon_cart2@2x.png'
import cartInactive from '~/assets/images/layout/wrap/icon_cart@2x.png'
import orderActive from '~/assets/images/layout/wrap/icon_category2@2x.png'
import orderInactive from '~/assets/images/layout/wrap/icon_category11@2x.png'
import meActive from '~/assets/images/layout/wrap/icon_me1@2x.png'
import meInactive from '~/assets/images/layout/wrap/icon_me@2x.png'
import type { DeferredFeatureKey } from '~/types/shop'

const route = useRoute()
const { navigateOrDefer } = useShopNavigation()
const { notifyDeferred } = useShopDeferred()

const tabs = [
  { key: 'home', label: 'Home', path: '/index', activeIcon: homeActive, inactiveIcon: homeInactive },
  { key: 'cart', label: 'Cart', path: '/cart', activeIcon: cartActive, inactiveIcon: cartInactive },
  { key: 'order', label: 'Order', path: '/order', activeIcon: orderActive, inactiveIcon: orderInactive },
  { key: 'me', label: 'Me', path: '/my', activeIcon: meActive, inactiveIcon: meInactive },
] as const

const activeKey = computed(() => {
  const logical = route.meta?.site === 'mx'
    ? (route.path.replace(/^\/mx(?=\/|$)/, '') || '/')
    : route.path
  const normalized = logical === '/' ? '/index' : logical.replace(/\/$/, '')
  const matched = tabs.find((tab) => tab.path === normalized)
  return matched?.key ?? ''
})

async function onTabClick(tab: (typeof tabs)[number]) {
  if (tab.key === 'home') {
    await navigateOrDefer({ path: '/index' }, 'account')
    return
  }
  const featureMap: Record<string, DeferredFeatureKey> = {
    cart: 'cart',
    order: 'order',
    me: 'account',
  }
  await notifyDeferred(featureMap[tab.key] ?? 'account')
}
</script>

<template>
  <nav class="com-footer-warp" aria-label="Bottom navigation">
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      class="tab-item"
      :class="{ active: activeKey === tab.key }"
      :data-testid="`tabbar-${tab.key}`"
      @click="onTabClick(tab)"
    >
      <img :src="activeKey === tab.key ? tab.activeIcon : tab.inactiveIcon" alt="" />
      <span>{{ tab.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.com-footer-warp {
  position: fixed;
  z-index: 2000;
  left: 0;
  bottom: 0;
  display: flex;
  width: 100%;
  height: calc(50px + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  border-top: 1px solid #e5e7eb;
  background: #ffffff;
}

.tab-item {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: 0;
  background: transparent;
  color: #6b7280;
  font-size: 12px;
  font-weight: 600;
}

.tab-item.active {
  color: var(--theme-green);
}

.tab-item img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
</style>
