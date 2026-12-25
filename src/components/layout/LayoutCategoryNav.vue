<script setup lang="ts">
import type { NavTreeNode } from '~/types/shop'

withDefaults(
  defineProps<{
    items?: NavTreeNode[]
    activeId?: string | number | null
  }>(),
  {
    items: () => [],
    activeId: null,
  }
)

const { goCategory, goAllCategories } = useShopNavigation()
const allOpen = ref(false)
</script>

<template>
  <nav class="layout-category-nav" aria-label="Categories">
    <div
      class="nav-all-trigger"
      @mouseenter="allOpen = true"
      @mouseleave="allOpen = false"
    >
      <button type="button" class="all-btn" @click="allOpen = !allOpen">
        <span class="hamburger" aria-hidden="true">☰</span>
        All Categories
      </button>
      <LayoutNavAll
        :items="items"
        :visible="allOpen"
        @select="(node, ancestors) => goCategory(node, ancestors)"
        @select-all="goAllCategories"
      />
    </div>
    <div class="nav-one-wrap">
      <LayoutNavOne
        :items="items"
        :active-id="activeId"
        @select-all="goAllCategories"
        @select="(node) => goCategory(node)"
      />
    </div>
  </nav>
</template>

<style scoped>
.layout-category-nav {
  position: relative;
  display: flex;
  height: 36px;
  padding: 0 3%;
}

.nav-all-trigger {
  position: relative;
  width: 160px;
  flex-shrink: 0;
}

.all-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  padding: 0 12px;
  border: 0;
  background: rgba(0, 0, 0, 0.12);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}

.hamburger {
  font-size: 15px;
}

.nav-one-wrap {
  flex: 1;
  min-width: 0;
  padding-left: 20px;
}
</style>
