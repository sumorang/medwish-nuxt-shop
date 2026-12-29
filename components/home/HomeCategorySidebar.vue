<script setup lang="ts">
import { computed, ref } from 'vue'
import type { NavTreeNode } from '~/types/shop'
import { useShopNavigation } from '~/composables/useShopNavigation'
import { useSitePath } from '~/composables/useSitePath'

const props = defineProps<{
  categories: readonly NavTreeNode[]
}>()

const { goCategory, goAllCategories, openSiteEntry } = useShopNavigation()
const { sitePath } = useSitePath()

const activeId = ref<string | number | null>(null)
const isHovering = ref(false)

const activeCategory = computed<NavTreeNode | null>(() => {
  if (!props.categories.length) return null
  if (activeId.value !== null) {
    const matched = props.categories.find((item) => item.id === activeId.value)
    if (matched) return matched
  }
  return props.categories[0] ?? null
})

const activeChildren = computed<readonly NavTreeNode[]>(() => activeCategory.value?.children ?? [])

const handleSelectLevel1 = (item: NavTreeNode) => {
  activeId.value = item.id
}

const handleClickCategory = (node: NavTreeNode, ancestors: readonly NavTreeNode[] = []) => {
  void goCategory(node, ancestors)
}

const handleClickStatic = (path: string) => {
  void openSiteEntry({ path }, 'account')
}
</script>

<template>
  <aside
    class="home-category-sidebar"
    aria-label="Product Categories"
    data-testid="home-category-sidebar"
    @mouseenter="isHovering = true"
    @mouseleave="isHovering = false"
  >
    <div class="sidebar-header">
      <h2 class="sidebar-title">Categories</h2>
      <button
        type="button"
        class="sidebar-all-btn"
        data-testid="home-all-categories-btn"
        @click="goAllCategories()"
      >
        All
      </button>
    </div>

    <div v-if="categories.length > 0" class="sidebar-body">
      <ul class="level1-list" data-testid="home-category-list">
        <li
          v-for="item in categories"
          :key="item.id"
          class="level1-item"
          :class="{ active: isHovering && activeCategory?.id === item.id }"
          @mouseenter="handleSelectLevel1(item)"
          @focusin="handleSelectLevel1(item)"
        >
          <button
            type="button"
            class="level1-btn"
            :data-testid="`home-cat-l1-${item.id}`"
            @click="handleClickCategory(item)"
          >
            <span class="level1-label">{{ item.label }}</span>
            <span class="level1-arrow" aria-hidden="true">›</span>
          </button>
        </li>
      </ul>

      <div
        v-if="isHovering && activeCategory"
        class="flyout-panel"
        data-testid="home-category-flyout"
      >
        <div class="flyout-top">
          <span class="flyout-heading">{{ activeCategory.label }}</span>
          <button
            type="button"
            class="flyout-view-all"
            @click="handleClickCategory(activeCategory)"
          >
            View all ›
          </button>
        </div>

        <div v-if="activeChildren.length > 0" class="flyout-groups">
          <div
            v-for="child in activeChildren"
            :key="child.id"
            class="flyout-group"
          >
            <button
              type="button"
              class="flyout-group-title"
              @click="handleClickCategory(child, [activeCategory])"
            >
              {{ child.label }}
            </button>
            <div class="flyout-sublist">
              <button
                type="button"
                class="flyout-subitem"
                @click="handleClickCategory(child, [activeCategory])"
              >
                View all
              </button>
              <button
                v-for="grand in (child.children || [])"
                :key="grand.id"
                type="button"
                class="flyout-subitem"
                @click="handleClickCategory(grand, [activeCategory, child])"
              >
                {{ grand.label }}
              </button>
            </div>
          </div>
        </div>
        <p v-else class="flyout-empty">
          Explore all medical equipment in {{ activeCategory.label }}.
        </p>
      </div>
    </div>

    <div v-else class="sidebar-fallback" data-testid="home-category-fallback">
      <p class="fallback-text">Browse medical equipment &amp; hospital furniture solutions.</p>
      <div class="fallback-links">
        <button type="button" class="fallback-link" @click="goAllCategories()">
          All Categories ›
        </button>
        <a
          :href="sitePath('/about-medwish')"
          class="fallback-link"
          @click.prevent="handleClickStatic('/about-medwish')"
        >
          About Medwish ›
        </a>
        <a
          :href="sitePath('/contact-us')"
          class="fallback-link"
          @click.prevent="handleClickStatic('/contact-us')"
        >
          Contact Us ›
        </a>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.home-category-sidebar {
  position: relative;
  width: 240px;
  flex-shrink: 0;
  background: #ffffff;
  border: 1px solid #e6ece7;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  height: 468px;
  box-sizing: border-box;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid #eef2ef;
}

.sidebar-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #1f2d22;
  line-height: 1.3;
}

.sidebar-all-btn {
  background: transparent;
  border: none;
  color: #008016;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  padding: 2px 4px;
}

.sidebar-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.level1-list {
  list-style: none;
  margin: 0;
  padding: 6px 0;
}

.level1-item.active .level1-btn,
.level1-btn:hover {
  background: #008016;
  color: #ffffff;
}

.level1-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 14px;
  background: transparent;
  border: none;
  text-align: left;
  font-size: 13.5px;
  line-height: 1.4;
  color: #222222;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.level1-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.level1-arrow {
  flex-shrink: 0;
  font-size: 15px;
  opacity: 0.7;
}

.flyout-panel {
  position: absolute;
  top: -1px;
  left: 238px;
  width: 680px;
  height: 468px;
  background: #ffffff;
  border: 1px solid #dce5de;
  border-radius: 0 8px 8px 0;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
  padding: 16px 20px;
  overflow-y: auto;
  z-index: 30;
  box-sizing: border-box;
}

.flyout-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  margin-bottom: 12px;
  border-bottom: 1px solid #eef2ef;
}

.flyout-heading {
  font-size: 16px;
  font-weight: 600;
  color: #008016;
}

.flyout-view-all {
  background: transparent;
  border: none;
  color: #008016;
  font-size: 13px;
  cursor: pointer;
}

.flyout-groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.flyout-group-title {
  background: transparent;
  border: none;
  padding: 0;
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2d22;
  cursor: pointer;
  text-align: left;
}

.flyout-group-title:hover {
  color: #008016;
}

.flyout-sublist {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}

.flyout-subitem {
  background: #f5f8f6;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 4px 10px;
  font-size: 12.5px;
  color: #3a463c;
  cursor: pointer;
}

.flyout-subitem:hover {
  border-color: #008016;
  color: #008016;
  background: #eef7f0;
}

.flyout-empty {
  margin: 8px 0;
  font-size: 13.5px;
  color: #556157;
}

.sidebar-fallback {
  padding: 16px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.fallback-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #4b5a4e;
}

.fallback-links {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fallback-link {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-radius: 6px;
  background: #f4f8f5;
  border: none;
  color: #008016;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  text-align: left;
}

.fallback-link:hover {
  background: #e6f2e8;
}
</style>
