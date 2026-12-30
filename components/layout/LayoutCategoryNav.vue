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
const hoverOpened = ref(false)

function openFromHover() {
  if (!allOpen.value) {
    allOpen.value = true
    hoverOpened.value = true
  }
}

function closeAll() {
  allOpen.value = false
  hoverOpened.value = false
}

function toggleAll() {
  // The first mouse click following hover keeps the already-open menu open.
  if (hoverOpened.value) {
    hoverOpened.value = false
    return
  }
  allOpen.value = !allOpen.value
}

function selectCategory(node: NavTreeNode, ancestors: NavTreeNode[]) {
  closeAll()
  void goCategory(node, ancestors)
}
</script>

<template>
  <nav class="layout-category-nav" aria-label="Categories" @keydown.esc="closeAll">
    <div
      class="nav-all-trigger"
      @mouseenter="openFromHover"
      @mouseleave="closeAll"
    >
      <button
        type="button"
        class="all-btn"
        :aria-expanded="allOpen"
        aria-controls="pc-all-categories"
        @click="toggleAll"
      >
        Categories
        <span class="category-chevron" :class="{ open: allOpen }" aria-hidden="true" />
      </button>
      <LayoutNavAll
        :items="items"
        :visible="allOpen"
        @select="selectCategory"
        @close="closeAll"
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
  padding: 0 0.3rem 0 0.43rem;
}

.nav-all-trigger {
  /* The mega menu must be positioned against the full navigation, not this trigger. */
  width: 120px;
  flex-shrink: 0;
}

.all-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 14px;
  line-height: 36px;
  font-weight: 400;
}

.category-chevron {
  width: 7px;
  height: 7px;
  margin: -4px 0 0 7px;
  border: solid currentColor;
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
  transition: transform 0.15s ease;
}

.category-chevron.open {
  margin-top: 3px;
  transform: rotate(225deg);
}

.nav-one-wrap {
  flex: 1;
  min-width: 0;
}
</style>
