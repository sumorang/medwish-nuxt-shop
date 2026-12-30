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
  close: []
}>()

const activeFirstId = ref<string | number | null>(null)
const secondColumn = ref<HTMLElement | null>(null)
const firstColumn = ref<HTMLElement | null>(null)
const activeFirst = computed(
  () => props.items.find((item) => item.id === activeFirstId.value) ?? props.items[0]
)

watch(() => props.items, () => {
  activeFirstId.value = props.items[0]?.id ?? null
  if (firstColumn.value) firstColumn.value.scrollTop = 0
})

watch(activeFirst, () => {
  if (secondColumn.value) secondColumn.value.scrollTop = 0
})

function onCategoryImageError(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  if (image.getAttribute('src') !== fallbackImg) image.src = fallbackImg
}

function handleSelect(node: NavTreeNode, ancestors: NavTreeNode[]) {
  emit('select', node, ancestors)
}
</script>

<template>
  <div v-show="visible" id="pc-all-categories" class="nav-all-panel">
    <div class="nav-all-backdrop" aria-hidden="true" @mouseenter="emit('close')" @click="emit('close')" />
    <div class="nav-all-inner">
      <div ref="firstColumn" class="first-col">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="first-item"
          :class="{ active: activeFirst?.id === item.id }"
          :title="item.label"
          @mouseenter="activeFirstId = item.id"
          @focus="activeFirstId = item.id"
          @click="handleSelect(item, [])"
        >
          <span class="first-label">{{ item.label }}</span>
          <span class="first-arrow" aria-hidden="true" />
        </button>
        <div v-if="!items.length" class="empty-tip">Categories</div>
      </div>
      <div v-if="items.length" ref="secondColumn" class="second-col">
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
                <img :key="second.imgUrl || second.pic || fallbackImg" :src="second.imgUrl || second.pic || fallbackImg" loading="lazy" alt="" @error="onCategoryImageError" />
                <span>View all</span>
              </button>
              <button
                v-for="third in second.children ?? []"
                :key="third.id"
                type="button"
                class="third-card"
                @click="handleSelect(third, [activeFirst, second])"
              >
                <img :key="third.imgUrl || third.pic || fallbackImg" :src="third.imgUrl || third.pic || fallbackImg" loading="lazy" alt="" @error="onCategoryImageError" />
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
  top: calc(100% - 6px);
  left: 0;
  right: 0;
  z-index: 2050;
  height: calc(100vh - 111px);
  color: #222;
}

.nav-all-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
}

.nav-all-inner {
  position: relative;
  display: flex;
  width: 100%;
  height: 496px;
  max-height: 66vh;
  overflow: hidden;
  padding-left: 45px;
  background: #fff;
}

.first-col {
  width: 238px;
  flex-shrink: 0;
  overflow-y: auto;
  padding: 20px 20px 20px 0;
  scrollbar-width: thin;
}

.first-item {
  display: block;
  position: relative;
  width: 100%;
  height: 38px;
  padding: 0 30px 0 10px;
  border: 0;
  background: transparent;
  color: #222;
  font-size: 14px;
  line-height: 38px;
  text-align: left;
}

.first-label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.first-arrow {
  position: absolute;
  top: 15px;
  right: 10px;
  width: 7px;
  height: 7px;
  border: solid currentColor;
  border-width: 1px 1px 0 0;
  transform: rotate(45deg);
}

.first-item:hover,
.first-item.active {
  background-color: #e5e5e5;
}

.empty-tip {
  padding: 12px 10px;
  color: #9ca3af;
  font-size: 13px;
  text-align: left;
}

.second-col {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 20px 45px;
  scrollbar-width: thin;
}

.second-group {
  width: 100%;
  padding-bottom: 10px;
}

.second-title {
  display: block;
  margin-bottom: 20px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--theme-green);
  font-size: 16px;
  line-height: 1.6;
  font-weight: bold;
  text-align: left;
}

.third-grid {
  display: flex;
  flex-wrap: wrap;
}

.third-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 132px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #222;
  font-size: 14px;
}

.third-card img {
  display: block;
  width: 82px;
  height: 82px;
  border-radius: 50%;
  object-fit: cover;
  transition: transform 0.2s, box-shadow 0.2s;
}

.third-card:hover img {
  transform: scale(1.1);
  box-shadow: 0 0 5px rgba(0, 0, 0, 0.3);
}

.third-card span {
  height: 44px;
  line-height: 22px;
  overflow: hidden;
  padding: 0 5px;
  word-break: break-word;
  text-align: center;
}

@media (max-width: 1000px) {
  .nav-all-panel {
    top: 100%;
    height: calc(100vh - 154px);
  }

  .nav-all-inner {
    padding-left: 24px;
  }

  .second-col {
    padding: 20px 24px;
  }
}
</style>
