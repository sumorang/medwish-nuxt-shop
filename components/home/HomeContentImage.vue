<template>
  <img v-if="src && failed !== src" :key="src" :src="src" :alt="alt" loading="lazy" decoding="async"
    :data-source="src" @error="handleError">
  <span v-else class="home-image-fallback" role="img" :aria-label="alt || 'Image unavailable'"></span>
</template>

<script setup lang="ts">
const props = defineProps<{ src: string; alt?: string }>()
const failed = ref('')
function handleError(event: Event) {
  const src = (event.currentTarget as HTMLImageElement | null)?.dataset.source
  if (src && src === props.src) failed.value = src
}
</script>

<style scoped>
img, .home-image-fallback { display: block; width: 100%; height: 100%; object-fit: contain; }
.home-image-fallback { background: #f5f5f5; }
</style>
