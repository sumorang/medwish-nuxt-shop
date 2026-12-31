<template>
  <div class="partners">
    <div v-for="group in groups" :key="group.key" class="partner-block">
      <div class="partner-heading">
        <h3 :title="group.title">{{ group.title }}</h3>
        <p :title="group.description">{{ group.description }}</p>
      </div>
      <div class="partner-carousel">
        <div :ref="element => setTrack(group.key, element)" class="partner-images" :class="{ certificates: group.key === 'certificates' }" @scroll="update(group.key)">
          <button v-for="item in group.items" :key="item.id" type="button" :aria-label="group.title" @click="$emit('follow', item.url)">
            <HomeContentImage :src="item.image" :alt="group.key === 'certificates' ? 'Certification' : 'Support'" />
          </button>
        </div>
        <template v-if="group.items.length > group.visible">
          <button type="button" class="partner-arrow previous" :aria-label="'Previous ' + group.title" :disabled="positions[group.key].start" @click="move(group.key, -1)">‹</button>
          <button type="button" class="partner-arrow next" :aria-label="'Next ' + group.title" :disabled="positions[group.key].end" @click="move(group.key, 1)">›</button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { HomeCertificate } from '~/api/shop/home-content'
import HomeContentImage from './HomeContentImage.vue'
const props = defineProps<{ support: HomeCertificate[]; certificates: HomeCertificate[]; isPc: boolean }>()
defineEmits<{ follow: [string] }>()
type GroupKey = 'support' | 'certificates'
const groups = computed(() => [
  { key: 'support' as const, title: 'WE SUPPORT', description: 'Advancing The UN Global Compact Principles Since2026: Committed To A Sustainable And Responsible Future', items: props.support, visible: 1 },
  { key: 'certificates' as const, title: 'GLOBALLY RECOGNIZED CERTIFICATIONS', description: 'Our Commitment', items: props.certificates, visible: props.isPc ? 3 : 1 },
])
const tracks: Partial<Record<GroupKey, HTMLElement>> = {}
const positions = reactive({ support: { start: true, end: true }, certificates: { start: true, end: true } })
let observer: ResizeObserver | undefined
function setTrack(key: GroupKey, value: Element | ComponentPublicInstance | null) {
  const previous = tracks[key]
  if (previous === value) return
  if (previous) observer?.unobserve(previous)
  if (value instanceof HTMLElement) { tracks[key] = value; observer?.observe(value); update(key) }
  else delete tracks[key]
}
function update(key: GroupKey) {
  const el = tracks[key]
  if (el) { positions[key].start = el.scrollLeft < 2; positions[key].end = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2 }
}
function move(key: GroupKey, direction: number) {
  const el = tracks[key]
  if (!el) return
  const width = el.firstElementChild?.getBoundingClientRect().width ?? el.clientWidth
  el.scrollBy({ left: direction * width, behavior: 'smooth' })
}
watch(() => [props.support, props.certificates, props.isPc], () => {
  for (const key of ['support', 'certificates'] as const) { tracks[key]?.scrollTo({ left: 0 }); update(key) }
}, { flush: 'post' })
onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => { update('support'); update('certificates') })
    for (const el of Object.values(tracks)) observer.observe(el)
  }
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.partners { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,3fr); gap: 20px; padding-bottom: 50px; }
.partner-block { min-width: 0; background: #f2f8f3; border-radius: 4px; padding: 20px 24px; overflow: hidden; }
.partner-heading { position: relative; padding: 6px 0 6px 20px; margin-bottom: 10px; }
.partner-heading::before { content: ''; position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: #008016; }
.partner-heading h3 { margin: 0 0 5px; font-size: 20px; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.partner-heading p { color: #008016; margin: 0; font-size: 12px; line-height: 14px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.partner-block:nth-child(2) p { font-size: 14px; line-height: 24px; }
.partner-carousel { position: relative; }
.partner-images { display: flex; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x mandatory; }
.partner-images::-webkit-scrollbar { display: none; }
.partner-images button { flex: 0 0 100%; min-width: 0; height: 1.66rem; padding: 5px; border: 0; background: white; cursor: pointer; scroll-snap-align: start; }
.partner-images.certificates button { flex-basis: 33.333333%; }
.partner-arrow { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: #0005; color: white; font-size: 22px; line-height: 20px; cursor: pointer; }
.partner-arrow:disabled { opacity: .3; cursor: default; }
.previous { left: 0; } .next { right: 0; }
@media (max-width: 750px) {
  .partners { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; padding-bottom: 5px; }
  .partner-block { padding: 8px; }
  .partner-heading { padding: 6px 0; margin-bottom: 5px; }
  .partner-heading::before { display: none; }
  .partner-heading h3 { font-size: 12px; margin-bottom: 2px; }
  .partner-heading p { font-size: 10px; line-height: 12px; }
  .partner-block:nth-child(2) p { font-size: 12px; line-height: 24px; }
  .partner-images.certificates button { flex-basis: 100%; }
}
</style>
