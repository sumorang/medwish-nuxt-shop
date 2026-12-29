<script setup lang="ts">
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
      <span class="quick-icon" aria-hidden="true">
        <svg v-if="entry.key === 'financial'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20M7 15h4" />
        </svg>
        <svg v-else-if="entry.key === 'city-partner'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M16 11c1.66 0 3-1.34 3-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zM8 11c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zM2 19c0-2.5 3-4 6-4s6 1.5 6 4M14 15.2c1.1-.13 2.1-.2 2.5-.2 2.8 0 5.5 1.4 5.5 4" />
        </svg>
        <svg v-else-if="entry.key === 'ar-showroom'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M12 3L3 7.5v9L12 21l9-4.5v-9L12 3z" />
          <path d="M12 12l9-4.5M12 12v9M12 12L3 7.5" />
        </svg>
        <svg v-else viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="12" cy="12" r="9" />
          <polygon points="10,8 16,12 10,16" fill="currentColor" stroke="none" />
        </svg>
      </span>
      <span class="quick-label">{{ entry.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.home-quick-entries {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.home-quick-entries.is-mobile {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: 10px 12px 6px;
  margin-top: 0;
  gap: 8px;
}

.quick-item {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 68px;
  padding: 0 10px;
  border: 1px solid #e6ece7;
  border-radius: 8px;
  background: #ffffff;
  color: #1f2d22;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.home-quick-entries.is-mobile .quick-item {
  height: 48px;
  font-size: 12.5px;
}

.quick-item:hover {
  border-color: #008016;
  color: #008016;
  background: #f4faf5;
}

.quick-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #eef7f0;
  color: #008016;
  flex-shrink: 0;
}

.home-quick-entries.is-mobile .quick-icon {
  width: 28px;
  height: 28px;
}

.quick-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
