<template>
  <button type="button" class="section-heading" :class="{ 'compact-mobile': compact, 'hide-more-mobile': hideMoreMobile }" @click="$emit('open')">
    <span class="heading-text"><span class="section-title">{{ title }}</span><span v-if="description" class="section-description">{{ description }}</span></span>
    <span class="section-more">More <span aria-hidden="true">›</span></span>
  </button>
</template>

<script setup lang="ts">
defineProps<{ title: string; description?: string; compact?: boolean; hideMoreMobile?: boolean }>()
defineEmits<{ open: [] }>()
</script>

<style scoped>
.section-heading { display: flex; width: 100%; align-items: center; justify-content: space-between; text-align: left; gap: 12px; padding: 10px 13px; border: 0; background: transparent; color: #008016; cursor: pointer; }
.heading-text { min-width: 0; display: flex; flex-direction: column; }
.section-title { font-size: 24px; font-weight: 500; line-height: 30px; text-transform: capitalize; }
.section-description { font-size: 16px; line-height: 26px; color: #000; }
.section-more { flex-shrink: 0; display: flex; gap: 7px; color: #555; align-items: center; font-size: 14px; }
.section-more span { font-size: 23px; line-height: 1; }
@media (max-width: 750px) {
  .section-heading { padding: .2rem .12rem; gap: .12rem; }
  .section-title { font-size: .36rem; line-height: .46rem; }
  .section-description { font-size: .24rem; line-height: .32rem; }
  .compact-mobile .section-title { font-size: .32rem; }
  .section-more { font-size: .24rem; }
  .section-more span { font-size: .32rem; }
  .hide-more-mobile { justify-content: center; text-align: center; }
  .hide-more-mobile .section-more { display: none; }
}
</style>
