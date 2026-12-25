<script setup lang="ts">
defineProps<{
  title: string
}>()

const { goHome } = useShopNavigation()
</script>

<template>
  <nav class="layout-breadcrumb" aria-label="Breadcrumb">
    <button type="button" class="crumb-home" @click="goHome">Home</button>
    <span class="separator">/</span>
    <span class="crumb-current">{{ title }}</span>
  </nav>
</template>

<style scoped>
.layout-breadcrumb {
  width: 1200px;
  max-width: 96%;
  margin: 0 auto;
  padding-top: 23px;
  color: rgba(0, 0, 0, 0.6);
  font-size: 13px;
}

.crumb-home {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}

.crumb-home:hover {
  color: var(--theme-green);
}

.separator {
  margin: 0 8px;
}
</style>
