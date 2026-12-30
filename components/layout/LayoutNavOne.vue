<script setup lang="ts">
import type { NavTreeNode } from '~/types/shop'

const props = withDefaults(
  defineProps<{
    items?: NavTreeNode[]
    activeId?: string | number | null
  }>(),
  {
    items: () => [],
    activeId: null,
  }
)

const emit = defineEmits<{
  selectAll: []
  select: [node: NavTreeNode]
}>()

const strip = ref<HTMLElement | null>(null)
const canPrev = ref(false)
const canNext = ref(false)
let resizeObserver: ResizeObserver | undefined

function updateArrows() {
  const el = strip.value
  if (!el) return
  canPrev.value = el.scrollLeft > 1
  canNext.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

function move(direction: -1 | 1) {
  const el = strip.value
  if (!el) return
  const left = el.scrollLeft
  const offsets = Array.from(el.children, child => (child as HTMLElement).offsetLeft)
  const next = direction > 0
    ? offsets.find(offset => offset > left + 1) ?? el.scrollWidth
    : offsets.reverse().find(offset => offset < left - 1) ?? 0
  el.scrollTo({ left: next, behavior: 'smooth' })
}

onMounted(() => {
  updateArrows()
  resizeObserver = new ResizeObserver(updateArrows)
  if (strip.value) resizeObserver.observe(strip.value)
})

watch(() => props.items, async () => {
  await nextTick()
  if (strip.value) strip.value.scrollLeft = 0
  updateArrows()
})

onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <div class="category-strip">
    <div ref="strip" class="nav-one" @scroll.passive="updateArrows">
      <button type="button" class="nav-one-item all" @click="emit('selectAll')">All</button>
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="nav-one-item"
        :class="{ active: item.id === activeId }"
        @click="emit('select', item)"
      >
        {{ item.label }}
      </button>
    </div>
    <div v-if="items.length" class="strip-controls">
      <button type="button" class="strip-arrow prev" aria-label="Previous categories" :disabled="!canPrev" @click="move(-1)">
        <span aria-hidden="true" />
      </button>
      <button type="button" class="strip-arrow next" aria-label="Next categories" :disabled="!canNext" @click="move(1)">
        <span aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.category-strip {
  display: flex;
  width: 100%;
  height: 100%;
}

.nav-one {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  box-shadow: inset -10px 0 10px -10px rgba(0, 0, 0, 0.2);
  scrollbar-width: none;
  white-space: nowrap;
}

.nav-one::-webkit-scrollbar {
  display: none;
}

.nav-one-item {
  position: relative;
  flex: 0 0 auto;
  height: 36px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: #fff;
  font-size: 14px;
  font-weight: 500;
  line-height: 36px;
  text-align: center;
}

.nav-one-item.active::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 6px;
  height: 2px;
  border-radius: 2px;
  background: #fff;
}

.strip-controls {
  display: flex;
  flex: 0 0 48px;
  align-items: center;
}

.strip-arrow {
  display: flex;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: #fff;
}

.strip-arrow:disabled {
  opacity: 0.5;
  cursor: default;
}

.strip-arrow span {
  width: 10px;
  height: 10px;
  border: solid currentColor;
  border-width: 2px 2px 0 0;
  transform: rotate(45deg);
}

.strip-arrow.prev span {
  transform: rotate(-135deg);
}
</style>
