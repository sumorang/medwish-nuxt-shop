<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ProductMediaItem } from '~/types/product-detail'
import CatalogProductImage from '~/components/catalog/CatalogProductImage.vue'

const props = defineProps<{
  media: readonly ProductMediaItem[]
  fallbackAlt: string
}>()

const activeIndex = ref(0)

watch(
  () => props.media,
  () => {
    activeIndex.value = 0
  }
)

const items = computed<readonly ProductMediaItem[]>(() =>
  props.media.length > 0
    ? props.media
    : [{ id: 'placeholder', url: '', type: 'image', alt: props.fallbackAlt }]
)

const activeItem = computed<ProductMediaItem>(() => items.value[activeIndex.value] ?? items.value[0]!)

function select(index: number) {
  if (index >= 0 && index < items.value.length) activeIndex.value = index
}

function step(delta: number) {
  if (items.value.length <= 1) return
  activeIndex.value = (activeIndex.value + delta + items.value.length) % items.value.length
}
</script>

<template>
  <div class="pdp-gallery" data-testid="pdp-gallery">
    <div class="pdp-stage">
      <div v-if="activeItem.type === 'video'" class="pdp-video-card">
        <p class="pdp-video-label">Product Video</p>
        <a
          class="pdp-video-link"
          :href="activeItem.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open Product Video ↗
        </a>
      </div>
      <CatalogProductImage
        v-else
        :src="activeItem.url"
        :alt="activeItem.alt || fallbackAlt"
        :eager="activeIndex === 0"
      />
      <template v-if="items.length > 1">
        <button
          type="button"
          class="stage-nav prev"
          aria-label="Previous image"
          @click="step(-1)"
        >
          ‹
        </button>
        <button
          type="button"
          class="stage-nav next"
          aria-label="Next image"
          @click="step(1)"
        >
          ›
        </button>
      </template>
    </div>

    <div v-if="items.length > 1" class="pdp-thumbs" role="tablist" aria-label="Product images">
      <button
        v-for="(item, idx) in items"
        :key="item.id + ':' + idx"
        type="button"
        role="tab"
        class="thumb-btn"
        :class="{ active: idx === activeIndex }"
        :aria-selected="idx === activeIndex"
        :aria-label="`View media ${idx + 1}`"
        @click="select(idx)"
      >
        <span v-if="item.type === 'video'" class="thumb-play" aria-hidden="true">▶</span>
        <CatalogProductImage v-else :src="item.url" :alt="item.alt || fallbackAlt" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.pdp-gallery {
  width: 100%;
  min-width: 0;
}

.pdp-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  max-height: 460px;
  border: 1px solid #eceff3;
  border-radius: 6px;
  background: #fff;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pdp-video-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  height: 100%;
  background: #f5f8f5;
  padding: 20px;
  text-align: center;
}

.pdp-video-label {
  font-size: 15px;
  font-weight: 600;
  color: #1f2937;
}

.pdp-video-link {
  display: inline-flex;
  align-items: center;
  padding: 10px 18px;
  border-radius: 6px;
  background: #008016;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
}

.stage-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 34px;
  height: 44px;
  border: 0;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.28);
  color: #fff;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.stage-nav.prev {
  left: 8px;
}

.stage-nav.next {
  right: 8px;
}

.pdp-thumbs {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.thumb-btn {
  flex: 0 0 64px;
  width: 64px;
  height: 64px;
  padding: 2px;
  border: 2px solid #e5e7eb;
  border-radius: 4px;
  background: #fff;
  overflow: hidden;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.thumb-btn.active {
  border-color: #008016;
}

.thumb-play {
  font-size: 20px;
  color: #008016;
}
</style>
