<template>
  <button type="button" class="section-heading" :class="{ 'compact-mobile': compact, 'hide-more-mobile': hideMoreMobile, 'heading-brand': variant === 'brand', 'heading-activity': variant === 'activity', 'heading-compact-activity': compactActivity }" @click="$emit('open')">
    <span class="heading-text"><span class="section-title"><img v-if="variant === 'activity'" class="activity-heading-icon" :src="activityIcon" alt="" />{{ title }}</span><span v-if="description" class="section-description">{{ description }}</span></span>
    <span class="section-more"><span class="section-more-label">More</span> <span class="section-more-arrow" aria-hidden="true">›</span></span>
  </button>
</template>

<script setup lang="ts">
import activityIcon from '~/assets/images/home-activity-frame.png'
defineProps<{ title: string; description?: string; compact?: boolean; compactActivity?: boolean; hideMoreMobile?: boolean; variant?: 'brand' | 'activity' }>()
defineEmits<{ open: [] }>()
</script>

<style scoped>
.section-heading { display: flex; width: 100%; align-items: center; justify-content: space-between; text-align: left; gap: 12px; padding: 10px 13px; border: 0; background: transparent; color: #008016; cursor: pointer; }
.heading-text { min-width: 0; display: flex; flex-direction: column; }
.section-title { font-size: 24px; font-weight: 500; line-height: 30px; text-transform: capitalize; }
.section-description { font-size: 16px; line-height: 26px; color: #000; }
.section-more { flex-shrink: 0; display: flex; gap: 7px; color: #666; align-items: center; font-size: 16px; }
.section-more-arrow { font-size: 23px; line-height: 1; }
.heading-brand { position: relative; }
.heading-brand::before { content: ""; position: absolute; top: 10px; bottom: 10px; left: 0; width: 5px; background: #008016; }
.heading-brand .section-title { color: #000; }
.heading-brand .section-description { color: #008016; }
.heading-activity .section-title { display: flex; align-items: center; }
.activity-heading-icon { height: 30px; width: 30px; object-fit: contain; flex: 0 0 auto; }
.heading-activity .section-description { padding-left: 30px; }
@media (max-width: 750px) {
  .section-heading { padding: .2rem .12rem; gap: .12rem; }
  .section-title { font-size: .36rem; line-height: .46rem; }
  .section-description { font-size: .24rem; line-height: .32rem; }
  .compact-mobile .section-title { font-size: .32rem; }
  .heading-brand::before { display: none; }
  .heading-brand .section-title { line-height: 26px; }
  .activity-heading-icon { height: .44rem; width: .44rem; }
  .heading-activity .section-description { padding-left: .44rem; }
  .section-more { font-size: .24rem; }
  .section-more-arrow { font-size: .32rem; }
  .heading-compact-activity { position: relative; padding: 10px 20px 10px 6px; gap: 0; }
  .heading-compact-activity .heading-text { width: 100%; }
  .heading-compact-activity .section-title { font-size: 13px; line-height: 18px; }
  .heading-compact-activity .section-description { font-size: 12px; line-height: 16px; }
  .heading-compact-activity .section-title, .heading-compact-activity .section-description { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .heading-compact-activity .section-more { position: absolute; right: 6px; top: 20px; width: 14px; justify-content: center; gap: 0; }
  .heading-compact-activity .section-more-label { display: none; }
  .heading-compact-activity .section-more-arrow { font-size: 14px; }
  .hide-more-mobile { justify-content: center; text-align: center; }
  .hide-more-mobile .section-more { display: none; }
}
</style>
