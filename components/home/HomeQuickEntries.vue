<script setup lang="ts">
import financialIcon from '~/assets/images/home/pc_icon_finacial.png'
import cityIcon from '~/assets/images/home/pc_icon_city.png'
import arIcon from '~/assets/images/home/pc_icon_AR.png'
import liveIcon from '~/assets/images/home/pc_icon_live.png'
import type { HomeQuickEntry } from '~/types/home'
import { useShopNavigation } from '~/composables/useShopNavigation'

defineProps<{
  isPc: boolean
}>()

const { navigateOrDefer } = useShopNavigation()

const entries: readonly HomeQuickEntry[] = [
  { key: 'financial', label: 'Financial Service', path: '/financing-services', feature: 'financing' },
  { key: 'city-partner', label: 'City Partner', path: '/city-partner', feature: 'account' },
  { key: 'ar-showroom', label: 'AR Showroom', path: '/ar', feature: 'category' },
  { key: 'live', label: 'Live', path: '/live', feature: 'article' },
]

const icons: Record<HomeQuickEntry['key'], string> = { financial: financialIcon, 'city-partner': cityIcon, 'ar-showroom': arIcon, live: liveIcon }

const handleClick = (entry: HomeQuickEntry) => {
  void navigateOrDefer({ path: entry.path }, entry.feature)
}
</script>

<template>
  <nav
    class="home-quick-entries"
    :class="{ 'is-mobile': !isPc }"
    aria-label="Quick Services"
    data-testid="home-quick-entries"
  >
    <button
      v-for="entry in entries"
      :key="entry.key"
      type="button"
      class="quick-item"
      :data-testid="`home-quick-${entry.key}`"
      @click="handleClick(entry)"
    >
      <img class="quick-icon" :src="icons[entry.key]" alt="" width="48" height="48" />
      <span class="quick-label">{{ entry.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.home-quick-entries {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 10px;
}
.quick-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 108px;
  padding: 0;
  border: 1px solid rgba(120, 192, 113, .4);
  border-radius: 4px;
  background: rgba(120, 192, 113, .2);
  color: #333;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.quick-item:hover { color: #008016; border-color: #008016; }
.quick-icon { display: block; width: 48px; height: 48px; object-fit: contain; }
.quick-label { max-width: 100%; text-align: center; }
.home-quick-entries.is-mobile {
  gap: 0;
  padding: .21rem .14rem;
  margin: 0;
}
.is-mobile .quick-item {
  margin: 0 .05rem;
  height: 1.29rem;
  font-size: .21rem;
}
.is-mobile .quick-icon { width: .84rem; height: .84rem; }
</style>
