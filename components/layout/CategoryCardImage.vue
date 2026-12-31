<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import viewAllFallback from '~/assets/images/layout/navAll.webp'
import productFallback from '~/assets/images/layout/productImg.jpg'

const props = defineProps<{
  src?: string
  pic?: string
  viewAll?: boolean
}>()

const primary = computed(() => props.src?.trim() || props.pic?.trim() || '')
const fallback = computed(() => props.viewAll ? viewAllFallback : productFallback)
const failed = ref('')
const displaySrc = computed(() => primary.value && primary.value !== failed.value
  ? primary.value
  : fallback.value)
const usesViewAllFallback = computed(() => props.viewAll && displaySrc.value === viewAllFallback)

// Reset on a real source change. The keyed img and source check also prevent
// a late error from the previous category from hiding the new category image.
watch(primary, () => { failed.value = '' }, { flush: 'sync' })

function handleError(event: Event) {
  const source = (event.currentTarget as HTMLImageElement | null)?.dataset.categorySource
  if (source && source === primary.value && source !== fallback.value) {
    failed.value = source
  }
}
</script>

<template>
  <img
    :key="displaySrc"
    class="category-card-image"
    :class="{ 'is-view-all-fallback': usesViewAllFallback }"
    :src="displaySrc"
    :data-category-source="displaySrc"
    alt=""
    width="82"
    height="82"
    loading="lazy"
    decoding="async"
    @error="handleError"
  />
</template>

<style scoped>
.category-card-image {
  display: block;
  width: 82px;
  height: 82px;
  flex-shrink: 0;
  border-radius: 50%;
  object-fit: cover;
  transition: transform 0.2s, box-shadow 0.2s;
}

.category-card-image.is-view-all-fallback {
  object-fit: contain;
}
</style>
