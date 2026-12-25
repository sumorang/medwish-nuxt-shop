<script setup lang="ts">
import logoUrl from '~/assets/images/layout/icon_logo@2x.png'

withDefaults(
  defineProps<{
    width?: string
    height?: string
  }>(),
  {
    width: '190px',
    height: '36px',
  }
)

const { goHome } = useShopNavigation()
</script>

<template>
  <button
    type="button"
    class="layout-logo notranslate"
    :style="{ width, height }"
    aria-label="Medwish.com Home"
    @click="goHome"
  >
    <img :src="logoUrl" alt="Medwish.com" />
  </button>
</template>

<style scoped>
.layout-logo {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
}

.layout-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
