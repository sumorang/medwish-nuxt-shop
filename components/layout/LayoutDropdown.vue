<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    title?: string
    align?: 'left' | 'center' | 'right'
    placement?: 'top' | 'bottom'
    open?: boolean
  }>(),
  {
    title: '',
    align: 'center',
    placement: 'bottom',
    open: undefined,
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const innerOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const isOpen = computed(() => props.open ?? innerOpen.value)
const shift = ref(0)
let hoverOpened = false
let hovering = false
let closeTimer: ReturnType<typeof setTimeout> | undefined

function cancelClose() {
  if (closeTimer !== undefined) {
    clearTimeout(closeTimer)
    closeTimer = undefined
  }
}

function setOpen(value: boolean) {
  cancelClose()
  if (!value) hoverOpened = false
  if (isOpen.value === value) return
  innerOpen.value = value
  emit('update:open', value)
}

// The legacy PC header opens on hover. Keep a click path for touch and keyboard.
function onMouseEnter() {
  hovering = true
  cancelClose()
  if (!isOpen.value) {
    hoverOpened = true
    setOpen(true)
  }
}

function onMouseLeave() {
  hovering = false
  cancelClose()
  closeTimer = setTimeout(() => setOpen(false), 150)
}

function toggle() {
  if (hoverOpened && isOpen.value) {
    hoverOpened = false
    return
  }
  setOpen(!isOpen.value)
}

function onFocusOut(event: FocusEvent) {
  if (!hovering && !rootRef.value?.contains(event.relatedTarget as Node | null)) {
    setOpen(false)
  }
}

function onDocumentClick(event: MouseEvent) {
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) {
    setOpen(false)
  }
}

// Match centered legacy dropdowns, while keeping the rightmost Language menu
// within the viewport instead of allowing horizontal clipping.
function fitPanel() {
  if (!isOpen.value || !panelRef.value) return
  const rect = panelRef.value.getBoundingClientRect()
  const left = rect.left - shift.value
  const right = rect.right - shift.value
  const viewportWidth = document.documentElement.clientWidth
  shift.value = left < 8 ? 8 - left : right > viewportWidth - 8 ? viewportWidth - 8 - right : 0
}

watch(isOpen, async (value) => {
  if (!value) return
  await nextTick()
  fitPanel()
})

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  window.addEventListener('resize', fitPanel)
})

onBeforeUnmount(() => {
  cancelClose()
  document.removeEventListener('click', onDocumentClick)
  window.removeEventListener('resize', fitPanel)
})
</script>

<template>
  <div
    ref="rootRef"
    class="layout-dropdown"
    :class="[`align-${align}`, `placement-${placement}`, { open: isOpen }]"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
    @focusout="onFocusOut"
    @keydown.esc.stop.prevent="setOpen(false)"
  >
    <button
      type="button"
      class="dropdown-trigger"
      :title="title || label"
      :aria-expanded="isOpen"
      @click.stop="toggle"
    >
      <slot name="trigger" :open="isOpen" />
    </button>
    <div
      v-show="isOpen"
      ref="panelRef"
      class="dropdown-panel"
      :style="{ '--dropdown-shift': shift + 'px' }"
      @click="setOpen(false)"
    >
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
  z-index: 2100;
  min-width: 200px;
  max-width: calc(100vw - 16px);
  padding: 5px 0;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  background: #fff;
  box-shadow: 0 0 12px rgba(0, 0, 0, 0.12);
  color: #000;
  font-size: 14px;
  line-height: 1.6;
  text-align: center;
}

.placement-bottom .dropdown-panel {
  top: calc(100% + 8px);
}

.placement-top .dropdown-panel {
  bottom: calc(100% + 8px);
}

/* Bridge the gap so that moving the pointer from the trigger to the panel
   never collapses a hover-opened dropdown. */
.dropdown-panel::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 9px;
}

.placement-bottom .dropdown-panel::before {
  top: -9px;
}

.placement-top .dropdown-panel::before {
  bottom: -9px;
}

.dropdown-panel::after {
  content: '';
  position: absolute;
  width: 10px;
  height: 10px;
  background: #fff;
  border: solid #e4e7ed;
  left: calc(50% - 5px - var(--dropdown-shift, 0px));
}

.placement-bottom .dropdown-panel::after {
  top: -6px;
  border-width: 1px 0 0 1px;
  transform: rotate(45deg);
}

.placement-top .dropdown-panel::after {
  bottom: -6px;
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
}

.align-center .dropdown-panel {
  left: 50%;
  transform: translateX(calc(-50% + var(--dropdown-shift, 0px)));
}

.align-right .dropdown-panel {
  right: 0;
  transform: translateX(var(--dropdown-shift, 0px));
}

.align-left .dropdown-panel {
  left: 0;
  transform: translateX(var(--dropdown-shift, 0px));
}
</style>
