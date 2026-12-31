<template>
  <section v-if="activity?.products.length" class="activity-section" :class="{ 'compact-activity': compact }" :data-testid="'home-activity-' + activity.id">
    <HomeSectionHeading :title="activity.title" :description="activity.description" :variant="compact ? undefined : 'activity'" :compact-activity="compact" compact @open="$emit('open-section', activity)" />
    <div class="activity-carousel" @mouseenter="paused = true" @mouseleave="paused = false" @focusin="paused = true" @focusout="paused = false">
      <div ref="strip" class="activity-strip">
        <article v-for="product in visibleProducts" :key="product.id" class="activity-card">
          <button type="button" class="activity-image" :aria-label="product.name + ' ' + product.model" @click="$emit('open-product', product)">
            <HomeContentImage :src="product.image" :alt="product.name + ' ' + product.model" />
            <span v-if="activity.discount" class="activity-discount">-{{ activity.discount }}%</span>
          </button>
          <button v-if="product.activityPrice !== null" type="button" class="activity-price notranslate" @click="$emit('open-product', product)">{{ money(product.activityPrice) }}</button>
          <button v-else type="button" class="quotation" @click="$emit('quotation', product)">Get Quotation</button>
        </article>
      </div>
      <template v-if="!compact && activity.products.length > (isPc ? 5 : 4)">
        <button class="slide-control previous" type="button" aria-label="Previous products" @click="move(-1)">‹</button>
        <button class="slide-control next" type="button" aria-label="Next products" @click="move(1)">›</button>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { HomeActivity, HomeProduct } from '~/api/shop/home-content'
import HomeContentImage from './HomeContentImage.vue'
import HomeSectionHeading from './HomeSectionHeading.vue'
import { formatPrice } from '~/utils/price'
import { useAppStore } from '~/stores/app'
const props = defineProps<{ activity?: HomeActivity; isPc: boolean; compact?: boolean }>()
defineEmits<{ 'open-section': [HomeActivity]; 'open-product': [HomeProduct]; quotation: [HomeProduct] }>()
const store = useAppStore()
const money = (cents: number) => formatPrice(cents, store.currency, store.currencyRateObj)
const strip = ref<HTMLElement | null>(null)
const paused = ref(false)
const visibleProducts = computed(() => {
  const items = props.activity?.products ?? []
  return props.compact ? items.slice(0, props.isPc ? 3 : 2) : items
})
function move(direction: number) {
  const el = strip.value
  if (!el) return
  const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0
  const step = (el.firstElementChild?.getBoundingClientRect().width ?? el.clientWidth) + gap
  el.scrollBy({ left: direction * step, behavior: 'smooth' })
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    const el = strip.value
    if (!el || paused.value || props.compact || el.scrollWidth <= el.clientWidth) return
    if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 2) el.scrollTo({ left: 0, behavior: 'smooth' })
    else move(1)
  }, 3000)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
</script>

<style scoped>
.activity-section { background: rgba(0,128,22,.10); border-radius: 8px; overflow: hidden; margin-bottom: 24px; padding-bottom: 10px; min-width: 0; }
.activity-carousel { position: relative; padding: 0 12px; }
.activity-strip { display: flex; gap: 12px; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; }
.activity-strip::-webkit-scrollbar { display: none; }
.activity-card { flex: 0 0 calc((100% - 60px)/6); min-width: 134px; text-align: center; scroll-snap-align: start; }
.activity-image { display: block; width: 100%; height: 290px; position: relative; border: 0; padding: 10px; cursor: pointer; background: white; }
.activity-image :deep(img) { transition: transform .3s; }
.activity-image:hover :deep(img) { transform: scale(1.04); }
.activity-discount { position: absolute; top: 0; left: 0; padding: 6px 10px; background: #008016; color: white; font-size: 18px; }
.activity-price { border: 0; background: transparent; width: 100%; color: #f86339; font-size: 24px; font-weight: 700; line-height: 40px; text-align: left; padding: 0 8px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.quotation { color: white; border: 0; background: #008016; border-radius: 16px; padding: 6px 12px; margin-top: 4px; width: 100%; cursor: pointer; }
.slide-control { position: absolute; top: 42%; width: 30px; height: 45px; border: 0; background: rgba(0,0,0,.3); color: white; font-size: 30px; cursor: pointer; }
.previous { left: 12px; } .next { right: 12px; }
.compact-activity .activity-card { flex-basis: calc((100% - 24px)/3); }
.compact-activity .activity-image { height: 225px; }
@media (min-width: 751px) and (max-width: 1580px) {
  .activity-section:not(.compact-activity) .activity-image { height: 3.52rem; }
}
@media (max-width: 750px) {
  .activity-section { margin: 0 0 .24rem; padding-bottom: .14rem; border-radius: 4px; }
  .activity-carousel { padding: 0 .12rem; }
  .activity-strip { gap: .07rem; }
  .activity-card { flex: 0 0 1.6rem; min-width: 0; }
  .activity-image { height: 2.16rem; padding: .1rem; }
  .activity-discount { font-size: .24rem; padding: .06rem .12rem; }
  .activity-price { font-size: .30rem; line-height: .60rem; padding: 0; }
  .slide-control { width: .38rem; height: .58rem; font-size: .4rem; color: #008016; background: rgba(255,255,255,.82); }
  .previous { left: .12rem; } .next { right: .12rem; }
  .quotation { font-size: .24rem; padding: .1rem .06rem; margin-top: .07rem; }
  .compact-activity .activity-card { flex-basis: calc((100% - .12rem)/2); }
  .compact-activity { padding-bottom: .07rem; margin-bottom: .21rem; }
  .compact-activity .activity-card { padding-bottom: .06rem; }
  .compact-activity .activity-image { height: 2.16rem; }
}
</style>
