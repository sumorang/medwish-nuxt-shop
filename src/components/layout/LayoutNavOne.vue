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

const emit = defineEmits<{
  selectAll: []
  select: [node: NavTreeNode]
}>()
</script>

<template>
  <div class="nav-one">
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
</template>

<style scoped>
.nav-one {
  display: flex;
  align-items: center;
  gap: 22px;
  height: 100%;
  overflow-x: auto;
  scrollbar-width: none;
  white-space: nowrap;
}

.nav-one::-webkit-scrollbar {
  display: none;
}

.nav-one-item {
  position: relative;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.92);
  font-size: 14px;
}

.nav-one-item.all {
  font-weight: 700;
}

.nav-one-item:hover,
.nav-one-item.active {
  color: #ffffff;
}

.nav-one-item.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 3px;
  height: 2px;
  background: #ffffff;
}
</style>
