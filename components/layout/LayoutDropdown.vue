<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    title?: string
    align?: 'left' | 'right'
    open?: boolean
  }>(),
  {
    title: '',
    align: 'right',
    open: undefined,
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const innerOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const isOpen = computed(() => props.open ?? innerOpen.value)

function setOpen(value: boolean) {
  innerOpen.value = value
  emit('update:open', value)
}

function toggle() {
  setOpen(!isOpen.value)
}

function onDocumentClick(event: MouseEvent) {
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) {
    setOpen(false)
  }
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
})
</script>

<template>
  <div ref="rootRef" class="layout-dropdown" :class="[`align-${align}`, { open: isOpen }]">
    <button
      type="button"
      class="dropdown-trigger"
      :title="title || label"
      :aria-expanded="isOpen"
      @click.stop="toggle"
    >
      <slot name="trigger" :open="isOpen" />
    </button>
    <div v-show="isOpen" class="dropdown-panel" @click="setOpen(false)">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.layout-dropdown {
  position: relative;
  display: inline-flex;
}

.dropdown-trigger {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}

.dropdown-panel {
  position: absolute;
  top: calc(100% + 6px);
  z-index: 2100;
  min-width: 160px;
  padding: 8px;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.16);
  color: #1f2937;
  text-align: left;
}

.align-right .dropdown-panel {
  right: 0;
}

.align-left .dropdown-panel {
  left: 0;
}
</style>
