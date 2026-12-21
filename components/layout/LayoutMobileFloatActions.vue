<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { SHOP_LINKS } from '~/config/shop-links'
import { trackWhatsAppClick } from '~/utils/track'
import topBg from '~/assets/images/layout/Frame5046@2x.png'

withDefaults(
  defineProps<{
    scrollTopOffset?: boolean
  }>(),
  {
    scrollTopOffset: false,
  }
)

const { openExternal } = useShopNavigation()
const scrollY = ref(0)

function onScroll() {
  scrollY.value = window.scrollY || 0
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function openWhatsApp() {
  trackWhatsAppClick('mobile_float')
  openExternal(SHOP_LINKS.whatsapp)
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <div class="mobile-float-actions">
    <button
      v-show="scrollY > 0"
      type="button"
      class="scroll-top"
      :class="{ 'product-detail': scrollTopOffset }"
      :style="{ backgroundImage: `url(${topBg})` }"
      aria-label="Back to top"
      @click="scrollToTop"
    />
    <button
      type="button"
      class="whatsapp-ball"
      aria-label="Contact us on WhatsApp"
      @click="openWhatsApp"
    >
      <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.6-6.1c-.3-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.1-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 1-1 2.3s1 2.7 1.2 2.9c.1.2 2 3.2 5 4.4.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3z"/>
      </svg>
    </button>
  </div>
</template>

<style scoped>
.mobile-float-actions {
  position: fixed;
  z-index: 1998;
  right: 20px;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 64px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.scroll-top {
  width: 50px;
  height: 50px;
  padding: 0;
  border: 0;
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
}

.whatsapp-ball {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 50px;
  border: 0;
  border-radius: 50%;
  background: var(--theme-green);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}
</style>
