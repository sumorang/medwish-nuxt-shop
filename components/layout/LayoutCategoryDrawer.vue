<script setup lang="ts">
import fallbackImg from '~/assets/images/layout/navAll.webp'
import type { NavTreeNode } from '~/types/shop'

const props = withDefaults(
  defineProps<{
    visible?: boolean
    items?: NavTreeNode[]
  }>(),
  {
    visible: false,
    items: () => [],
  }
)

const emit = defineEmits<{
  'update:visible': [value: boolean]
}>()

const { goCategory, goAllCategories } = useShopNavigation()
const currentFirst = ref<NavTreeNode | null>(null)

function close() {
  emit('update:visible', false)
}

function selectNode(node: NavTreeNode, ancestors: NavTreeNode[]) {
  close()
  void goCategory(node, ancestors)
}

function selectAll() {
  close()
  void goAllCategories()
}

watch(
  () => props.visible,
  (value) => {
    if (!value) currentFirst.value = null
  }
)
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="drawer-mask" @click.self="close">
      <aside class="category-drawer" role="dialog" aria-label="All categories">
        <div class="liu-hai-placeholder" />
        <template v-if="!currentFirst">
          <div class="drawer-top">
            <button type="button" class="top-item active" @click="selectAll">All</button>
          </div>
          <div class="drawer-body">
            <button
              v-for="item in items"
              :key="item.id"
              type="button"
              class="first-row"
              @click="currentFirst = item"
            >
              <img class="circle-img" :src="item.imgUrl || item.pic || fallbackImg" alt="" />
              <span class="row-label">{{ item.label }}</span>
              <span aria-hidden="true">›</span>
            </button>
            <div v-if="!items.length" class="drawer-empty">No categories available</div>
          </div>
        </template>
        <template v-else>
          <div class="drawer-top two">
            <button type="button" class="back-btn" aria-label="Back" @click="currentFirst = null">‹</button>
            <div class="top-item active single">{{ currentFirst.label }}</div>
          </div>
          <div class="drawer-body">
            <section v-for="second in currentFirst.children ?? []" :key="second.id" class="second-section">
              <button
                type="button"
                class="second-heading"
                @click="selectNode(second, [currentFirst!])"
              >
                {{ second.label }}
              </button>
              <div class="sub-grid">
                <button type="button" class="sub-card" @click="selectNode(second, [currentFirst!])">
                  <img :src="fallbackImg" alt="" />
                  <span>View all</span>
                </button>
                <button
                  v-for="third in second.children ?? []"
                  :key="third.id"
                  type="button"
                  class="sub-card"
                  @click="selectNode(third, [currentFirst!, second])"
                >
                  <img :src="third.imgUrl || third.pic || fallbackImg" alt="" />
                  <span>{{ third.label }}</span>
                </button>
              </div>
            </section>
          </div>
        </template>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: rgba(0, 0, 0, 0.45);
}

.category-drawer {
  width: 80%;
  max-width: 360px;
  height: 100%;
  background: #ffffff;
  overflow: hidden;
}

.drawer-top {
  height: 46px;
  line-height: 46px;
  border-bottom: 1px solid #e5e5e5;
}

.drawer-top.two {
  display: flex;
  align-items: center;
  padding: 0 14px;
}

.back-btn {
  width: 28px;
  border: 0;
  background: transparent;
  font-size: 28px;
  line-height: 1;
  text-align: left;
}

.top-item {
  position: relative;
  margin: 0 16px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #111827;
  font-size: 15px;
  font-weight: 600;
}

.top-item.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -12px;
  height: 2px;
  background: #111827;
}

.top-item.single {
  flex: 1;
  margin: 0;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-body {
  height: calc(100% - 46px);
  overflow-y: auto;
}

.first-row {
  display: flex;
  align-items: center;
  width: 100%;
  height: 64px;
  padding: 8px 16px;
  border: 0;
  border-bottom: 1px solid #f5f5f5;
  background: #ffffff;
  color: #1f2937;
  font-size: 14px;
  text-align: left;
}

.circle-img {
  width: 42px;
  height: 42px;
  margin-right: 10px;
  border: 1px solid #e5e5e5;
  border-radius: 50%;
  object-fit: cover;
}

.row-label {
  flex: 1;
}

.drawer-empty {
  padding: 24px 16px;
  color: #9ca3af;
  font-size: 14px;
}

.second-section {
  padding: 14px 16px;
}

.second-heading {
  margin-bottom: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #111827;
  font-size: 14px;
  font-weight: 700;
}

.sub-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.sub-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  background: #ffffff;
  color: #374151;
  font-size: 12px;
}

.sub-card img {
  width: 52px;
  height: 52px;
  object-fit: contain;
}
</style>
