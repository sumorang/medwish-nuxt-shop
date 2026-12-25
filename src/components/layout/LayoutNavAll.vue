<script setup lang="ts">
import fallbackImg from '~/assets/images/layout/navAll.webp'
import type { NavTreeNode } from '~/types/shop'

const props = withDefaults(
  defineProps<{
    items?: NavTreeNode[]
    visible?: boolean
  }>(),
  {
    items: () => [],
    visible: false,
  }
)

const emit = defineEmits<{
  select: [node: NavTreeNode, ancestors: NavTreeNode[]]
  selectAll: []
}>()

const activeFirstId = ref<string | number | null>(null)

const activeFirst = computed(
  () => props.items.find((item) => item.id === activeFirstId.value) ?? props.items[0]
)

function handleSelect(node: NavTreeNode, ancestors: NavTreeNode[]) {
  emit('select', node, ancestors)
}
</script>

<template>
  <div v-show="visible" class="nav-all-panel">
    <div class="nav-all-inner">
      <div class="first-col">
        <button
          type="button"
          class="all-entry"
          @click="emit('selectAll')"
        >
          All Categories
        </button>
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="first-item"
          :class="{ active: activeFirst?.id === item.id }"
          @mouseenter="activeFirstId = item.id"
          @click="handleSelect(item, [])"
        >
          <span>{{ item.label }}</span>
          <span aria-hidden="true">›</span>
        </button>
        <div v-if="!items.length" class="empty-tip">Categories</div>
      </div>
      <div v-if="items.length" class="second-col">
        <template v-if="activeFirst?.children?.length">
          <div
            v-for="second in activeFirst.children"
            :key="second.id"
            class="second-group"
          >
            <button
              type="button"
              class="second-title"
              @click="handleSelect(second, [activeFirst])"
            >
              {{ second.label }}
            </button>
            <div class="third-grid">
              <button
                type="button"
                class="third-card"
                @click="handleSelect(second, [activeFirst])"
              >
                <img :src="fallbackImg" alt="" />
                <span>View all</span>
              </button>
              <button
                v-for="third in second.children ?? []"
                :key="third.id"
                type="button"
                class="third-card"
                @click="handleSelect(third, [activeFirst, second])"
              >
                <img :src="third.imgUrl || third.pic || fallbackImg" alt="" />
                <span>{{ third.label }}</span>
              </button>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.nav-all-panel {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 2050;
  width: 100%;
  background: #ffffff;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.12);
}

.nav-all-inner {
  display: flex;
  max-width: 1400px;
  max-height: calc(100vh - 150px);
  margin: 0 auto;
  overflow-x: hidden;
  overflow-y: auto;
}

.first-col {
  width: 240px;
  flex-shrink: 0;
  padding: 10px 0;
  border-right: 1px solid #eeeeee;
  background: #fafafa;
}

.all-entry,
.first-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 11px 18px;
  border: 0;
  background: transparent;
  color: #1f2937;
  font-size: 14px;
  text-align: left;
}

.all-entry {
  font-weight: 700;
}

.first-item:hover,
.first-item.active {
  background: #ffffff;
  color: var(--theme-green);
}

.empty-tip {
  padding: 12px 18px;
  color: #9ca3af;
  font-size: 13px;
}

.second-col {
  flex: 1;
  padding: 18px 24px;
}

.second-group + .second-group {
  margin-top: 18px;
}

.second-title {
  margin-bottom: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #111827;
  font-size: 15px;
  font-weight: 700;
}

.third-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.third-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  background: #ffffff;
  color: #374151;
  font-size: 12px;
}

.third-card img {
  width: 64px;
  height: 64px;
  object-fit: contain;
}
</style>
