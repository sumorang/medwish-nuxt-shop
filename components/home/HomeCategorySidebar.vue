<script setup lang="ts">
import { computed, ref } from 'vue'
import type { NavTreeNode } from '~/types/shop'
import { useShopNavigation } from '~/composables/useShopNavigation'
import { useSitePath } from '~/composables/useSitePath'
import CategoryCardImage from '~/components/layout/CategoryCardImage.vue'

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
                <CategoryCardImage :src="child.imgUrl" :pic="child.pic" view-all />
                <span>View all</span>
              </button>
              <button
                v-for="grand in (child.children || [])"
                :key="grand.id"
                type="button"
                class="flyout-subitem"
                @click="handleClickCategory(grand, [activeCategory, child])"
              >
                <CategoryCardImage :src="grand.imgUrl" :pic="grand.pic" />
                <span>{{ grand.label }}</span>
              </button>
            </div>
          </div>
        </div>
        <button v-else type="button" class="flyout-subitem" @click="handleClickCategory(activeCategory)">
          <CategoryCardImage :src="activeCategory.imgUrl" :pic="activeCategory.pic" view-all />
          <span>View all</span>
        </button>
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
  width: 238px;
  height: 508px;
  flex-shrink: 0;
  z-index: 9;
  display: flex;
  flex-direction: column;
}
.sidebar-title {
  margin: 0 0 0 -8px;
  padding: 13px 0;
  font-size: 16px;
  font-weight: bold;
  line-height: 16px;
  color: #000;
}
.sidebar-body { flex: 1; min-height: 0; }
.level1-list { height: 100%; overflow-y: auto; list-style: none; padding: 0; margin: 0; scrollbar-width: thin; scrollbar-color: transparent transparent; }
.level1-list:hover { scrollbar-color: #ccc transparent; }
.level1-btn {
  position: relative;
  width: 100%;
  height: 38px;
  padding: 0 30px 0 10px;
  border: 0;
  background: transparent;
  color: #333;
  text-align: left;
  font: inherit;
  font-size: 14px;
  line-height: 38px;
  cursor: pointer;
}
.level1-item.active .level1-btn, .level1-btn:hover { color: #008016; background: #f4f7fb; }
.level1-label { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.level1-arrow {
  position: absolute; right: 12px; top: 16px;
  width: 7px; height: 7px;
  border-top: 1px solid currentColor; border-right: 1px solid currentColor;
  transform: rotate(45deg); font-size: 0;
}
.flyout-panel {
  position: absolute; top: -18px; left: 100%;
  width: min(860px, 65vw); height: 544px;
  padding: 10px 30px; background: #fff;
  box-shadow: 0 2px 9px rgba(0,0,0,.14);
  overflow-y: auto; box-sizing: border-box;
}
.flyout-groups { display: flex; flex-direction: column; gap: 16px; }
.flyout-group-title {
  padding: 0; border: 0; background: transparent;
  font: inherit; color: #008016; font-size: 16px; text-align: left; cursor: pointer;
}
.flyout-sublist { display: flex; flex-wrap: wrap; }
.flyout-subitem {
  width: 132px; padding: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
  background: transparent; border: 0; color: #333; font: inherit; font-size: 14px; cursor: pointer;
}
.flyout-subitem span {
  height: 44px; padding: 0 5px; line-height: 22px;
  overflow: hidden; word-break: break-word; text-align: center;
}
.flyout-subitem:hover :deep(.category-card-image) {
  transform: scale(1.1); box-shadow: 0 0 5px rgba(0,0,0,.3);
}
.flyout-subitem:hover { color: #008016; }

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
