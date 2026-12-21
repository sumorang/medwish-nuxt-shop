<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useNuxtApp } from '#app'
import type { ShopDeferredPayload } from '~/types/shop'

const nuxtApp = useNuxtApp()
const visible = ref(false)
const currentFeature = ref<ShopDeferredPayload['feature'] | null>(null)
let hideTimer: ReturnType<typeof setTimeout> | undefined

function showToast(payload: ShopDeferredPayload) {
  currentFeature.value = payload.feature
  visible.value = true
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    visible.value = false
  }, 2200)
}

onMounted(() => {
  nuxtApp.hooks.hook('shop:deferred', showToast)
})

onBeforeUnmount(() => {
  nuxtApp.hooks.removeHook('shop:deferred', showToast)
  if (hideTimer) clearTimeout(hideTimer)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="shop-deferred-toast notranslate"
      role="status"
      aria-live="polite"
      data-testid="shop-deferred-toast"
    >
      This feature will be available soon.
    </div>
  </Teleport>
</template>

<style scoped>
.shop-deferred-toast {
  position: fixed;
  left: 50%;
  bottom: 96px;
  z-index: 4000;
  transform: translateX(-50%);
  max-width: calc(100vw - 40px);
  padding: 11px 20px;
  border-radius: 8px;
  background: rgba(17, 24, 39, 0.92);
  color: #ffffff;
  font-size: 14px;
  line-height: 1.4;
  text-align: center;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2);
  pointer-events: none;
}
</style>
